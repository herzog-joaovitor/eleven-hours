package com.elevenhours.planner;

import java.util.ArrayList;
import java.util.List;

/** The cheapest legal way found to drive a list of stops. The score adds the penalty for a late truck. */
record Trip(double cost, double score) {
  static final Trip UNUSED = new Trip(0, 0);

  /** What the planner may choose, besides the stops. */
  record Freedom(double[] departures, boolean earlySleep, int width) {
    static final Freedom STANDARD = new Freedom(new double[] {6}, false, 6);
    static final Freedom SEARCH = new Freedom(new double[] {6, 8}, true, 3);
    static final Freedom FINAL = new Freedom(new double[] {5, 6, 7, 8, 9, 10, 11, 12}, true, 8);
  }

  /** Plays the stops forward, keeping the most promising few versions after each one. */
  static Trip plan(Week week, int warehouse, int[] stops, Freedom freedom) {
    if (stops.length == 0) return UNUSED;
    Trip best = null;
    for (double start : freedom.departures) {
      List<Clock> drafts = List.of(new Clock(start));
      int at = warehouse;
      for (int leg = 0; leg <= stops.length; leg++) {
        boolean goingHome = leg == stops.length;
        int to = goingHome ? warehouse : stops[leg];
        var next = new ArrayList<Clock>();
        for (Clock draft : drafts) {
          extend(week, next, draft, false, at, to, goingHome);
          if (freedom.earlySleep && draft.hasWorked()) extend(week, next, draft, true, at, to, goingHome);
        }
        if (next.size() > freedom.width) {
          next.sort((a, b) -> Double.compare(a.time, b.time));
          next.subList(freedom.width, next.size()).clear();
        }
        drafts = next;
        at = to;
      }
      for (Clock clock : drafts) {
        double cost = Rules.RATE_HOUR * (clock.time - start) + Rules.RATE_KM * clock.km;
        double score = cost + Rules.lateness(clock.time);
        if (best == null || score < best.score) best = new Trip(cost, score);
      }
    }
    return best;
  }

  private static void extend(
      Week week, List<Clock> next, Clock draft, boolean sleepFirst, int at, int to, boolean goingHome) {
    var clock = new Clock(draft);
    if (sleepFirst) clock.sleep();
    clock.drive(week.roads().hours[at][to], week.roads().km[at][to]);
    if (!goingHome) clock.unload(week.closes()[to]);
    for (Clock other : next) if (other.isAsGoodAs(clock)) return;
    next.add(clock);
  }
}
