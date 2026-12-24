import * as THREE from 'three'
import type { RoadData } from '../planner/roads'
import { WAREHOUSES } from '../planner/rules'
import { kmAt } from '../planner/trip'
import type { Answer, Place, Problem, Trip } from '../planner/types'
import { Board, ribbon } from './board'
import type { Box, States } from './board'
import { WAREHOUSE_COLORS, truckColor } from './colors'
import { GROUND, toX, toZ } from './coordinates'
import type { Spot } from './coordinates'
import { Labels } from './labels'
import { paint } from './materials'
import { barrierModel, parcelModel, townModel, truckModel, warehouseModel } from './models'
import { clamp, pointAt, pointOnRoad, roadShapes, slice, tripPath } from './path'
import type { Path, RoadShape } from './path'

/** What changed on one side when a problem came up. */
export interface Change {
  before: Trip[]
  answer: Answer
}

interface Side {
  element: HTMLElement
  labels: Labels
  routes: THREE.Group
  change: THREE.Group
  parcels: THREE.Group
  trucks: THREE.Mesh[]
  trips: Trip[]
  paths: Path[]
}

const INK = '#17201c'
const DASH_KM = 50
const GAP_KM = 40
const paths = new WeakMap<Trip, Path>()

/** Everything three.js: one board, drawn twice, with the trucks and routes of each side. */
export class Stage {
  private readonly board: Board
  private readonly shapes: RoadShape[]
  private readonly sides: Side[]
  private readonly warehouses: THREE.Mesh[]
  private readonly towns = new Map<Place, THREE.Mesh>()
  private readonly barriers = new THREE.Group()
  private readonly parcel = parcelModel()
  private readonly barrier = barrierModel()
  private readonly observer: ResizeObserver
  private boxes: Box[] = []
  private layout = ''
  private zoomed = false
  private needsDrawing = true

  constructor(
    private readonly container: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    maps: HTMLElement[],
    private readonly data: RoadData,
    states: States,
    private readonly still: boolean,
  ) {
    this.shapes = roadShapes(data)
    this.board = new Board(canvas, states, this.shapes)
    const { scene } = this.board
    const group = () => {
      const g = new THREE.Group()
      scene.add(g)
      return g
    }
    this.warehouses = WAREHOUSE_COLORS.map((color, place) =>
      this.putOnMap(warehouseModel(color), place),
    )
    for (let place = WAREHOUSES; place < data.places.length; place++)
      this.towns.set(place, this.putOnMap(townModel(place), place))
    scene.add(this.barriers)
    this.sides = maps.map((element) => ({
      element,
      labels: new Labels(element),
      routes: group(),
      change: group(),
      parcels: group(),
      trucks: [],
      trips: [],
      paths: [],
    }))
    for (const side of this.sides)
      this.warehouses.forEach((_, place) => {
        const [x, z] = this.spotOf(place)
        side.labels.add('warehouse', this.nameOf(place), [x, GROUND, z], { rank: 2, below: true })
      })
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(container)
    for (const map of maps) this.observer.observe(map)
    this.resize()
  }

  dispose(): void {
    this.observer.disconnect()
    for (const side of this.sides) side.labels.clear()
    this.board.dispose()
  }

  /** Clears the board for a new week. */
  reset(orders: Place[]): void {
    this.barriers.clear()
    for (const [place, town] of this.towns) town.visible = orders.includes(place)
    for (const side of this.sides) {
      empty(side.change)
      side.parcels.clear()
      side.labels.clear('town')
      side.labels.clear('problem')
      for (const order of orders) this.addParcel(side, order)
    }
    this.showCountry(0)
  }

  setTrips(index: number, trips: Trip[]): void {
    const side = this.sides[index]
    side.trips = trips
    side.paths = trips.map((trip) => this.pathOf(trip))
    if (!side.trucks.length)
      side.trucks = trips.map((_, truck) => {
        const model = truckModel(truckColor(truck))
        this.board.scene.add(model)
        return model
      })
    this.drawRoutes(side, null)
    this.needsDrawing = true
  }

