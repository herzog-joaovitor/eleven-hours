import { readFileSync, writeFileSync } from 'node:fs'
import { plannedTrips, searchWeek } from '../src/planner/planner'
import { seeded } from '../src/planner/random'
import type { RoadData } from '../src/planner/roads'
import { standardStops, standardTrips } from '../src/planner/standard'
import { summarise } from '../src/planner/summary'
import { randomWeek } from '../src/planner/week'

// Writes what the page's planner answers for a few weeks. The Java planner is tested against it.
// Run it again after changing a rule: npm run parity
const ROUNDS = 400
const data: RoadData = JSON.parse(
  readFileSync(new URL('../public/data/roads.json', import.meta.url), 'utf8'),
)
const weeks = [1, 3, 42, 777, 123456, 999999].map((seed) => {
  const { world } = randomWeek(data, seed)
  const standard = standardStops(world)
  let planned = standard
  for (const step of searchWeek(world, standard, seeded(seed + 7), ROUNDS)) planned = step.stops
  return {
    seed,
    orders: world.orders,
    standard,
    standardCost: summarise(standardTrips(world, standard)).cost,
    planned,
    plannedCost: summarise(plannedTrips(world, planned)).cost,
  }
})
writeFileSync(
  new URL('../../server/src/test/resources/parity.json', import.meta.url),
  JSON.stringify({ rounds: ROUNDS, weeks }) + '\n',
)
