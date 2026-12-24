import { applyAnswer, isAffected } from './answer'
import { evaluate } from './evaluate'
import type { EvaluateOptions, Origin, Plan } from './evaluate'
import { shuffled } from './random'
import { LATE_WEIGHT_IN_TROUBLE, STOPS_PER_TRUCK, TRUCKS, lateness } from './rules'
import { freezeTrip, fromWarehouse, isAway, isWaiting, planTrip, writeTrip } from './trip'
import type { Answer, Place, Problem, Trip, World } from './types'

export interface Progress {
  stops: Place[][]
  /** From 0 to 1. */
  done: number
  tripsTried: number
}

/** Leaving later can save hours of waiting at a gate. */
const DEPARTURES = [5, 6, 7, 8, 9, 10, 11, 12]

const HOT = 900
const COLD = 8
const MOST_REMOVED = 6

/**
 * Ruin and recreate with simulated annealing. Each round takes a few nearby
 * orders out and puts each one back where the week gets cheapest. Better weeks
 * are kept, and slightly worse ones sometimes too, less often as time goes on.
 */
export function* searchWeek(
  world: World,
  start: Place[][],
  random: () => number,
  rounds: number,
): Generator<Progress, void> {
  const { orders } = world
  const { km } = world.roads
  const origins = TRUCKS.map((warehouse) => fromWarehouse(world, warehouse))
  const known = new Map<string, number>()

  const score = (truck: number, stops: Place[]): number => {
    if (!stops.length) return 0
    const key = `${TRUCKS[truck]}:${stops.join()}`
    let value = known.get(key)
    if (value === undefined) {
      const options = { departures: [6, 8], earlySleep: true, width: 3 }
      value = evaluate(world, origins[truck], TRUCKS[truck], stops, options).score
      known.set(key, value)
    }
    return value
  }

  let week = start.map((stops) => stops.slice())
  let scores = week.map((stops, truck) => score(truck, stops))
  let total = sum(scores)
  let best = week
  let bestTotal = total

  for (let round = 0; round < rounds; round++) {
    const temperature = HOT * (COLD / HOT) ** (round / rounds)
    const count = 1 + Math.floor(random() * MOST_REMOVED)
    const centre = orders[Math.floor(random() * orders.length)]
    const nearest =
      random() < 0.25
        ? shuffled(orders, random)
        : orders.slice().sort((a, b) => km[centre][a] - km[centre][b])
    const removed = shuffled(nearest.slice(0, count), random)

    const next = week.map((stops) => stops.filter((stop) => !removed.includes(stop)))
    const nextScores = next.map((stops, truck) =>
      stops.length === week[truck].length ? scores[truck] : score(truck, stops),
    )
    if (!removed.every((order) => insertCheapest(next, nextScores, order, score, random))) continue

    const nextTotal = sum(nextScores)
    if (nextTotal < total - temperature * Math.log(random() || 1e-9)) {
      week = next
      scores = nextScores
      total = nextTotal
      if (total < bestTotal - 1e-6) {
        best = week
        bestTotal = total
      }
    }
    if (round % 8 === 7) yield { stops: best, done: (round + 1) / rounds, tripsTried: known.size }
  }
  yield { stops: best, done: 1, tripsTried: known.size }
}

/** Puts an order back in the cheapest spot. Now and then a spot is skipped, which keeps the search varied. */
function insertCheapest(
  week: Place[][],
  scores: number[],
  order: Place,
  score: (truck: number, stops: Place[]) => number,
  random: () => number,
): boolean {
  let best: { truck: number; stops: Place[]; score: number; extra: number } | null = null
  for (let truck = 0; truck < week.length; truck++) {
    const stops = week[truck]
    if (stops.length >= STOPS_PER_TRUCK) continue
    const sameAsLast = truck > 0 && TRUCKS[truck] === TRUCKS[truck - 1]
    if (sameAsLast && !stops.length && !week[truck - 1].length) continue
    for (let i = 0; i <= stops.length; i++) {
      if (random() < 0.06) continue
      const tried = [...stops.slice(0, i), order, ...stops.slice(i)]
      const value = score(truck, tried)
      const extra = value - scores[truck]
      if (!best || extra < best.extra) best = { truck, stops: tried, score: value, extra }
    }
  }
  if (!best) return false
  week[best.truck] = best.stops
  scores[best.truck] = best.score
  return true
}

