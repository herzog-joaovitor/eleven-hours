package com.elevenhours.planner;

/** The generator the page uses (mulberry32), so that a week's number gives the same week on both. */
final class Seeded {
  private int state;

  Seeded(int seed) {
    state = seed;
  }

  double next() {
    state += 0x6d2b79f5;
    int t = (state ^ (state >>> 15)) * (1 | state);
    t = (t + (t ^ (t >>> 7)) * (61 | t)) ^ t;
    return ((t ^ (t >>> 14)) & 0xffffffffL) / 4294967296.0;
  }

  int[] shuffled(int[] items) {
    int[] out = items.clone();
    for (int i = out.length - 1; i > 0; i--) {
      int j = (int) (next() * (i + 1));
      int moved = out[i];
      out[i] = out[j];
      out[j] = moved;
    }
    return out;
  }
}
