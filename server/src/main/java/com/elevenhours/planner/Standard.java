package com.elevenhours.planner;

import static com.elevenhours.planner.Rules.STOPS_PER_TRUCK;
import static com.elevenhours.planner.Rules.TRUCKS;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.stream.IntStream;

/** Simple rules of thumb: the nearest warehouse, one direction for each truck, and the nearest next stop. */
final class Standard {
  private Standard() {}

  static int[][] stops(Week week) {
    double[][] km = week.roads().km;
    List<List<Integer>> orders = new ArrayList<>();
    for (int w = 0; w < Rules.WAREHOUSES; w++) orders.add(new ArrayList<>());
    for (int order : week.orders()) {
      int nearest = -1;
      for (int w = 0; w < Rules.WAREHOUSES; w++) {
        if (orders.get(w).size() >= trucksOf(w).length * STOPS_PER_TRUCK) continue;
        if (nearest < 0 || km[w][order] < km[nearest][order]) nearest = w;
      }
      orders.get(nearest).add(order);
    }

    int[][] stops = new int[TRUCKS.length][];
    for (int w = 0; w < Rules.WAREHOUSES; w++) {
      int[] trucks = trucksOf(w);
      List<Integer> around = byDirection(week.roads(), w, orders.get(w));
      for (int i = 0; i < trucks.length; i++) {
        int from = (int) Math.round((double) i * around.size() / trucks.length);
        int to = (int) Math.round((i + 1.0) * around.size() / trucks.length);
        stops[trucks[i]] = nearestNext(km, w, around.subList(from, to));
      }
    }
    return stops;
  }

  private static int[] trucksOf(int warehouse) {
    return IntStream.range(0, TRUCKS.length).filter(t -> TRUCKS[t] == warehouse).toArray();
  }

  /** Sorts places by compass direction, starting after the widest empty angle. */
  private static List<Integer> byDirection(Roads roads, int centre, List<Integer> places) {
    record Seen(int place, double angle) {}
    var sorted = new ArrayList<Seen>();
    for (int p : places)
      sorted.add(new Seen(p, Math.atan2(roads.y[p] - roads.y[centre], roads.x[p] - roads.x[centre])));
    sorted.sort(Comparator.comparingDouble(Seen::angle));
    int first = 0;
    double widest = -1;
    for (int i = 0; i < sorted.size(); i++) {
      double before = i > 0 ? sorted.get(i - 1).angle : sorted.getLast().angle - 2 * Math.PI;
      if (sorted.get(i).angle - before > widest) {
        widest = sorted.get(i).angle - before;
        first = i;
      }
    }
    var out = new ArrayList<Integer>();
    for (int i = 0; i < sorted.size(); i++) out.add(sorted.get((first + i) % sorted.size()).place);
    return out;
  }

  private static int[] nearestNext(double[][] km, int start, List<Integer> places) {
    var left = new ArrayList<>(places);
    int[] out = new int[places.size()];
    int at = start;
    for (int i = 0; i < out.length; i++) {
      int next = left.getFirst();
      for (int place : left) if (km[at][place] < km[at][next]) next = place;
      left.remove((Integer) next);
      out[i] = at = next;
    }
    return out;
  }
}
