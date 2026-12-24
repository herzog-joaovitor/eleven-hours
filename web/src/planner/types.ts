import type { Roads } from './roads'

/** Index of a warehouse or a customer town in the road data. */
export type Place = number

export type Activity = 'drive' | 'unload' | 'rest' | 'sleep' | 'fuel' | 'wait'

/** How much of the legal limits a driver has used. */
export interface Fatigue {
  /** Hours at the wheel since the last rest. */
  driving: number
  /** Hours of work since the last sleep. */
  work: number
  /** Whether today's meal break has been taken. */
  eaten: boolean
  /** Km since the last fuel stop. */
  tank: number
}

/** One line of the driver's log. */
export interface Entry {
  activity: Activity
  start: number
  end: number
  kmStart: number
  kmEnd: number
  /** The place being driven to, waited at or served. */
  place: Place | null
  after: Fatigue
}

/** A point on the way: a junction, or a spot between two junctions where a trip was changed. */
export type Waypoint =
  | { kind: 'junction'; id: number; road: number | null; km: number }
  | { kind: 'between'; from: number; to: number; share: number; road: number; km: number }

export interface Trip {
  warehouse: Place
  stops: Place[]
  log: Entry[]
  way: Waypoint[]
  start: number
  end: number
  km: number
  cost: number
  late: boolean
}

/** What both sides of the race share: the roads, the orders and the opening hours. */
export interface World {
  roads: Roads
  orders: Place[]
  closes: Record<Place, number>
  /** Customers that cannot receive anything before a certain hour. */
  opensFrom: Record<Place, number>
}

export type ProblemKind = 'order' | 'road' | 'customer'

export type Problem =
  | { kind: 'order'; time: number; place: Place }
  | { kind: 'road'; time: number; road: number }
  | { kind: 'customer'; time: number; place: Place; opensFrom: number }

/** A truck that could have taken a new order, and what that would have cost. */
export interface Option {
  truck: number
  extraCost: number
  end: number
  late: boolean
}

export interface Answer {
  trips: Trip[]
  /** The trucks whose trip changed. */
  trucks: number[]
  extraCost: number
  /** How many ways to carry on were worked out. */
  plansChecked: number
  options: Option[]
}
