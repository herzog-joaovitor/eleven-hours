import { GATE_OPENS, RULES } from './rules'
import type { Trip, World } from './types'

const SLACK = 1e-5

/**
 * Checks finished trips against the law and the orders. It shares no code with
 * the planner on purpose: a mistake in one should be caught by the other.
 */
export function audit(world: World, trips: Trip[]): string[] {
  const faults = trips.flatMap((trip, i) =>
    auditTrip(world, trip).map((f) => `Truck ${i + 1}: ${f}`),
  )
  const delivered = trips.flatMap((trip) => trip.stops).sort((a, b) => a - b)
  const ordered = world.orders.slice().sort((a, b) => a - b)
  if (delivered.join() !== ordered.join()) faults.push('the deliveries do not match the orders')
  return faults
}

function auditTrip(world: World, trip: Trip): string[] {
  if (!trip.log.length) return []
  const faults: string[] = []
  const at = (hour: number) => `at hour ${hour.toFixed(2)}`
  let time = trip.log[0].start
  let km = 0
  let driving = 0
  let work = 0
  let eaten = false
  let shiftStart = time

  for (const entry of trip.log) {
    const hours = entry.end - entry.start
    if (Math.abs(entry.start - time) > SLACK) faults.push(`a gap in the log ${at(time)}`)
    if (Math.abs(entry.kmStart - km) > 0.01) faults.push(`a jump in the distance ${at(time)}`)

    if (entry.activity === 'sleep') {
      if (hours < RULES.dailyRest - SLACK) faults.push(`a daily rest that is too short ${at(time)}`)
      if (entry.start + RULES.dailyRest - shiftStart > 24 + SLACK)
        faults.push(`no full rest within 24 hours ${at(time)}`)
      driving = work = 0
      eaten = false
      shiftStart = entry.end
    } else if (entry.activity === 'rest') {
      if (hours < (eaten ? RULES.shortRest : RULES.mealBreak) - SLACK)
        faults.push(`a break that is too short ${at(time)}`)
      driving = 0
      eaten = true
    } else {
      work += hours
      if (entry.activity === 'drive') driving += hours
      if (driving > RULES.maxDriving + SLACK) faults.push(`too long at the wheel ${at(time)}`)
      if (work > RULES.maxWork + SLACK) faults.push(`too much work in one day ${at(time)}`)
      if (!eaten && work > RULES.maxWorkBeforeMeal + SLACK) faults.push(`no meal break ${at(time)}`)
    }

    if (entry.activity === 'unload') {
      const midnight = Math.floor((entry.start + SLACK) / 24) * 24
      const tooEarly =
        entry.start < Math.max(midnight + GATE_OPENS, world.opensFrom[entry.place!] ?? 0) - SLACK
      if (tooEarly || entry.end > midnight + world.closes[entry.place!] + SLACK)
        faults.push(`unloading at a closed gate ${at(time)}`)
    }
    time = entry.end
    km = entry.kmEnd
  }

  const served = trip.log.filter((e) => e.activity === 'unload').map((e) => e.place)
  if (served.join() !== trip.stops.join()) faults.push('the log does not follow the list of stops')
  if (Math.abs(trip.way[trip.way.length - 1].km - trip.km) > 0.5)
    faults.push('the roads do not add up to the distance driven')
  return faults
}
