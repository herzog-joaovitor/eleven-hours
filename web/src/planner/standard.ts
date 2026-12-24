import { applyAnswer, isAffected } from './answer'
import { evaluate } from './evaluate'
import { STOPS_PER_TRUCK, TRUCKS } from './rules'
import { freezeTrip, isAway, planTrip, writeTrip } from './trip'
import type { FrozenTrip } from './trip'
import type { Answer, Place, Problem, Trip, World } from './types'

const DEPARTURE = 6

/**
 * Planning by simple rules of thumb: every order goes to the nearest
 * warehouse, every truck covers one direction, and the next stop is always the
 * nearest one. Drivers sleep when the law tells them to.
 */
export function standardStops(world: World): Place[][] {
  const { km } = world.roads
  const warehouses = [...new Set<Place>(TRUCKS)]
  const orders = new Map<Place, Place[]>(warehouses.map((w) => [w, []]))
  const room = (w: Place) => TRUCKS.filter((t) => t === w).length * STOPS_PER_TRUCK

  for (const order of world.orders) {
    const open = warehouses.filter((w) => orders.get(w)!.length < room(w))
    const nearest = open.reduce((a, b) => (km[b][order] < km[a][order] ? b : a))
    orders.get(nearest)!.push(order)
  }

  const stops: Place[][] = TRUCKS.map(() => [])
  for (const [warehouse, list] of orders) {
    const trucks = TRUCKS.flatMap((w, truck) => (w === warehouse ? [truck] : []))
    const around = byDirection(world, warehouse, list)
    trucks.forEach((truck, i) => {
      const from = Math.round((i * around.length) / trucks.length)
      const to = Math.round(((i + 1) * around.length) / trucks.length)
      stops[truck] = nearestNext(world, warehouse, around.slice(from, to))
    })
  }
  return stops
}

/** Sorts places by compass direction, starting after the widest empty angle. */
function byDirection(world: World, centre: Place, places: Place[]): Place[] {
  const { nodes } = world.roads.data
  const position = (p: Place) => {
    const j = world.roads.junctionOf(p) * 2
    return [nodes[j], nodes[j + 1]]
  }
  const [x0, y0] = position(centre)
  const sorted = places
    .map((place) => {
      const [x, y] = position(place)
      return { place, angle: Math.atan2(y - y0, x - x0) }
    })
    .sort((a, b) => a.angle - b.angle)
  let first = 0
  let widest = -1
  sorted.forEach(({ angle }, i) => {
    const before = i ? sorted[i - 1].angle : sorted[sorted.length - 1].angle - 2 * Math.PI
    if (angle - before > widest) {
      widest = angle - before
      first = i
    }
  })
  return [...sorted.slice(first), ...sorted.slice(0, first)].map((s) => s.place)
}

function nearestNext(world: World, start: Place, places: Place[]): Place[] {
  const left = places.slice()
  const out: Place[] = []
  let at = start
  while (left.length) {
    const next = left.reduce((a, b) => (world.roads.km[at][b] < world.roads.km[at][a] ? b : a))
    left.splice(left.indexOf(next), 1)
    out.push(next)
    at = next
  }
  return out
}

export const standardTrips = (world: World, stops: Place[][]): Trip[] =>
  stops.map((list, truck) =>
    planTrip(world, TRUCKS[truck], list, { departures: [DEPARTURE], earlySleep: false }),
  )

/** The closest truck takes a new order next. For anything else, drivers keep their list of stops. */
export function standardAnswer(world: World, trips: Trip[], problem: Problem): Answer {
  const carryOn = (truck: number, frozen: FrozenTrip, stops: Place[]) => {
    const { origin } = frozen
    const plan = evaluate(world, origin, TRUCKS[truck], stops, { earlySleep: false })
    return writeTrip(world, TRUCKS[truck], origin, plan, frozen)
  }
  const changed = new Map<number, Trip>()

  if (problem.kind === 'order') {
    const closest = trips
      .flatMap((trip, truck) =>
        isAway(trip, problem.time)
          ? [{ truck, frozen: freezeTrip(world, trip, problem.time) }]
          : [],
      )
      .filter(({ frozen }) => frozen.open.length <= STOPS_PER_TRUCK)
      .sort(
        (a, b) => a.frozen.origin.hours[problem.place] - b.frozen.origin.hours[problem.place],
      )[0]
    if (closest) {
      const { truck, frozen } = closest
      changed.set(truck, carryOn(truck, frozen, [problem.place, ...frozen.open]))
    }
  } else {
    trips.forEach((trip, truck) => {
      if (!isAffected(trip, problem)) return
      const frozen = freezeTrip(world, trip, problem.time)
      changed.set(truck, carryOn(truck, frozen, frozen.open))
    })
  }
  return applyAnswer(trips, changed, changed.size)
}
