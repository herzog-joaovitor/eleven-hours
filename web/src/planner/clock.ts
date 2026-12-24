import { GATE_OPENS, KM_PER_TANK, REFUELLING, RULES, UNLOADING } from './rules'
import type { Activity, Entry, Fatigue, Place, World } from './types'

const EPSILON = 1e-6

/**
 * One driver's day, played forward under the rest law. The planner copies
 * these by the thousand, so it is plain data with functions around it.
 */
export interface Clock extends Fatigue {
  time: number
  km: number
  /** Only kept for the plan that is chosen. */
  log: Entry[] | null
}

export const copyClock = (c: Clock): Clock => ({
  time: c.time,
  km: c.km,
  driving: c.driving,
  work: c.work,
  eaten: c.eaten,
  tank: c.tank,
  log: null,
})

function pass(c: Clock, activity: Activity, hours: number, place: Place | null = null, km = 0) {
  const start = c.time
  const kmStart = c.km
  c.time += hours
  c.km += km
  c.tank += km
  if (activity === 'sleep') {
    c.driving = c.work = 0
    c.eaten = false
  } else if (activity === 'rest') {
    c.driving = 0
  } else {
    c.work += hours
    if (activity === 'drive') c.driving += hours
    if (activity === 'fuel') c.tank = 0
  }
  c.log?.push({
    activity,
    start,
    end: c.time,
    kmStart,
    kmEnd: c.km,
    place,
    after: { driving: c.driving, work: c.work, eaten: c.eaten, tank: c.tank },
  })
}

/** Fuel is bought right after a rest, when the truck is parked anyway. */
function refuel(c: Clock): void {
  if (c.tank > KM_PER_TANK && c.work + REFUELLING <= RULES.maxWork) pass(c, 'fuel', REFUELLING)
}

export function sleep(c: Clock, hours: number = RULES.dailyRest): void {
  pass(c, 'sleep', hours)
  refuel(c)
}

/** The first rest of the day is the meal break, later ones are short. */
function rest(c: Clock): void {
  const hours = c.eaten ? RULES.shortRest : RULES.mealBreak
  c.eaten = true
  pass(c, 'rest', hours)
  refuel(c)
}

export function drive(c: Clock, hours: number, km: number, to: Place): void {
  const speed = hours > 0 ? km / hours : 0
  let left = hours
  while (left > 1e-9) {
    const untilSleep = RULES.maxWork - c.work
    const untilRest = Math.min(
      RULES.maxDriving - c.driving,
      c.eaten ? Infinity : RULES.maxWorkBeforeMeal - c.work,
    )
    if (untilSleep < EPSILON) sleep(c)
    else if (untilRest < EPSILON) rest(c)
    else {
      const now = Math.min(left, untilSleep, untilRest)
      pass(c, 'drive', now, to, now * speed)
      left -= now
    }
  }
}

/** Waits for the gate if needed, then unloads. */
export function unload(c: Clock, place: Place, world: World): void {
  const closes = world.closes[place]
  const from = world.opensFrom[place] ?? 0
  for (;;) {
    const midnight = Math.floor((c.time + EPSILON) / 24) * 24
    const hour = c.time - midnight
    const inTime = hour + UNLOADING <= closes + EPSILON
    let opens = inTime ? midnight + GATE_OPENS : midnight + 24 + GATE_OPENS
    opens = Math.max(opens, from)
    const wait = opens - c.time

    if (wait >= RULES.dailyRest) {
      sleep(c, wait)
    } else if (wait > EPSILON) {
      const meal = !c.eaten && wait >= RULES.mealBreak ? RULES.mealBreak : 0
      if (c.work + wait - meal + UNLOADING > RULES.maxWork + EPSILON) sleep(c)
      else if (meal) rest(c)
      else if (!c.eaten && c.work + wait > RULES.maxWorkBeforeMeal) rest(c)
      else pass(c, 'wait', wait, place)
    } else if (c.work + UNLOADING > RULES.maxWork + EPSILON) {
      sleep(c)
    } else if (!c.eaten && c.work + UNLOADING > RULES.maxWorkBeforeMeal + EPSILON) {
      rest(c)
    } else {
      pass(c, 'unload', UNLOADING, place)
      return
    }
  }
}
