import type { RoadData } from '../planner/roads'
import type { Trip, Waypoint } from '../planner/types'
import { toX, toZ } from './coordinates'
import type { Spot } from './coordinates'

/** Points of a line on the board as [x, z, km, x, z, km, ...]. */
export type Path = number[]

/** The bends of every road as [x, z, share of its length], in board coordinates. */
export type RoadShape = [x: number, z: number, share: number][]

export function roadShapes({ nodes, edges }: RoadData): RoadShape[] {
  return edges.map(([a, b, , , ...steps]) => {
    let x = nodes[a * 2]
    let y = nodes[a * 2 + 1]
    const points: Spot[] = [[toX(x), toZ(y)]]
    for (let i = 0; i < steps.length; i += 2) {
      x += steps[i]
      y += steps[i + 1]
      points.push([toX(x), toZ(y)])
    }
    points.push([toX(nodes[b * 2]), toZ(nodes[b * 2 + 1])])
    const along = [0]
    for (let i = 1; i < points.length; i++)
      along.push(
        along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]),
      )
    const length = along[along.length - 1] || 1
    return points.map(([px, pz], i) => [px, pz, along[i] / length])
  })
}

/** The line a trip draws on the map, bend by bend. */
export function tripPath(trip: Trip, data: RoadData, shapes: RoadShape[]): Path {
  const out: Path = []
  const [first] = trip.way
  if (first?.kind !== 'junction') return out
  out.push(toX(data.nodes[first.id * 2]), toZ(data.nodes[first.id * 2 + 1]), 0)

  for (let i = 1; i < trip.way.length; i++) {
    const from = trip.way[i - 1]
    const to = trip.way[i]
    if (to.road === null) continue
    const [start] = data.edges[to.road]
    const shape = shapes[to.road]
    const shareOf = (point: Waypoint, other: Waypoint) => {
      if (point.kind === 'between') return point.from === start ? point.share : 1 - point.share
      // A truck that turns round comes back to the junction it left.
      if (point.id === start) return 0
      return other.kind === 'junction' && other.id === point.id ? 0 : 1
    }
    const a = shareOf(from, to)
    const b = shareOf(to, from)
    const add = (x: number, z: number, share: number) => {
      const done = b === a ? 1 : (share - a) / (b - a)
      out.push(x, z, from.km + (to.km - from.km) * done)
    }
    const bends = shape.filter(([, , s]) => s > Math.min(a, b) + 1e-6 && s < Math.max(a, b) - 1e-6)
    if (b < a) bends.reverse()
    for (const bend of bends) add(...bend)
    add(...pointOnRoad(shape, b), b)
  }
  return out
}

export function pointOnRoad(shape: RoadShape, share: number): Spot {
  let i = 1
  while (i < shape.length - 1 && shape[i][2] < share) i++
  const [ax, az, as] = shape[i - 1]
  const [bx, bz, bs] = shape[i]
  const f = clamp((share - as) / (bs - as || 1), 0, 1)
  return [ax + (bx - ax) * f, az + (bz - az) * f]
}

/** Where a truck is after a number of km. */
export function pointAt(path: Path, km: number): Spot {
  let low = 0
  let high = path.length / 3 - 1
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (path[middle * 3 + 2] <= km) low = middle
    else high = middle
  }
  const a = low * 3
  const b = high * 3
  const f = clamp((km - path[a + 2]) / (path[b + 2] - path[a + 2] || 1), 0, 1)
  return [path[a] + (path[b] - path[a]) * f, path[a + 1] + (path[b + 1] - path[a + 1]) * f]
}

/** The part of a line between two distances. */
export function slice(path: Path, from: number, to: number): Path {
  const inside: Path = []
  for (let i = 0; i < path.length; i += 3)
    if (path[i + 2] > from && path[i + 2] < to) inside.push(path[i], path[i + 1], path[i + 2])
  return [...pointAt(path, from), from, ...inside, ...pointAt(path, to), to]
}

export const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))
