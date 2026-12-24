package com.elevenhours.planner;

import java.util.Arrays;

/** The orders of one random week. The same number gives the same week as on the page. */
record Week(Roads roads, int seed, int[] orders, double[] closes) {
  private static final int ORDERS = 30;
  private static final double ONLY_MORNINGS = 0.35;

  static Week random(Roads roads, int seed) {
    var random = new Seeded(seed);
    int[] towns = new int[roads.places() - Rules.WAREHOUSES];
    Arrays.setAll(towns, i -> i + Rules.WAREHOUSES);
    towns = random.shuffled(towns);
    double[] closes = new double[roads.places()];
    for (int town : towns) closes[town] = random.next() < ONLY_MORNINGS ? 12 : 18;
    return new Week(roads, seed, Arrays.copyOf(towns, ORDERS), closes);
  }
}
