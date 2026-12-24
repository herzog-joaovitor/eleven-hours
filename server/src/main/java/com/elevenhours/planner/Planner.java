package com.elevenhours.planner;

import java.util.Comparator;
import java.util.stream.IntStream;

/** Plans a whole random week. Plain Java: it knows nothing about Spring, the web or the database. */
public final class Planner {
  private final Roads roads;
  private final int searches;
  private final int rounds;

  /**
   * @param searches how many searches to run side by side, each with its own luck
   * @param rounds how many rounds each of them gets
   */
  public Planner(Roads roads, int searches, int rounds) {
    this.roads = roads;
    this.searches = searches;
    this.rounds = rounds;
  }

  /** @param stops the places each truck visits, in order */
  public record Plan(int[][] stops, double standardCost, double plannedCost) {}

  public Plan plan(int seed) {
    Week week = Week.random(roads, seed);
    int[][] standard = Standard.stops(week);
    Search.Result best =
        IntStream.range(0, searches)
            .parallel()
            .mapToObj(i -> new Search(week, seed + 7 + i * 1_000_003).run(standard, rounds))
            .min(Comparator.comparingDouble(Search.Result::score))
            .orElseThrow();
    return new Plan(
        best.stops(),
        cost(week, standard, Trip.Freedom.STANDARD),
        cost(week, best.stops(), Trip.Freedom.FINAL));
  }

  static double cost(Week week, int[][] stops, Trip.Freedom freedom) {
    double total = 0;
    for (int truck = 0; truck < stops.length; truck++)
      total += Trip.plan(week, Rules.TRUCKS[truck], stops[truck], freedom).cost();
    return total;
  }
}
