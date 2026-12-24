package com.elevenhours.weeks;

import com.elevenhours.planner.Planner;
import com.elevenhours.planner.Roads;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Loads the page's road file and builds the planner on it. */
@Configuration
class RoadMap {
  /** Raise this when a rule or a cost changes, so that weeks saved under the old one are planned again. */
  private static final String RULES_VERSION = "2";

  /** Names everything a saved plan depends on. */
  record PlannerVersion(String name) {}

  private final byte[] file;

  RoadMap() throws IOException {
    file = new ClassPathResource("roads.json").getContentAsByteArray();
  }

  @Bean
  Planner planner(JsonMapper json, PlannerSettings settings) {
    return new Planner(read(json, file), settings.searches(), settings.rounds());
  }

  @Bean
  PlannerVersion plannerVersion(PlannerSettings settings) throws NoSuchAlgorithmException {
    byte[] hash = MessageDigest.getInstance("SHA-256").digest(file);
    String roads = HexFormat.of().formatHex(hash, 0, 4);
    return new PlannerVersion(
        "%s-%s-%dx%d".formatted(RULES_VERSION, roads, settings.searches(), settings.rounds()));
  }

  static Roads read(JsonMapper json, byte[] file) {
    JsonNode data = json.readTree(file);
    int[] junctions = data.get("places").valueStream().mapToInt(place -> place.get(1).asInt()).toArray();
    double[] nodes = json.treeToValue(data.get("nodes"), double[].class);
    double[][] edges = json.treeToValue(data.get("edges"), double[][].class);
    return new Roads(junctions, nodes, edges);
  }
}