export const plannedTrips = (world: World, stops: Place[][]): Trip[] =>
  stops.map((list, truck) =>
    planTrip(world, TRUCKS[truck], list, {
      departures: DEPARTURES,
      earlySleep: true,
      width: 8,
    }),
  )

/**
 * Works out what is left of the week again. Goods are already on board, so
 * orders stay on their truck, but any truck may take a new order, visit its
 * other stops in a new sequence, and sleep somewhere else. A truck that is still
 * at its warehouse may also leave at another hour.
 */
export function plannedAnswer(world: World, trips: Trip[], problem: Problem): Answer {
  const { time } = problem
  const changed = new Map<number, Trip>()
  let checked = 0
  const solve = (truck: number, origin: Origin, stops: Place[], departures?: number[]) =>
    bestOrder(stops, (tried, width) => {
      checked++
      const options: EvaluateOptions = {
        departures,
        earlySleep: true,
        width,
        lateWeight: LATE_WEIGHT_IN_TROUBLE,
      }
      return evaluate(world, origin, TRUCKS[truck], tried, options)
    })
  const planAgain = (truck: number, extraStops: Place[] = []): Trip => {
    const trip = trips[truck]
    const warehouse = TRUCKS[truck]
    if (isWaiting(trip, time)) {
      const origin = fromWarehouse(world, warehouse)
      const nextDay = Array.from({ length: 24 }, (_, i) => Math.ceil(time) + i)
      const plan = solve(truck, origin, [...trip.stops, ...extraStops], nextDay)
      return writeTrip(world, warehouse, origin, plan)
    }
    const frozen = freezeTrip(world, trip, time)
    const plan = solve(truck, frozen.origin, [...frozen.open, ...extraStops])
    return writeTrip(world, warehouse, frozen.origin, plan, frozen)
  }

  if (problem.kind !== 'order') {
    trips.forEach((trip, truck) => {
      if (isAffected(trip, problem)) changed.set(truck, planAgain(truck))
    })
    return applyAnswer(trips, changed, checked)
  }

  const hasRoom = (trip: Trip) =>
    isWaiting(trip, time)
      ? trip.stops.length < STOPS_PER_TRUCK
      : isAway(trip, time) && freezeTrip(world, trip, time).open.length <= STOPS_PER_TRUCK
  const worth = (trip: Trip) => trip.cost + lateness(trip.end, LATE_WEIGHT_IN_TROUBLE)
  const candidates = trips
    .flatMap((before, truck) => {
      if (!hasRoom(before)) return []
      const trip = planAgain(truck, [problem.place])
      return [{ truck, trip, extra: worth(trip) - worth(before) }]
    })
    .sort((a, b) => a.extra - b.extra)
  const [chosen] = candidates
  if (chosen) changed.set(chosen.truck, chosen.trip)
  return applyAnswer(
    trips,
    changed,
    checked,
    candidates.map(({ truck, trip }) => ({
      truck,
      extraCost: trip.cost - trips[truck].cost,
      end: trip.end,
      late: trip.late,
    })),
  )
}

/** Tries every sequence of a short list. For a longer one, moves one stop at a time until nothing helps. */
function bestOrder(stops: Place[], evaluateStops: (stops: Place[], width: number) => Plan): Plan {
  let best = evaluateStops(stops, 3)
  const consider = (tried: Place[]) => {
    const plan = evaluateStops(tried, 3)
    if (plan.score < best.score - 1e-6) best = plan
  }
  if (stops.length < 6) {
    for (const sequence of sequences(stops)) consider(sequence)
  } else {
    for (let previous = Infinity; best.score < previous - 1e-6;) {
      previous = best.score
      const current = best.stops
      for (let from = 0; from < current.length; from++)
        for (let to = 0; to < current.length; to++) {
          if (from === to) continue
          const moved = current.slice()
          moved.splice(to, 0, ...moved.splice(from, 1))
          consider(moved)
        }
    }
  }
  return evaluateStops(best.stops, 8)
}

function* sequences(items: Place[]): Generator<Place[]> {
  if (items.length < 2) yield items
  else
    for (let i = 0; i < items.length; i++)
      for (const rest of sequences(items.filter((_, j) => j !== i))) yield [items[i], ...rest]
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
