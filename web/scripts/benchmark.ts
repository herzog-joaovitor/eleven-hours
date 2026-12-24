import { readFileSync } from 'node:fs'
import { audit } from '../src/planner/audit'
import { Race } from '../src/planner/race'
import type { RoadData } from '../src/planner/roads'
import { summarise } from '../src/planner/summary'
import { SCHEDULE } from '../src/planner/week'

// Runs many random weeks and prints how the two sides compare.
// npm run benchmark -- [first week] [how many]
const [first = 100, count = 60] = process.argv.slice(2).map(Number)
const data: RoadData = JSON.parse(
  readFileSync(new URL('../public/data/roads.json', import.meta.url), 'utf8'),
)
const weeks = Array.from({ length: count }, (_, i) => {
  const race = new Race(data, first + i)
  const started = performance.now()
  for (const step of race.plan()) void step
  const planning = performance.now() - started
  const faults = [...audit(race.week.world, race.standard), ...audit(race.week.world, race.planned)]
  for (const { kind, time } of SCHEDULE) {
    race.disturb(kind, time)
    faults.push(...audit(race.week.world, race.standard), ...audit(race.week.world, race.planned))
  }
  const [standard, planned] = [summarise(race.standard), summarise(race.planned)]
  return { standard, planned, planning, faults, saving: 1 - planned.cost / standard.cost }
})
const mean = (value: (w: (typeof weeks)[number]) => number) =>
  weeks.reduce((sum, w) => sum + value(w), 0) / weeks.length
const savings = weeks.map((w) => w.saving).sort((a, b) => a - b)
const percent = (v: number) => `${(v * 100).toFixed(1)}%`

console.log(
  JSON.stringify(
    {
      weeks: `${first} to ${first + count - 1}`,
      medianSaving: percent(savings[Math.floor(savings.length / 2)]),
      smallestSaving: percent(savings[0]),
      largestSaving: percent(savings[savings.length - 1]),
      plannedIsCheaperIn: savings.filter((s) => s > 0).length,
      lateTrucks: [mean((w) => w.standard.lateTrucks), mean((w) => w.planned.lateTrucks)],
      trucksUsed: [mean((w) => w.standard.trucksUsed), mean((w) => w.planned.trucksUsed)],
      hoursLaterPerDelivery: mean((w) => w.planned.averageDelivery - w.standard.averageDelivery),
      planningMs: Math.round(mean((w) => w.planning)),
      faults: weeks.flatMap((w) => w.faults).slice(0, 5),
    },
    null,
    2,
  ),
)
