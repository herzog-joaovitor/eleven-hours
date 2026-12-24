import { RATES } from './rules'
import { kmAt } from './trip'
import type { Trip } from './types'

export interface Summary {
  cost: number
  truckHours: number
  km: number
  lateTrucks: number
  trucksUsed: number
  /** The average hour at which an order is delivered. */
  averageDelivery: number
}

export function summarise(trips: Trip[]): Summary {
  const used = trips.filter((trip) => trip.log.length)
  const total = (value: (trip: Trip) => number) => used.reduce((sum, trip) => sum + value(trip), 0)
  const deliveries = used.flatMap((trip) => trip.log.filter((e) => e.activity === 'unload'))
  return {
    cost: total((t) => t.cost),
    truckHours: total((t) => t.end - t.start),
    km: total((t) => t.km),
    lateTrucks: used.filter((t) => t.late).length,
    trucksUsed: used.length,
    averageDelivery: deliveries.reduce((sum, e) => sum + e.end, 0) / (deliveries.length || 1),
  }
}

/** What a side has really spent and done up to one moment of the week. */
export interface Progress {
  cost: number
  truckHours: number
  km: number
  delivered: number
}

/** Counts only what has already happened. Once every truck is home, it equals the summary. */
export function progressAt(trips: Trip[], time: number): Progress {
  let truckHours = 0
  let km = 0
  let delivered = 0
  for (const trip of trips) {
    if (!trip.log.length) continue
    truckHours += Math.max(0, Math.min(time, trip.end) - trip.start)
    km += kmAt(trip, time)
    delivered += trip.log.filter((e) => e.activity === 'unload' && e.end <= time).length
  }
  return { cost: RATES.truckHour * truckHours + RATES.km * km, truckHours, km, delivered }
}
