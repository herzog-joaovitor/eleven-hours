package com.elevenhours.weeks;

/** @param stops for each truck, the places it visits, as indexes into the road file's list */
public record PlannedWeek(int seed, int[][] stops, double standardCost, double plannedCost, int planningMs) {}
