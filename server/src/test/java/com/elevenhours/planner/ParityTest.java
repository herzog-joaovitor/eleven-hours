package com.elevenhours.planner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.io.IOException;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The page and the server must agree on the law, the roads and the costs. parity.json holds the page's own answers;
 * `npm run parity` in web writes it again.
 */
class ParityTest {
  private static final JsonMapper JSON = new JsonMapper();
  static final Roads ROADS = roads();
  private static final JsonNode EXPECTED = read("parity.json");

  record Expected(
      int seed, int[] orders, int[][] standard, double standardCost, int[][] planned, double plannedCost) {}

  static Stream<Expected> weeks() {
    return EXPECTED.get("weeks").valueStream().map(week -> JSON.treeToValue(week, Expected.class));
  }

  @ParameterizedTest
  @MethodSource("weeks")
  void sameWeekSamePlanSameCost(Expected page) {
    Week week = Week.random(ROADS, page.seed);
    assertThat(week.orders()).isEqualTo(page.orders);

    int[][] standard = Standard.stops(week);
    assertThat(standard).isDeepEqualTo(page.standard);
    assertThat(Planner.cost(week, standard, Trip.Freedom.STANDARD)).isCloseTo(page.standardCost, within(0.01));

    var found = new Search(week, page.seed + 7).run(standard, EXPECTED.get("rounds").asInt());
    assertThat(found.stops()).isDeepEqualTo(page.planned);
    assertThat(Planner.cost(week, found.stops(), Trip.Freedom.FINAL)).isCloseTo(page.plannedCost, within(0.01));
  }

  @Test
  void aLongerSearchIsCheaperAndDeliversEveryOrderOnce() {
    var plan = new Planner(ROADS, 2, 2000).plan(3);
    assertThat(plan.plannedCost()).isLessThan(plan.standardCost());
    assertThat(Stream.of(plan.stops()).flatMapToInt(java.util.Arrays::stream).toArray())
        .containsExactlyInAnyOrder(Week.random(ROADS, 3).orders());
    assertThat(Stream.of(plan.stops())).allMatch(stops -> stops.length <= Rules.STOPS_PER_TRUCK);
  }

  private static Roads roads() {
    JsonNode data = read("roads.json");
    return new Roads(
        data.get("places").valueStream().mapToInt(place -> place.get(1).asInt()).toArray(),
        JSON.treeToValue(data.get("nodes"), double[].class),
        JSON.treeToValue(data.get("edges"), double[][].class));
  }

  private static JsonNode read(String name) {
    try (var file = new ClassPathResource(name).getInputStream()) {
      return JSON.readTree(file);
    } catch (IOException e) {
      throw new IllegalStateException(e);
    }
  }
}
