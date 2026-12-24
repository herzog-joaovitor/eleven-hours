import type { Place } from './types'

/** [junction, junction, km, hours, then the bends as steps from the first junction] */
export type RoadRow = [number, number, number, number, ...number[]]

export interface RoadData {
  /** [name, junction]. Warehouses come first. */
  places: [string, number][]
  /** x and y of every junction, one after the other. */
  nodes: number[]
  edges: RoadRow[]
}

/** The quickest way from one junction to all the others. */
export interface Tree {
  source: number
  hours: Float64Array
  km: Float64Array
  /** The road that leads into each junction. */
  via: Int32Array
}

export class Roads {
  readonly data: RoadData
  /** hours[a][b] and km[a][b] between places. */
  hours: number[][] = []
  km: number[][] = []
  readonly closed = new Set<number>()

  private readonly junctions: number[]
  private readonly first: Int32Array
  private readonly touching: Int32Array
  private trees: Tree[] = []

  constructor(data: RoadData) {
    this.data = data
    this.junctions = data.places.map(([, junction]) => junction)
    const count = data.nodes.length / 2
    this.first = new Int32Array(count + 1)
    for (const [a, b] of data.edges) {
      this.first[a + 1]++
      this.first[b + 1]++
    }
    for (let i = 0; i < count; i++) this.first[i + 1] += this.first[i]
    this.touching = new Int32Array(data.edges.length * 2)
    const next = this.first.slice()
    data.edges.forEach(([a, b], road) => {
      this.touching[next[a]++] = road
      this.touching[next[b]++] = road
    })
    this.measure()
  }

  junctionOf(place: Place): number {
    return this.junctions[place]
  }

  treeFrom(place: Place): Tree {
    return this.trees[place]
  }

  close(road: number): void {
    this.closed.add(road)
    this.measure()
  }

  /** Extra hours needed between the two ends of a road if it were closed. */
  detour(road: number): number {
    const [a, b, , hours] = this.data.edges[road]
    return this.spread(a, road).hours[b] - hours
  }

  /** Dijkstra's algorithm with a binary heap. */
  spread(source: number, without = -1): Tree {
    const { first, touching, closed } = this
    const { edges } = this.data
    const count = first.length - 1
    const hours = new Float64Array(count).fill(Infinity)
    const km = new Float64Array(count)
    const via = new Int32Array(count).fill(-1)
    const heap = new Heap()
    hours[source] = 0
    heap.push(0, source)
    for (let top = heap.pop(); top; top = heap.pop()) {
      const [distance, at] = top
      if (distance > hours[at]) continue
      for (let i = first[at]; i < first[at + 1]; i++) {
        const road = touching[i]
        if (road === without || closed.has(road)) continue
        const edge = edges[road]
        const to = edge[0] === at ? edge[1] : edge[0]
        const reached = distance + edge[3]
        if (reached >= hours[to] - 1e-12) continue
        hours[to] = reached
        km[to] = km[at] + edge[2]
        via[to] = road
        heap.push(reached, to)
      }
    }
    return { source, hours, km, via }
  }

  /** The roads from the root of a tree to a junction, each with the junction it leads to. */
  follow(tree: Tree, target: number): { road: number; to: number }[] {
    const out: { road: number; to: number }[] = []
    for (let at = target; at !== tree.source;) {
      const road = tree.via[at]
      if (road < 0) throw new Error(`No open road reaches junction ${target}`)
      out.push({ road, to: at })
      const [a, b] = this.data.edges[road]
      at = a === at ? b : a
    }
    return out.reverse()
  }

  private measure(): void {
    this.trees = this.junctions.map((junction) => this.spread(junction))
    this.hours = this.trees.map((tree) => this.junctions.map((j) => tree.hours[j]))
    this.km = this.trees.map((tree) => this.junctions.map((j) => tree.km[j]))
  }
}

class Heap {
  private readonly items: [number, number][] = []

  push(key: number, value: number): void {
    const { items } = this
    let i = items.length
    items.push([key, value])
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (items[parent][0] <= key) break
      items[i] = items[parent]
      i = parent
    }
    items[i] = [key, value]
  }

  pop(): [number, number] | undefined {
    const { items } = this
    const top = items[0]
    const last = items.pop()
    if (!last || !items.length) return top
    let i = 0
    for (;;) {
      let child = 2 * i + 1
      if (child >= items.length) break
      if (child + 1 < items.length && items[child + 1][0] < items[child][0]) child++
      if (items[child][0] >= last[0]) break
      items[i] = items[child]
      i = child
    }
    items[i] = last
    return top
  }
}
