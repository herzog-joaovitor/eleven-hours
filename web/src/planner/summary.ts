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
