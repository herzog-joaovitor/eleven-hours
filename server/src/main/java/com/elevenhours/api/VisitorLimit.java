package com.elevenhours.api;

import com.elevenhours.weeks.PlannerSettings;
import jakarta.servlet.http.HttpServletRequest;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Counts the new weeks each visitor asks for. Addresses stay in memory and are forgotten every hour. */
@Component
@EnableScheduling
class VisitorLimit {
  private final ConcurrentHashMap<String, Integer> asked = new ConcurrentHashMap<>();
  private final int perHour;

  VisitorLimit(PlannerSettings settings) {
    perHour = settings.perHour();
  }

  void count(HttpServletRequest request) {
    // Set by Cloudflare. Only its tunnel can reach the server, so nobody else can write it.
    String address = request.getHeader("CF-Connecting-IP");
    if (address == null) address = request.getRemoteAddr();
    if (asked.merge(address, 1, Integer::sum) > perHour) throw new ReachedException();
  }

  @Scheduled(fixedRate = 3_600_000)
  void forget() {
    asked.clear();
  }

  static class ReachedException extends RuntimeException {
    ReachedException() {
      super("Too many new weeks in one hour");
    }
  }
}
