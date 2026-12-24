package com.elevenhours.weeks;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

@Repository
class WeekStore {
  private final JdbcClient db;
  private final JsonMapper json;
  private final String planner;

  WeekStore(JdbcClient db, JsonMapper json, RoadMap.PlannerVersion planner) {
    this.db = db;
    this.json = json;
    this.planner = planner.name();
  }

  Optional<PlannedWeek> find(int seed) {
    return db.sql(
            """
            select seed, stops, standard_cost, planned_cost, planning_ms
            from planned_week where planner = :planner and seed = :seed
            """)
        .param("planner", planner)
        .param("seed", seed)
        .query(
            (row, n) ->
                new PlannedWeek(
                    row.getInt("seed"),
                    json.readValue(row.getString("stops"), int[][].class),
                    row.getDouble("standard_cost"),
                    row.getDouble("planned_cost"),
                    row.getInt("planning_ms")))
        .optional();
  }

  void save(PlannedWeek week) {
    db.sql(
            """
            insert into planned_week (planner, seed, stops, standard_cost, planned_cost, planning_ms)
            values (:planner, :seed, :stops::jsonb, :standardCost, :plannedCost, :planningMs)
            on conflict do nothing
            """)
        .param("planner", planner)
        .param("seed", week.seed())
        .param("stops", json.writeValueAsString(week.stops()))
        .param("standardCost", week.standardCost())
        .param("plannedCost", week.plannedCost())
        .param("planningMs", week.planningMs())
        .update();
  }

  WeekStats stats() {
    return db.sql(
            """
            select count(*) as weeks,
                   count(*) filter (where planned_cost < standard_cost) as cheaper,
                   coalesce(percentile_cont(0.5) within group (order by saving), 0) as typical_saving,
                   coalesce(min(saving), 0) as smallest_saving,
                   coalesce(percentile_cont(0.5) within group (order by planning_ms), 0) as typical_planning_ms
            from planned_week where planner = :planner
            """)
        .param("planner", planner)
        .query(WeekStats.class)
        .single();
  }
}
