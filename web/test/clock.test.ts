import { describe, expect, test } from 'vitest'
import { drive, sleep, unload } from '../src/planner/clock'
import type { Clock } from '../src/planner/clock'
import type { World } from '../src/planner/types'

const rested = (time = 6): Clock => ({
  time,
  km: 0,
  driving: 0,
  work: 0,
  eaten: false,
  tank: 0,
  log: [],
})
const activities = (clock: Clock) => clock.log!.map((entry) => entry.activity)
const world = (closes = 18, opensFrom?: number) =>
  ({ closes: { 1: closes }, opensFrom: opensFrom ? { 1: opensFrom } : {} }) as unknown as World

describe('driving', () => {
  test('a short drive needs no rest', () => {
    const clock = rested()
    drive(clock, 5.5, 400, 1)
    expect(activities(clock)).toEqual(['drive'])
  })

  test('after 5 h 30 min the driver takes the meal break', () => {
    const clock = rested()
    drive(clock, 7, 500, 1)
    expect(clock.log!.map((e) => [e.activity, e.start, e.end])).toEqual([
      ['drive', 6, 11.5],
      ['rest', 11.5, 12.5],
      ['drive', 12.5, 14],
    ])
    expect(clock.km).toBeCloseTo(500)
  })

  test('after 10 hours of work the driver sleeps for 11 hours', () => {
    const clock = rested()
    drive(clock, 11, 500, 1)
    const night = clock.log!.find((e) => e.activity === 'sleep')!
    expect(night.end - night.start).toBe(11)
    expect(clock.work).toBeCloseTo(1)
  })

  test('fuel is bought at a rest once the truck has gone 600 km', () => {
    const clock = rested()
    drive(clock, 11, 900, 1)
    expect(activities(clock)).toContain('fuel')
    expect(clock.tank).toBeLessThan(600)
  })
})

describe('unloading', () => {
  test('counts as work but not as a rest from driving', () => {
    const clock = rested(8)
    drive(clock, 3, 200, 1)
    unload(clock, 1, world())
    expect(clock.work).toBeCloseTo(4)
    expect(clock.driving).toBeCloseTo(3)
  })

  test('a short wait at the gate counts as work', () => {
    const clock = rested(5)
    drive(clock, 2.5, 200, 1)
    unload(clock, 1, world())
    expect(activities(clock)).toEqual(['drive', 'wait', 'unload'])
    expect(clock.work).toBeCloseTo(4)
  })

  test('a driver who comes too late sleeps until the gate opens', () => {
    const clock = rested(14)
    drive(clock, 4, 300, 1)
    unload(clock, 1, world())
    expect(clock.log!.map((e) => e.activity)).toEqual(['drive', 'sleep', 'unload'])
    expect(clock.time).toBeCloseTo(33)
  })

  test('nothing is unloaded before a customer can receive it', () => {
    const clock = rested(8)
    drive(clock, 1, 50, 1)
    unload(clock, 1, world(18, 38))
    expect(clock.log!.at(-1)).toMatchObject({ activity: 'unload', start: 38 })
  })
})

test('sleep clears the day', () => {
  const clock = rested()
  drive(clock, 7, 500, 1)
  sleep(clock)
  expect(clock).toMatchObject({ driving: 0, work: 0, eaten: false })
})
