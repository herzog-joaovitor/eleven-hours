/**
 * Every number the planner has to respect. The legal ones follow the sources
 * listed in docs/rest-law.md. All times are in hours.
 */
export const RULES = {
  /** Longest time at the wheel without a rest. */
  maxDriving: 5.5,
  /** A rest that lets the driver take the wheel again. */
  shortRest: 0.5,
  /** The daily meal break. It also counts as the rest from driving. */
  mealBreak: 1,
  /** The meal break has to start before this much work. */
  maxWorkBeforeMeal: 6,
  /** Eight normal hours and two of overtime. Driving, unloading, fuelling and waiting all count. */
  maxWork: 10,
  /** The daily rest, in one piece. */
  dailyRest: 11,
} as const

/** Example prices, not market data. */
export const RATES = { truckHour: 60, km: 3.5 } as const

export const UNLOADING = 1
export const REFUELLING = 1 / 3
/** The driver fills up at the first rest after this many km. */
export const KM_PER_TANK = 600

export const GATE_OPENS = 8
/** Friday 22:00, counted from Monday 00:00. A truck that gets home later is late. */
export const HOME_BY = 118

export const STOPS_PER_TRUCK = 6
/** The warehouse each truck belongs to, as an index into the list of places. */
export const TRUCKS = [0, 0, 0, 1, 2, 2, 3, 3, 4] as const
export const WAREHOUSES = 5

/** What a late truck adds to a plan's score. It steers the planner and is never shown as money. */
export const lateness = (end: number, weight = 1) =>
  end > HOME_BY ? weight * (2000 + 500 * (end - HOME_BY)) : 0

/**
 * How much of that counts once a problem has come up. Bringing a truck home on time then costs far
 * more real money than while the week is still being planned.
 */
export const LATE_WEIGHT_IN_TROUBLE = 0.25
