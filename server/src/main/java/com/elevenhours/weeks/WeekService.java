package com.elevenhours.weeks;

import com.elevenhours.planner.Planner;
import jakarta.annotation.PreDestroy;
import java.util.Optional;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** Plans each week once and saves it. One week at a time, so a small server stays responsive. */
@Service
public class WeekService {
  private static final Logger log = LoggerFactory.getLogger(WeekService.class);

  private final Planner planner;
  private final WeekStore store;
  private final ThreadPoolExecutor worker;
  private final ConcurrentHashMap<Integer, CompletableFuture<PlannedWeek>> underWay = new ConcurrentHashMap<>();

  WeekService(Planner planner, WeekStore store, PlannerSettings settings) {
    this.planner = planner;
    this.store = store;
    worker =
        new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(settings.queue()));
  }

  public Optional<PlannedWeek> saved(int seed) {
    return store.find(seed);
  }

  public WeekStats stats() {
    return store.stats();
  }

  /** Two visitors who ask for the same week wait for the same plan. */
  public CompletableFuture<PlannedWeek> plan(int seed) {
    var mine = new CompletableFuture<PlannedWeek>();
    var other = underWay.putIfAbsent(seed, mine);
    if (other != null) return other.copy();
    try {
      worker.execute(() -> work(seed, mine));
    } catch (RejectedExecutionException full) {
      underWay.remove(seed);
      mine.completeExceptionally(new BusyException());
    }
    return mine.copy();
  }

  private void work(int seed, CompletableFuture<PlannedWeek> result) {
    try {
      // It may have been saved while this request was on its way here.
      PlannedWeek week = store.find(seed).orElseGet(() -> planAndSave(seed));
      underWay.remove(seed);
      result.complete(week);
    } catch (RuntimeException | Error e) {
      log.error("Could not plan week {}", seed, e);
      underWay.remove(seed);
      result.completeExceptionally(e);
    }
  }

  private PlannedWeek planAndSave(int seed) {
    long started = System.nanoTime();
    var plan = planner.plan(seed);
    int ms = (int) TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
    var week = new PlannedWeek(seed, plan.stops(), plan.standardCost(), plan.plannedCost(), ms);
    store.save(week);
    log.info(
        "Planned week {} in {} ms, {}% cheaper",
        seed, ms, Math.round(100 * (1 - week.plannedCost() / week.standardCost())));
    return week;
  }

  @PreDestroy
  void stop() {
    worker.shutdown();
  }

  /** Too many weeks are waiting already. */
  public static class BusyException extends RuntimeException {
    BusyException() {
      super("Too many weeks are waiting to be planned");
    }
  }
}
