package com.elevenhours.planner;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.PriorityQueue;

/** Hours and km between all places, by the quickest roads. */
public final class Roads {
  /** Warehouses come first. */
  final double[][] hours;
  final double[][] km;
  /** Where each place is on the map. */
  final double[] x;
  final double[] y;

  /**
   * @param junctionOf the junction where each place stands
   * @param nodes x and y of every junction, one after the other
   * @param edges [junction, junction, km, hours, ...] for each road
   */
  public Roads(int[] junctionOf, double[] nodes, double[][] edges) {
    int places = junctionOf.length;
    hours = new double[places][places];
    km = new double[places][places];
    x = new double[places];
    y = new double[places];
    List<List<Step>> steps = new ArrayList<>();
    for (int i = 0; i < nodes.length / 2; i++) steps.add(new ArrayList<>());
    for (double[] edge : edges) {
      int a = (int) edge[0];
      int b = (int) edge[1];
      steps.get(a).add(new Step(b, edge[2], edge[3]));
      steps.get(b).add(new Step(a, edge[2], edge[3]));
    }
    for (int from = 0; from < places; from++) {
      x[from] = nodes[2 * junctionOf[from]];
      y[from] = nodes[2 * junctionOf[from] + 1];
      spread(steps, junctionOf[from], junctionOf, hours[from], km[from]);
    }
  }

  public int places() {
    return x.length;
  }

  private record Step(int to, double km, double hours) {}

  private record Reached(int junction, double hours) {}

  /** Dijkstra's algorithm. */
  private static void spread(List<List<Step>> steps, int source, int[] junctionOf, double[] outHours, double[] outKm) {
    double[] best = new double[steps.size()];
    double[] length = new double[steps.size()];
    Arrays.fill(best, Double.POSITIVE_INFINITY);
    best[source] = 0;
    var queue = new PriorityQueue<Reached>((a, b) -> Double.compare(a.hours, b.hours));
    queue.add(new Reached(source, 0));
    for (Reached top = queue.poll(); top != null; top = queue.poll()) {
      if (top.hours > best[top.junction]) continue;
      for (Step step : steps.get(top.junction)) {
        double reached = top.hours + step.hours;
        if (reached >= best[step.to] - 1e-12) continue;
        best[step.to] = reached;
        length[step.to] = length[top.junction] + step.km;
        queue.add(new Reached(step.to, reached));
      }
    }
    for (int place = 0; place < junctionOf.length; place++) {
      outHours[place] = best[junctionOf[place]];
      outKm[place] = length[junctionOf[place]];
    }
  }
}
