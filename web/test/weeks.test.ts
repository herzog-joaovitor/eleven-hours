import { describe, expect, test } from 'vitest'
import { audit } from '../src/planner/audit'
import { Race } from '../src/planner/race'
import { progressAt, summarise } from '../src/planner/summary'
import type { Trip } from '../src/planner/types'
import { SCHEDULE } from '../src/planner/week'
import { roadData } from './data'

const run = (seed: number, rounds = 600) => {
  const race = new Race(roadData, seed)
  for (const step of race.plan(rounds)) void step
  return race
}
const faults = (race: Race) => [
  ...audit(race.week.world, race.standard),
  ...audit(race.week.world, race.planned),
]

describe('random weeks', () => {
  test.each(Array.from({ length: 25 }, (_, i) => 1000 + i))(
    'week %i stays legal through every problem',
    (seed) => {
      const race = run(seed)
      expect(faults(race)).toEqual([])
      for (const { kind, time } of SCHEDULE) {
        const past = (trips: Trip[]) =>
          trips.map((trip) =>
            trip.log.filter((e) => e.end < time - 1e-6).map((e) => [e.activity, e.end]),
          )
        const before = [past(race.standard), past(race.planned)]
        race.disturb(kind, time)
        expect(faults(race)).toEqual([])
        // What already happened can't change.
        expect([past(race.standard), past(race.planned)]).toEqual(before)
      }
      expect(summarise(race.planned).cost).toBeLessThan(summarise(race.standard).cost)
    },
  )

  test('the same number always gives the same week', () => {
    const results = [run(7), run(7)].map((race) => {
      for (const { kind, time } of SCHEDULE) race.disturb(kind, time)
      return [summarise(race.standard), summarise(race.planned)]
    })
    expect(results[0]).toEqual(results[1])
  })
})

test('money is counted as the week goes on, through every problem', () => {
  const race = run(3)
  const spent = (time: number) =>
    [race.standard, race.planned].map((trips) => progressAt(trips, time).cost)
  expect(spent(0)).toEqual([0, 0])
  let before = spent(0)
  const pending = SCHEDULE.slice()
  for (let time = 1; time <= 200; time++) {
    while (pending.length && pending[0].time <= time) {
      const next = pending.shift()!
      const paid = spent(next.time)
      race.disturb(next.kind, next.time)
      // A problem changes what comes next. It can't change what was already paid.
      spent(next.time).forEach((cost, side) => expect(cost).toBeCloseTo(paid[side], 3))
    }
    const now = spent(time)
    now.forEach((cost, side) => expect(cost).toBeGreaterThanOrEqual(before[side] - 1e-6))
    before = now
  }
  for (const trips of [race.standard, race.planned]) {
    const { cost, truckHours, km } = summarise(trips)
    const end = progressAt(trips, Infinity)
    expect(end.cost).toBeCloseTo(cost, 3)
    expect(end.truckHours).toBeCloseTo(truckHours, 3)
    expect(end.km).toBeCloseTo(km, 3)
  }
})

test('a problem can come up before every truck has left', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const race = run(seed, 200)
    for (const kind of ['road', 'customer', 'order'] as const) race.disturb(kind, 9.2)
    expect(faults(race)).toEqual([])
  }
})

test('a parked truck takes a new order when that is cheapest', () => {
  const seeds = Array.from({ length: 30 }, (_, i) => 100 + i)
  const sent = seeds.filter((seed) => {
    const race = run(seed)
    const before = race.planned
    const [truck] = race.disturb('order', 14.3)!.planned.trucks
    expect(faults(race)).toEqual([])
    if (before[truck].log.length) return false
    expect(race.planned[truck].start).toBeGreaterThanOrEqual(14.3)
    return true
  })
  expect(sent.length).toBeGreaterThan(0)
})

test('trucks on both sides stop for fuel', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const race = run(seed, 200)
    for (const { kind, time } of SCHEDULE) race.disturb(kind, time)
    for (const trip of [...race.standard, ...race.planned]) {
      const stops = trip.log.filter((e) => e.activity === 'fuel').map((e) => e.kmStart)
      const legs = [...stops, trip.km].map((km, i) => km - (stops[i - 1] ?? 0))
      expect(Math.max(...legs)).toBeLessThan(1600)
    }
  }
})

test('a new order goes to exactly one truck on each side', () => {
  const race = run(3)
  const result = race.disturb('order', 14.3)!
  if (result.problem.kind !== 'order') throw new Error('expected an order')
  const { place } = result.problem
  for (const { trips, trucks } of [result.standard, result.planned]) {
    expect(trucks).toHaveLength(1)
    expect(trips.filter((trip) => trip.stops.includes(place))).toEqual([trips[trucks[0]]])
  }
})

describe('the audit', () => {
  test('notices a sleep that is too short', () => {
    const race = run(3)
    const trip = race.planned.find((t) => t.log.some((e) => e.activity === 'sleep'))!
    const night = trip.log.findIndex((e) => e.activity === 'sleep')
    trip.log[night] = { ...trip.log[night], start: trip.log[night].end - 9 }
    expect(faults(race).join()).toContain('a daily rest that is too short')
  })

  test('notices a missing delivery', () => {
    const race = run(3)
    race.week.world.orders.push(race.week.spare[0])
    expect(faults(race).join()).toContain('do not match the orders')
  })
})
