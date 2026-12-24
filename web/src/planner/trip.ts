import { drive, sleep, unload } from './clock'
import type { Clock } from './clock'
import { evaluate } from './evaluate'
import type { EvaluateOptions, Origin, Plan } from './evaluate'
import type { Tree } from './roads'
import { HOME_BY, RATES, RULES } from './rules'
import type { Entry, Place, Trip, Waypoint, World } from './types'

const freshClock = (): Clock => ({
  time: 0,
  km: 0,
  driving: 0,
  work: 0,
  eaten: false,
  tank: 0,
  log: null,
})

export const fromWarehouse = (world: World, warehouse: Place): Origin => ({
  clock: freshClock(),
  began: null,
  hours: world.roads.hours[warehouse],
  km: world.roads.km[warehouse],
})

const unused = (warehouse: Place): Trip => ({
  warehouse,
  stops: [],
  log: [],
  way: [],
  start: 0,
  end: 0,
  km: 0,
  cost: 0,
  late: false,
})

/** A trip that has not started yet. */
export function planTrip(
  world: World,
  warehouse: Place,
  stops: Place[],
  options: EvaluateOptions,
): Trip {
  if (!stops.length) return unused(warehouse)
  const origin = fromWarehouse(world, warehouse)
  return writeTrip(world, warehouse, origin, evaluate(world, origin, warehouse, stops, options))
}

/** A trip stopped at one moment: what happened stays, and the rest can be planned again. */
export interface FrozenTrip {
  origin: Origin
  log: Entry[]
  way: Waypoint[]
  served: Place[]
  open: Place[]
  /** The roads from here to a place. */
  route: (to: Place) => Waypoint[]
}

/** Turns a plan into the full log and the roads driven. */
export function writeTrip(
  world: World,
  warehouse: Place,
  origin: Origin,
  plan: Plan,
  past?: FrozenTrip,
): Trip {
  const { roads } = world
  const clock: Clock = { ...origin.clock, time: plan.start, log: [] }
  const way: Waypoint[] = past
    ? past.way.slice()
    : [{ kind: 'junction', id: roads.junctionOf(warehouse), road: null, km: 0 }]
  let at: Place | null = null

  for (const [leg, to] of [...plan.stops, warehouse].entries()) {
    if (plan.sleepFirst[leg]) sleep(clock)
    drive(
      clock,
      at === null ? origin.hours[to] : roads.hours[at][to],
      at === null ? origin.km[to] : roads.km[at][to],
      to,
    )
    if (at === null && past) way.push(...past.route(to))
    else follow(world, way, roads.treeFrom(at ?? warehouse), roads.junctionOf(to))
    if (leg < plan.stops.length) unload(clock, to, world)
    at = to
  }

  const log = [...(past?.log ?? []), ...clock.log!]
  const start = log[0].start
  return {
    warehouse,
    stops: [...(past?.served ?? []), ...plan.stops],
    log,
    way,
    start,
    end: clock.time,
    km: clock.km,
    cost: RATES.truckHour * (clock.time - start) + RATES.km * clock.km,
    late: clock.time > HOME_BY,
  }
}

function follow(world: World, way: Waypoint[], tree: Tree, junction: number): void {
  let km = way[way.length - 1].km
  for (const { road, to } of world.roads.follow(tree, junction)) {
    km += world.roads.data.edges[road][2]
    way.push({ kind: 'junction', id: to, road, km })
  }
}

/**
 * Stops a trip at a given hour. A driver who is asleep, resting, unloading or
 * fuelling finishes that first. Driving and waiting can be cut short.
 */
export function freezeTrip(world: World, trip: Trip, time: number): FrozenTrip {
  const log: Entry[] = []
  for (const entry of trip.log) {
    if (entry.start >= time - 1e-9) break
    const until = cutAt(entry, time)
    log.push(until < entry.end - 1e-9 ? cut(entry, until) : entry)
    if (until < entry.end - 1e-9) break
  }
  const last = log[log.length - 1]
  const served = log.filter((e) => e.activity === 'unload').map((e) => e.place!)
  const { way, ends } = splitWay(world, trip.way, last.kmEnd)

  // The truck can carry on or turn round, so each place is reached through the better end of its road.
  const trees = ends.map((end) => world.roads.spread(end.junction))
  const best = world.roads.data.places.map((_, place) => {
    const junction = world.roads.junctionOf(place)
    const options = ends.map((end, i) => ({
      end,
      tree: trees[i],
      hours: end.hours + trees[i].hours[junction],
      km: end.km + trees[i].km[junction],
    }))
    return options.reduce((a, b) => (b.hours < a.hours ? b : a))
  })

  return {
    origin: {
      clock: { ...last.after, time: last.end, km: last.kmEnd, log: null },
      began: trip.start,
      hours: best.map((b) => b.hours),
      km: best.map((b) => b.km),
    },
    log,
    way,
    served,
    open: trip.stops.filter((stop) => !served.includes(stop)),
    route: (to) => {
      const { end, tree } = best[to]
      const out: Waypoint[] = [
        { kind: 'junction', id: end.junction, road: end.road, km: last.kmEnd + end.km },
      ]
      follow(world, out, tree, world.roads.junctionOf(to))
      return end.road === null ? out.slice(1) : out
    },
  }
}