  /** Zooms both maps to a problem and draws each side's old and new routes. */
  showProblem(problem: Problem, changes: Change[]): void {
    const spot = this.spotOfProblem(problem)
    if (problem.kind === 'order') {
      this.towns.get(problem.place)!.visible = true
      for (const side of this.sides) this.addParcel(side, problem.place)
    }
    if (problem.kind === 'road') this.addBarrier(problem.road, spot)

    const view: Spot[] = [spot]
    changes.forEach(({ before, answer }, i) => {
      const side = this.sides[i]
      this.setTrips(i, answer.trips)
      this.drawRoutes(side, answer.trucks)
      empty(side.change)
      side.labels.clear('problem')
      for (const truck of answer.trucks)
        view.push(...this.drawChange(side, truck, before[truck], problem.time))
      side.labels.add('problem', this.labelOf(problem), [spot[0], GROUND + 0.5, spot[1]], {
        rank: 0,
        style: problem.kind === 'order' ? 'card' : 'alert',
      })
    })

    const xs = view.map(([x]) => x)
    const zs = view.map(([, z]) => z)
    const corners: Spot[] = [Math.min(...xs), Math.max(...xs)].flatMap((x) =>
      [Math.min(...zs), Math.max(...zs)].map((z): Spot => [x, z]),
    )
    this.zoomed = true
    this.board.frame(corners, 0.42, this.still ? 0 : 1300, [0.74, 0.72])
    this.needsDrawing = true
  }

  hideProblem(): void {
    for (const side of this.sides) {
      empty(side.change)
      side.labels.clear('problem')
      this.drawRoutes(side, null)
    }
    this.showCountry(this.still ? 0 : 1100)
  }

  /** Name of the town closest to a road. */
  townNear(road: number): string {
    const [x, z] = pointOnRoad(this.shapes[road], 0.5)
    const distance = (place: Place) => {
      const [px, pz] = this.spotOf(place)
      return Math.hypot(px - x, pz - z)
    }
    const places = this.data.places.map((_, place) => place)
    return this.nameOf(places.reduce((a, b) => (distance(b) < distance(a) ? b : a)))
  }

  redraw(): void {
    this.needsDrawing = true
  }

  render(time: number, light: number, seconds: number): void {
    if (this.board.moving) this.needsDrawing = true
    if (!this.needsDrawing || !this.boxes.length) return
    this.needsDrawing = false
    const distance = this.board.distance
    const wide = this.boxes[0][2] > 420
    const truckSize = clamp(distance / (wide ? 24 : 17), 0.8, 3.4)
    const size = clamp(distance / 48, 0.5, 1.6)

    for (const side of this.sides) {
      side.trips.forEach((trip, truck) => this.placeTruck(side, truck, kmAt(trip, time), truckSize))
      const delivered = new Set(
        side.trips.flatMap((trip) =>
          trip.log.filter((e) => e.activity === 'unload' && e.end <= time).map((e) => e.place),
        ),
      )
      for (const parcel of side.parcels.children) {
        parcel.visible = !delivered.has(parcel.userData.place)
        parcel.scale.setScalar(size)
      }
    }
    for (const warehouse of this.warehouses) warehouse.scale.setScalar(size * 1.05)
    for (const town of this.towns.values()) town.scale.setScalar(size * 0.95)
    for (const barrier of this.barriers.children) barrier.scale.setScalar(size * 1.6)

    this.board.render(light, seconds, this.boxes, (shown) => this.showSide(shown))
    const hidden = new Set(this.zoomed ? [] : ['town'])
    for (const side of this.sides) side.labels.place(this.board.camera, hidden)
  }

  private showCountry(ms: number): void {
    this.zoomed = false
    this.board.frame(this.board.outline, 0.24, ms, [0.9, 0.95])
    this.needsDrawing = true
  }

  private showSide(shown: number): void {
    this.sides.forEach((side, i) => {
      const visible = i === shown
      side.routes.visible = side.change.visible = side.parcels.visible = visible
      side.trucks.forEach((model, truck) => {
        model.visible = visible && side.paths[truck].length > 0
      })
    })
  }

  private placeTruck(side: Side, truck: number, km: number, size: number): void {
    const path = side.paths[truck]
    if (!path.length) return
    const model = side.trucks[truck]
    const [x, z] = pointAt(path, km)
    const ahead = pointAt(path, km + 14)
    const behind = pointAt(path, km - 14)
    model.position.set(x, GROUND + 0.08, z)
    model.rotation.y = Math.atan2(behind[1] - ahead[1], ahead[0] - behind[0])
    model.scale.setScalar(size)
  }

  /** Draws the routes. With a list of trucks, the others fade. */
  private drawRoutes(side: Side, trucks: number[] | null): void {
    empty(side.routes)
    const width = side.element.clientWidth > 420 ? 0.22 : 0.3
    side.paths.forEach((path, truck) => {
      if (!path.length) return
      const strong = !trucks || trucks.includes(truck)
      const lift = truck * 0.0015
      if (strong)
        side.routes.add(line(path, width + 0.1, 0.02 + lift, '#ffffff', trucks ? 0.5 : 0.95))
      const opacity = !trucks ? 1 : strong ? 0.55 : 0.22
      side.routes.add(
        line(path, strong ? width : width / 2, 0.034 + lift, truckColor(truck), opacity),
      )
    })
  }

