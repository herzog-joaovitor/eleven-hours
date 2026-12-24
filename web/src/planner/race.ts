import { audit } from './audit'
import { plannedAnswer, plannedTrips, searchWeek } from './planner'
import { seeded } from './random'
import type { RoadData } from './roads'
import { standardAnswer, standardStops, standardTrips } from './standard'
import { lateness } from './rules'
import type { Answer, Place, Problem, ProblemKind, Trip } from './types'
import { applyProblem, findProblem, randomWeek } from './week'
import type { Week } from './week'

export const SEARCH_ROUNDS = 4000

/** One random week, planned by both sides. No screen and no clock, so tests can run it whole. */
export class Race {
  readonly week: Week
  standard: Trip[]
  planned: Trip[]

  constructor(data: RoadData, seed: number) {
    this.week = randomWeek(data, seed)
    const stops = standardStops(this.week.world)
    this.standard = standardTrips(this.week.world, stops)
    this.planned = plannedTrips(this.week.world, stops)
  }

  /** Improves the plan step by step, so that a page can show it happening. */
  *plan(rounds = SEARCH_ROUNDS): Generator<{ done: number; tripsTried: number }, void> {
    const { world, seed } = this.week
    let shown = ''
    for (const step of searchWeek(world, standardStops(world), seeded(seed + 7), rounds)) {
      const key = JSON.stringify(step.stops)
      if (key !== shown) this.planned = plannedTrips(world, step.stops)
      shown = key
      yield { done: step.done, tripsTried: step.tripsTried }
    }
  }

  /** Takes a plan from outside, if it breaks no rule and is cheaper than the one found here. */
  adopt(stops: Place[][]): boolean {
    const { world } = this.week
    const ordered = new Set(world.orders)
    if (!stops.flat().every((stop) => ordered.has(stop))) return false
    const trips = plannedTrips(world, stops)
    if (score(trips) >= score(this.planned) - 0.01 || audit(world, trips).length) return false
    this.planned = trips
    return true
  }

  /** Something goes wrong. Both sides hear of it at the same moment. */
  disturb(
    kind: ProblemKind,
    time: number,
  ): { problem: Problem; standard: Answer; planned: Answer } | null {
    const problem = findProblem(this.week, [this.standard, this.planned], kind, time)
    if (!problem) return null
    applyProblem(this.week.world, problem)
    const standard = standardAnswer(this.week.world, this.standard, problem)
    const planned = plannedAnswer(this.week.world, this.planned, problem)
    this.standard = standard.trips
    this.planned = planned.trips
    return { problem, standard, planned }
  }
}

const score = (trips: Trip[]) => trips.reduce((sum, t) => sum + t.cost + lateness(t.end), 0)
