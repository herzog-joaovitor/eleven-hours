package com.elevenhours.api;

import com.elevenhours.weeks.PlannedWeek;
import com.elevenhours.weeks.WeekService;
import com.elevenhours.weeks.WeekStats;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class WeekController {
  private static final CacheControl AN_HOUR = CacheControl.maxAge(Duration.ofHours(1)).cachePublic();

  private final WeekService weeks;
  private final VisitorLimit limit;

  WeekController(WeekService weeks, VisitorLimit limit) {
    this.weeks = weeks;
    this.limit = limit;
  }

  /** The plan of one random week. It is worked out the first time anyone asks for it. */
  @GetMapping("/weeks/{seed}")
  CompletableFuture<ResponseEntity<PlannedWeek>> week(
      @PathVariable @Min(0) @Max(999_999) int seed, HttpServletRequest request) {
    var saved = weeks.saved(seed);
    if (saved.isPresent()) return CompletableFuture.completedFuture(answer(saved.get()));
    limit.count(request);
    return weeks.plan(seed).thenApply(this::answer);
  }

  @GetMapping("/stats")
  ResponseEntity<WeekStats> stats() {
    return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(1))).body(weeks.stats());
  }

  private ResponseEntity<PlannedWeek> answer(PlannedWeek week) {
    return ResponseEntity.ok().cacheControl(AN_HOUR).body(week);
  }

  @ExceptionHandler
  ProblemDetail busy(WeekService.BusyException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.SERVICE_UNAVAILABLE, e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail tooMany(VisitorLimit.ReachedException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, e.getMessage());
  }
}
