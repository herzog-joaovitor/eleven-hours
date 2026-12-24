import { isAway, isWaiting, stopsAfter, usesRoadAfter } from './trip'
import type { Answer, Option, Problem, Trip } from './types'

/** Whether a problem gets in the way of a trip. New orders are given out separately. */
export function isAffected(trip: Trip, problem: Problem): boolean {
  const { time } = problem
  if (problem.kind === 'order' || !(isAway(trip, time) || isWaiting(trip, time))) return false
  return problem.kind === 'road'
    ? usesRoadAfter(trip, problem.time, problem.road)
    : stopsAfter(trip, problem.time).includes(problem.place)
}

export function applyAnswer(
  before: Trip[],
  changed: Map<number, Trip>,
  plansChecked: number,
  options: Option[] = [],
): Answer {
  const trips = before.map((trip, truck) => changed.get(truck) ?? trip)
  const trucks = [...changed.keys()]
  const extraCost = trucks.reduce((sum, t) => sum + trips[t].cost - before[t].cost, 0)
  return { trips, trucks, extraCost, plansChecked, options }
}