  /** The old way as dashes and the new way as a bold line. Returns the spots that differ. */
  private drawChange(side: Side, truck: number, before: Trip, time: number): Spot[] {
    const after = side.trips[truck]
    const oldPath = this.pathOf(before)
    const newPath = side.paths[truck]
    const here = kmAt(after, time)
    for (let km = kmAt(before, time); km < before.km; km += DASH_KM + GAP_KM) {
      const dash = slice(oldPath, km, Math.min(before.km, km + DASH_KM))
      side.change.add(line(dash, 0.16, 0.06, INK, 0.75))
    }
    const rest = slice(newPath, here, after.km)
    side.change.add(line(rest, 0.42, 0.064, INK), line(rest, 0.3, 0.07, truckColor(truck)))

    const [x, z] = pointAt(newPath, here)
    side.labels.add('problem', `Truck ${truck + 1}`, [x, GROUND + 1, z], { rank: 1, style: 'card' })

    const ahead = (trip: Trip) => {
      const km = kmAt(trip, time)
      return trip.way.filter((point) => point.road !== null && point.km > km)
    }
    const oldRoads = new Set(ahead(before).map((point) => point.road))
    const newRoads = new Set(ahead(after).map((point) => point.road))
    return [
      [x, z],
      ...ahead(before)
        .filter((point) => !newRoads.has(point.road))
        .map((point) => pointAt(oldPath, point.km)),
      ...ahead(after)
        .filter((point) => !oldRoads.has(point.road))
        .map((point) => pointAt(newPath, point.km)),
    ]
  }

  private addParcel(side: Side, place: Place): void {
    const [x, z] = this.spotOf(place)
    const parcel = this.parcel.clone()
    parcel.position.set(x, GROUND + 0.5, z)
    parcel.userData.place = place
    side.parcels.add(parcel)
    side.labels.add('town', this.nameOf(place), [x, GROUND, z], { rank: 6, below: true })
  }

  private addBarrier(road: number, [x, z]: Spot): void {
    const [ax, az] = pointOnRoad(this.shapes[road], 0.45)
    const barrier = this.barrier.clone()
    barrier.position.set(x, GROUND + 0.03, z)
    barrier.rotation.y = Math.atan2(az - z, x - ax)
    this.barriers.add(barrier)
  }

  private spotOfProblem(problem: Problem): Spot {
    return problem.kind === 'road'
      ? pointOnRoad(this.shapes[problem.road], 0.5)
      : this.spotOf(problem.place)
  }

  private labelOf(problem: Problem): string {
    if (problem.kind === 'road') return 'Road closed'
    const name = this.nameOf(problem.place)
    return problem.kind === 'order' ? `New: ${name}` : `${name}: closed`
  }

  private nameOf(place: Place): string {
    return this.data.places[place][0]
  }

  private spotOf(place: Place): Spot {
    const junction = this.data.places[place][1]
    return [toX(this.data.nodes[junction * 2]), toZ(this.data.nodes[junction * 2 + 1])]
  }

  private putOnMap(model: THREE.Mesh, place: Place): THREE.Mesh {
    const [x, z] = this.spotOf(place)
    model.position.set(x, GROUND, z)
    this.board.scene.add(model)
    return model
  }

  private pathOf(trip: Trip): Path {
    let path = paths.get(trip)
    if (!path) paths.set(trip, (path = tripPath(trip, this.data, this.shapes)))
    return path
  }

  /** Keeps the canvas behind both maps, wherever the page puts them. */
  private resize(): void {
    const outer = this.container.getBoundingClientRect()
    const boxes = this.sides.map(({ element }): Box => {
      const r = element.getBoundingClientRect()
      return [r.left - outer.left, outer.bottom - r.bottom, r.width, r.height]
    })
    const layout = [outer.width, outer.height, ...boxes.flat()].map(Math.round).join()
    if (layout === this.layout || !boxes[0][3]) return
    this.layout = layout
    this.boxes = boxes
    this.canvas.style.width = `${outer.width}px`
    this.canvas.style.height = `${outer.height}px`
    this.board.resize(outer.width, outer.height, boxes[0][2] / boxes[0][3])
    if (!this.zoomed) this.showCountry(0)
    this.needsDrawing = true
  }
}

function line(path: Path, width: number, lift: number, color: string, opacity = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(ribbon(path, width, lift), paint(color, opacity))
  mesh.renderOrder = Math.round(lift * 1000)
  return mesh
}

function empty(group: THREE.Group): void {
  for (const child of group.children)
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose()
      child.material.dispose()
    }
  group.clear()
}