function cutAt(entry: Entry, time: number): number {
  if (entry.activity === 'drive' || entry.activity === 'wait') return Math.min(entry.end, time)
  // A long sleep may end as soon as the legal rest is complete.
  if (entry.activity === 'sleep')
    return Math.min(entry.end, Math.max(time, entry.start + RULES.dailyRest))
  return entry.end
}

function cut(entry: Entry, end: number): Entry {
  const missing = entry.end - end
  const share = (end - entry.start) / (entry.end - entry.start)
  const kmEnd = entry.kmStart + (entry.kmEnd - entry.kmStart) * share
  const { after } = entry
  if (entry.activity === 'sleep') return { ...entry, end }
  return {
    ...entry,
    end,
    kmEnd,
    after: {
      ...after,
      work: after.work - missing,
      driving: after.driving - (entry.activity === 'drive' ? missing : 0),
      tank: after.tank - (entry.kmEnd - kmEnd),
    },
  }
}

interface WayEnd {
  junction: number
  /** The road the truck is on, or null when it stands at the junction. */
  road: number | null
  hours: number
  km: number
}

/** Cuts the roads of a trip at a distance, and says which junctions can be reached from there. */
function splitWay(world: World, way: Waypoint[], km: number): { way: Waypoint[]; ends: WayEnd[] } {
  const next = way.findIndex((point) => point.km > km + 0.05)
  const done = next < 0 ? way.slice() : way.slice(0, next)
  const last = done[done.length - 1]
  if (last.kind === 'junction' && (next < 0 || km - last.km <= 0.05))
    return { way: done, ends: [{ junction: last.id, road: null, hours: 0, km: 0 }] }

  const ahead = next < 0 ? last : way[next]
  const road = ahead.road!
  const [a, b, roadKm, roadHours] = world.roads.data.edges[road]
  const to = ahead.kind === 'junction' ? ahead.id : ahead.to
  const from = a === to ? b : a
  const shareOf = (point: Waypoint) =>
    point.kind === 'junction'
      ? point.id === to
        ? 1
        : 0
      : point.to === to
        ? point.share
        : 1 - point.share
  const start = last.kind === 'junction' ? 0 : shareOf(last)
  const length = ahead.km - last.km
  const share =
    start + (length > 0 ? ((shareOf(ahead) - start) * Math.max(0, km - last.km)) / length : 0)
  if (last.kind === 'junction' || km - last.km > 0.05)
    done.push({ kind: 'between', from, to, share, road, km })
  return {
    way: done,
    ends: [
      { junction: to, road, hours: roadHours * (1 - share), km: roadKm * (1 - share) },
      { junction: from, road, hours: roadHours * share, km: roadKm * share },
    ],
  }
}

/** Km driven at a given hour. */
export function kmAt(trip: Trip, time: number): number {
  let km = 0
  for (const entry of trip.log) {
    if (entry.start > time) break
    const share = entry.end <= time ? 1 : (time - entry.start) / (entry.end - entry.start)
    km = entry.kmStart + (entry.kmEnd - entry.kmStart) * share
  }
  return km
}

/** Whether a truck is on the road and will be for a while. */
export const isAway = (trip: Trip, time: number) =>
  trip.log.length > 0 && trip.start < time && trip.end > time + 0.5

/** Whether a truck still stands at its warehouse, with or without orders to deliver. */
export const isWaiting = (trip: Trip, time: number) => !trip.log.length || trip.start >= time

export const stopsAfter = (trip: Trip, time: number): Place[] =>
  trip.log.filter((e) => e.activity === 'unload' && e.start > time).map((e) => e.place!)

export const usesRoadAfter = (trip: Trip, time: number, road: number): boolean => {
  const km = kmAt(trip, time)
  return trip.way.some((point) => point.road === road && point.km > km)
}
