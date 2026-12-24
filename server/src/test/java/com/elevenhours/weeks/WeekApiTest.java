package com.elevenhours.weeks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/** Runs against a real PostgreSQL: DATABASE_URL, or a local database called elevenhours. */
@SpringBootTest(properties = {"planner.searches=1", "planner.rounds=50", "planner.per-hour=2"})
@AutoConfigureMockMvc
class WeekApiTest {
  @Autowired MockMvc http;
  @Autowired JdbcClient db;
  @Autowired WeekService weeks;

  @BeforeEach
  void empty() {
    // Only the weeks of this test's own planner settings.
    db.sql("delete from planned_week where planner like '%-1x50'").update();
  }

  @Test
  void plansAWeekOnceAndCountsIt() throws Exception {
    var first = http.perform(get("/api/weeks/3").header("CF-Connecting-IP", "192.0.2.1")).andReturn();
    var planned =
        http.perform(asyncDispatch(first))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.stops.length()").value(9))
            .andReturn();
    var again = http.perform(get("/api/weeks/3").header("CF-Connecting-IP", "192.0.2.1")).andReturn();
    var saved = http.perform(asyncDispatch(again)).andExpect(status().isOk()).andReturn();
    assertThat(saved.getResponse().getContentAsString()).isEqualTo(planned.getResponse().getContentAsString());

    http.perform(get("/api/stats"))
        .andExpect(jsonPath("$.weeks").value(1))
        .andExpect(jsonPath("$.cheaper").value(1))
        .andExpect(jsonPath("$.typicalSaving").isNumber());
  }

  @Test
  void twoVisitorsShareOnePlan() {
    var a = weeks.plan(11);
    var b = weeks.plan(11);
    assertThat(a.join().stops()).isDeepEqualTo(b.join().stops());
    assertThat(weeks.stats().weeks()).isEqualTo(1);
  }

  @Test
  void statsWorkBeforeAnyWeekIsPlanned() throws Exception {
    http.perform(get("/api/stats")).andExpect(status().isOk()).andExpect(jsonPath("$.weeks").value(0));
  }

  @Test
  void refusesNumbersThatAreNotWeeks() throws Exception {
    http.perform(get("/api/weeks/-1")).andExpect(status().isBadRequest());
    http.perform(get("/api/weeks/1000000")).andExpect(status().isBadRequest());
    http.perform(get("/api/weeks/abc")).andExpect(status().isBadRequest());
  }

  @Test
  void stopsAVisitorWhoAsksForTooManyNewWeeks() throws Exception {
    for (int seed : new int[] {21, 22})
      http.perform(asyncDispatch(http.perform(get("/api/weeks/" + seed).header("CF-Connecting-IP", "192.0.2.2")).andReturn()))
          .andExpect(status().isOk());
    http.perform(get("/api/weeks/23").header("CF-Connecting-IP", "192.0.2.2")).andExpect(status().isTooManyRequests());
    http.perform(get("/api/weeks/21").header("CF-Connecting-IP", "192.0.2.2")).andExpect(status().isOk());
  }

  @Test
  void onlyThePageMayCallFromABrowser() throws Exception {
    http.perform(get("/api/stats").header("Origin", "http://localhost:5173"))
        .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
    http.perform(get("/api/stats").header("Origin", "https://example.com")).andExpect(status().isForbidden());
  }
}
