import { describe, expect, test } from 'vitest'
import { audit } from '../src/planner/audit'
import { Race } from '../src/planner/race'
import { summarise } from '../src/planner/summary'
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
