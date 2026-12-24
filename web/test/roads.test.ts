import { expect, test } from 'vitest'
import { roadShapes, tripPath } from '../src/map/path'
import { Race } from '../src/planner/race'
import { Roads } from '../src/planner/roads'
import { placeOf, roadData } from './data'

const KM_PER_UNIT = 111
/** Mercator draws the south of Brazil up to a fifth larger. */
const STRETCH = 1.2
const JUNCTION_KM = 15

test('distances look like Brazil', () => {
  const roads = new Roads(roadData)
  const km = roads.km[placeOf('Cajamar')][placeOf('Rio de Janeiro')]
  expect(km).toBeGreaterThan(400)
  expect(km).toBeLessThan(520)
  expect(roads.km.flat().every(Number.isFinite)).toBe(true)
})

test('closing a road never makes a trip quicker, and nothing uses it any more', () => {
  const roads = new Roads(roadData)
  const [from, to] = [placeOf('Serra'), placeOf('Salvador')]
  const before = roads.hours[from][to]
  const route = () => roads.follow(roads.treeFrom(from), roads.junctionOf(to)).map((r) => r.road)
  const road = route()[10]
  const detour = roads.detour(road)
  roads.close(road)
  expect(route()).not.toContain(road)
  expect(roads.hours[from][to]).toBeGreaterThanOrEqual(before)
  expect(roads.hours[from][to]).toBeLessThanOrEqual(before + detour + 1e-9)
})

test('the line on the map follows the truck, also after a change on the way', () => {
  const race = new Race(roadData, 4)
  race.disturb('order', 14.3)
  race.disturb('road', 40.2)
  const shapes = roadShapes(roadData)
  for (const trip of [...race.standard, ...race.planned]) {
    if (!trip.log.length) continue
    const path = tripPath(trip, roadData, shapes)
    expect(path.at(-1)).toBeCloseTo(trip.km, 0)
    for (let i = 3; i < path.length; i += 3) {
      expect(path[i + 2]).toBeGreaterThanOrEqual(path[i - 1] - 1e-6)
      // The line never jumps: a step on the map is no longer than the km driven, plus a junction's width.
      const step = Math.hypot(path[i] - path[i - 3], path[i + 1] - path[i - 2]) * KM_PER_UNIT
      expect(step).toBeLessThan((path[i + 2] - path[i - 1]) * STRETCH + JUNCTION_KM)
    }
  }
})
