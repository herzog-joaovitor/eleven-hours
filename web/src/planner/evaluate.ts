import { copyClock, drive, sleep, unload } from './clock'
import type { Clock } from './clock'
import { RATES, lateness } from './rules'
import type { Place, World } from './types'

/** Where a trip, or what is left of it, starts from. */
export interface Origin {
  clock: Clock
  /** When the trip began. Null while the departure hour is still open. */
  began: number | null
  /** Hours and km from here to every place. */
  hours: number[]
  km: number[]
}

export interface Plan {
  stops: Place[]
  /** For each leg, whether the driver sleeps before setting off, earlier than the law asks. */
  sleepFirst: boolean[]
  start: number
  end: number
  km: number
  cost: number
  /** Cost plus the penalty for a late truck. Only used to compare plans. */
  score: number
}

export interface EvaluateOptions {
  /** Hours at which the truck may leave. Leave it out for a trip that is under way. */
  departures?: number[]
  /** Let the driver sleep early when that suits the opening hours better. */
  earlySleep: boolean
  /** How many half-finished versions to keep after each stop. */
  width?: number
  /** How much a late truck counts, from 0 to 1. */
  lateWeight?: number
}

interface Draft {
  clock: Clock
  sleepFirst: boolean[]
}

/** Plays a list of stops forward and returns the cheapest legal way to drive it. */
export function evaluate(
  world: World,
  origin: Origin,
  warehouse: Place,
  stops: Place[],
  { departures, earlySleep, width = 6, lateWeight = 1 }: EvaluateOptions,
): Plan {
  const { hours, km } = world.roads
  let best: Plan | null = null

  for (const start of departures ?? [origin.clock.time]) {
    const first = copyClock(origin.clock)
    first.time = start
    let drafts: Draft[] = [{ clock: first, sleepFirst: [] }]
    let at: Place | null = null

    for (let leg = 0; leg <= stops.length; leg++) {
      const to = leg < stops.length ? stops[leg] : warehouse
      const legHours = at === null ? origin.hours[to] : hours[at][to]
      const legKm = at === null ? origin.km[to] : km[at][to]
      const next: Draft[] = []
      for (const draft of drafts) {
        for (const early of earlySleep && draft.clock.work >= 1 ? [false, true] : [false]) {
          const clock = copyClock(draft.clock)
          if (early) sleep(clock)
          drive(clock, legHours, legKm, to)
          if (leg < stops.length) unload(clock, to, world)
          if (next.some((other) => isAsGood(other.clock, clock))) continue
          next.push({ clock, sleepFirst: [...draft.sleepFirst, early] })
        }
      }
      if (next.length > width) {
        next.sort((a, b) => a.clock.time - b.clock.time)
        next.length = width
      }
      drafts = next
      at = to
    }

    for (const { clock, sleepFirst } of drafts) {
      const cost = RATES.truckHour * (clock.time - (origin.began ?? start)) + RATES.km * clock.km
      const score = cost + lateness(clock.time, lateWeight)
      if (!best || score < best.score)
        best = { stops, sleepFirst, start, end: clock.time, km: clock.km, cost, score }
    }
  }
  return best!
}

/** Whether a driver is no later and no more tired than another one at the same stop. */
const isAsGood = (a: Clock, b: Clock) =>
  a.time <= b.time + 1e-9 &&
  a.work <= b.work + 1e-9 &&
  a.driving <= b.driving + 1e-9 &&
  (a.eaten || !b.eaten)
