package com.elevenhours.weeks;

/** How the planner has done over every week saved so far. Savings are shares of the standard cost. */
public record WeekStats(
    int weeks, int cheaper, double typicalSaving, double smallestSaving, double typicalPlanningMs) {}
