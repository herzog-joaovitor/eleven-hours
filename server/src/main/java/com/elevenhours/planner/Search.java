package com.elevenhours.planner;

import static com.elevenhours.planner.Rules.STOPS_PER_TRUCK;
import static com.elevenhours.planner.Rules.TRUCKS;

import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;

/**
 * Ruin and recreate with simulated annealing. Each round takes a few nearby orders out and puts each one back where
 * the week gets cheapest. Better weeks are kept, and slightly worse ones sometimes too, less often as time goes on.
 */
final class Search {
  private static final double HOT = 900;
  private static final double COLD = 8;
  private static final int MOST_REMOVED = 6;

  /** The best week found, as the stops of each truck. */
  record Result(int[][] stops, double score) {}

  private final Week week;
  private final Seeded random;
  /** Trips already worked out. The same one comes up many times. */
  private final Map<Long, Double> known = new HashMap<>();
  /** For each order, all orders from nearest to farthest. */
  private final Map<Integer, int[]> nearest = new HashMap<>();

  Search(Week week, int seed) {
    this.week = week;
    this.random = new Seeded(seed);
    double[][] km = week.roads().km;
    for (int centre : week.orders())
      nearest.put(
          centre,
          Arrays.stream(week.orders())
              .boxed()
              .sorted(Comparator.comparingDouble(order -> km[centre][order]))
              .mapToInt(Integer::intValue)
              .toArray());
  }

  Result run(int[][] start, int rounds) {
    int[][] current = start;
    double[] scores = new double[current.length];
    for (int truck = 0; truck < scores.length; truck++) scores[truck] = score(truck, current[truck]);
    double total = Arrays.stream(scores).reduce(0, Double::sum);
    int[][] best = current;
    double bestTotal = total;
    int[] orders = week.orders();

    for (int round = 0; round < rounds; round++) {
      double temperature = HOT * Math.pow(COLD / HOT, (double) round / rounds);
      int count = 1 + (int) (random.next() * MOST_REMOVED);
      int centre = orders[(int) (random.next() * orders.length)];
      int[] from = random.next() < 0.25 ? random.shuffled(orders) : nearest.get(centre);
      int[] removed = random.shuffled(Arrays.copyOf(from, count));

      int[][] next = new int[current.length][];
      double[] nextScores = scores.clone();
      for (int truck = 0; truck < next.length; truck++) {
        next[truck] = Arrays.stream(current[truck]).filter(stop -> !contains(removed, stop)).toArray();
        if (next[truck].length != current[truck].length) nextScores[truck] = score(truck, next[truck]);
      }
      boolean complete = true;
      for (int i = 0; complete && i < removed.length; i++) complete = insert(next, nextScores, removed[i]);
      if (!complete) continue;

      double nextTotal = Arrays.stream(nextScores).reduce(0, Double::sum);
      double luck = random.next();
      if (nextTotal < total - temperature * Math.log(luck == 0 ? 1e-9 : luck)) {
        current = next;
        scores = nextScores;
        total = nextTotal;
        if (total < bestTotal - 1e-6) {
          best = current;
          bestTotal = total;
        }
      }
    }
    return new Result(best, bestTotal);
  }

  /** Puts an order back in the cheapest spot. Now and then a spot is skipped, which keeps the search varied. */
  private boolean insert(int[][] stops, double[] scores, int order) {
    int bestTruck = -1;
    int[] bestStops = null;
    double bestScore = 0;
    double bestExtra = 0;
    for (int truck = 0; truck < stops.length; truck++) {
      int[] list = stops[truck];
      if (list.length >= STOPS_PER_TRUCK) continue;
      boolean sameAsLast = truck > 0 && TRUCKS[truck] == TRUCKS[truck - 1];
      if (sameAsLast && list.length == 0 && stops[truck - 1].length == 0) continue;
      for (int i = 0; i <= list.length; i++) {
        if (random.next() < 0.06) continue;
        int[] tried = new int[list.length + 1];
        System.arraycopy(list, 0, tried, 0, i);
        tried[i] = order;
        System.arraycopy(list, i, tried, i + 1, list.length - i);
        double value = score(truck, tried);
        double extra = value - scores[truck];
        if (bestStops == null || extra < bestExtra) {
          bestTruck = truck;
          bestStops = tried;
          bestScore = value;
          bestExtra = extra;
        }
      }
    }
    if (bestStops == null) return false;
    stops[bestTruck] = bestStops;
    scores[bestTruck] = bestScore;
    return true;
  }

  private double score(int truck, int[] stops) {
    if (stops.length == 0) return 0;
    // The stops as the digits of one number. No digit is zero, so two different trips never share a key.
    long key = TRUCKS[truck] + 1;
    for (int stop : stops) key = key * (week.roads().places() + 1) + stop + 1;
    Double value = known.get(key);
    if (value == null) {
      value = Trip.plan(week, TRUCKS[truck], stops, Trip.Freedom.SEARCH).score();
      known.put(key, value);
    }
    return value;
  }

  private static boolean contains(int[] items, int item) {
    for (int i : items) if (i == item) return true;
    return false;
  }
}
