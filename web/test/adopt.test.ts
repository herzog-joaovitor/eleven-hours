import { expect, test } from 'vitest'
import { audit } from '../src/planner/audit'
import { Race } from '../src/planner/race'
import { roadData } from './data'

const better = () => {
  const race = new Race(roadData, 3)
  for (const step of race.plan(400)) void step
  return race.planned.map((trip) => trip.stops)
}

test('a cheaper plan from the server replaces the page’s own', () => {
  const race = new Race(roadData, 3)
  expect(race.adopt(better())).toBe(true)
  expect(audit(race.week.world, race.planned)).toEqual([])
})

test('a plan that is no cheaper is ignored', () => {
  const race = new Race(roadData, 3)
  const own = race.planned
  expect(race.adopt(own.map((trip) => trip.stops))).toBe(false)
  expect(race.planned).toBe(own)
})

test('a plan that skips, repeats or invents an order is ignored', () => {
  const race = new Race(roadData, 3)
  const stops = better()
  const busy = stops.findIndex((list) => list.length > 1)
  const change = (list: number[]) => stops.map((s, truck) => (truck === busy ? list : s))
  expect(race.adopt(change(stops[busy].slice(1)))).toBe(false)
  expect(race.adopt(change([...stops[busy].slice(1), stops[busy][1]]))).toBe(false)
  expect(race.adopt(change([...stops[busy].slice(1), 9999]))).toBe(false)
})
