import { seeded, shuffled } from './random'
import { Roads } from './roads'
import type { RoadData } from './roads'
import { WAREHOUSES } from './rules'
import { isAway, kmAt, stopsAfter } from './trip'
import type { Place, Problem, ProblemKind, Trip, World } from './types'

export interface Week {
  seed: number
  world: World
  random: () => number
  /** Towns that have not ordered anything yet, in the order they will. */
  spare: Place[]
}

const ORDERS = 30
const ONLY_MORNINGS = 0.35

export function randomWeek(data: RoadData, seed: number): Week {
  const random = seeded(seed)
  const towns = shuffled(data.places.map((_, place) => place).slice(WAREHOUSES), random)
  const closes: Record<Place, number> = {}
  for (const town of towns) closes[town] = random() < ONLY_MORNINGS ? 12 : 18
  const world = { roads: new Roads(data), orders: towns.slice(0, ORDERS), closes, opensFrom: {} }
  return { seed, world, random, spare: towns.slice(ORDERS) }
}

/** What goes wrong in every week, and when. */
export const SCHEDULE: readonly { kind: ProblemKind; time: number }[] = [
  { kind: 'order', time: 14.3 },
  { kind: 'customer', time: 33.2 },
  { kind: 'road', time: 40.2 },
  { kind: 'order', time: 57.3 },
]

/**
 * Finds a problem that both sides have to deal with. It is chosen without
 * looking at how well either side would handle it.
 */
export function findProblem(
  week: Week,
  sides: readonly Trip[][],
  kind: ProblemKind,
  time: number,
): Problem | null {
  if (kind === 'order') {
    const place = week.spare.shift()
    return place === undefined ? null : { kind, time, place }
  }
  return kind === 'customer' ? closedCustomer(week, sides, time) : closedRoad(week, sides, time)
}

function closedCustomer(week: Week, sides: readonly Trip[][], time: number): Problem | null {
  const opensFrom = Math.floor(time / 24) * 24 + 24 + 14
  const waiting = sides.map((trips) => new Set(trips.flatMap((trip) => stopsAfter(trip, time + 1))))
  const both = [...waiting[0]].filter((place) => waiting.every((places) => places.has(place)))
  const visitsTooEarly = (trips: Trip[], place: Place) =>
    trips.some((trip) =>
      trip.log.some((e) => e.activity === 'unload' && e.place === place && e.start < opensFrom),
    )
  const hitsAll = both.filter((place) => sides.every((trips) => visitsTooEarly(trips, place)))
  const hitsOne = both.filter((place) => sides.some((trips) => visitsTooEarly(trips, place)))
  const pool = hitsAll.length ? hitsAll : hitsOne
  if (!pool.length) return null
  const place = pool[Math.floor(week.random() * pool.length)]
  return { kind: 'customer', time, place, opensFrom }
}

function closedRoad(week: Week, sides: readonly Trip[][], time: number): Problem | null {
  const { roads } = week.world
  const used = new Map<number, number>()
  const occupied = new Set<number>()
  for (const trips of sides) {
    const ahead = new Set<number>()
    for (const trip of trips) {
      if (!isAway(trip, time)) continue
      const km = kmAt(trip, time)
      trip.way.forEach((point, i) => {
        if (point.road === null || i === 0) return
        const from = trip.way[i - 1].km
        if (from <= km + 5 && point.km >= km - 5) occupied.add(point.road)
        else if (from > km && from < km + 1400) ahead.add(point.road)
      })
    }
    for (const road of ahead) used.set(road, (used.get(road) ?? 0) + 1)
  }
  const pool = [...used]
    .filter(([road, count]) => count === sides.length && !occupied.has(road))
    .map(([road]) => road)
    .filter((road) => !roads.closed.has(road) && roads.data.edges[road][2] > 8)

  // Of a few random roads, close the one with the longest way round, so the change can be seen.
  let worst: { road: number; detour: number } | null = null
  for (const road of shuffled(pool, week.random).slice(0, 25)) {
    const detour = roads.detour(road)
    if (detour > 0.7 && detour < 5 && detour > (worst?.detour ?? 0)) worst = { road, detour }
  }
  return worst && { kind: 'road', time, road: worst.road }
}

/** Makes the problem real for both sides. */
export function applyProblem(world: World, problem: Problem): void {
  if (problem.kind === 'order') world.orders.push(problem.place)
  else if (problem.kind === 'road') world.roads.close(problem.road)
  else {
    world.opensFrom[problem.place] = problem.opensFrom
    world.closes[problem.place] = 18
  }
}
