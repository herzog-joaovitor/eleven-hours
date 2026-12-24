package com.elevenhours.planner;

/** The same numbers as web/src/planner/rules.ts. ParityTest fails when the two drift apart. Times are in hours. */
final class Rules {
  static final double MAX_DRIVING = 5.5;
  static final double SHORT_REST = 0.5;
  static final double MEAL_BREAK = 1;
  static final double MAX_WORK_BEFORE_MEAL = 6;
  static final double MAX_WORK = 10;
  static final double DAILY_REST = 11;

  static final double RATE_HOUR = 60;
  static final double RATE_KM = 3.5;

  static final double UNLOADING = 1;
  static final double REFUELLING = 1.0 / 3;
  static final double KM_PER_TANK = 600;
  static final double GATE_OPENS = 8;
  /** Friday 22:00, counted from Monday 00:00. */
  static final double HOME_BY = 118;

  static final int STOPS_PER_TRUCK = 6;
  /** The warehouse of each truck, as an index into the list of places. */
  static final int[] TRUCKS = {0, 0, 0, 1, 2, 2, 3, 3, 4};
  static final int WAREHOUSES = 5;

  private Rules() {}

  /** What a late truck adds to a plan's score. It steers the planner and is never shown as money. */
  static double lateness(double end) {
    return end > HOME_BY ? 2000 + 500 * (end - HOME_BY) : 0;
  }
}
