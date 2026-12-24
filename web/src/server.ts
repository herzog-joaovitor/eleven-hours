import { STOPS_PER_TRUCK, TRUCKS } from './planner/rules'
import type { Place } from './planner/types'

/** The Java server. The page works without it, so every call here may quietly come back empty. */
const URL_BASE: string | undefined = import.meta.env.VITE_API_URL

export interface ServerStats {
  weeks: number
  cheaper: number
  /** Shares of the standard cost. */
  typicalSaving: number
  smallestSaving: number
}

async function ask(path: string): Promise<unknown> {
  if (!URL_BASE) return null
  try {
    const response = await fetch(`${URL_BASE}/api/${path}`, { signal: AbortSignal.timeout(8000) })
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

/** The stops of each truck, from a longer search than the page has time for. */
export async function serverPlan(seed: number): Promise<Place[][] | null> {
  const week = (await ask(`weeks/${seed}`)) as { stops?: unknown } | null
  return week && isPlan(week.stops) ? week.stops : null
}

export const serverStats = async (): Promise<ServerStats | null> =>
  (await ask('stats')) as ServerStats | null

const isPlan = (stops: unknown): stops is Place[][] =>
  Array.isArray(stops) &&
  stops.length === TRUCKS.length &&
  stops.every(
    (list) => Array.isArray(list) && list.length <= STOPS_PER_TRUCK && list.every(Number.isInteger),
  )
