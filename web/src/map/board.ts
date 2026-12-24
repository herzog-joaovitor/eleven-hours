import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GROUND, toX, toZ } from './coordinates'
import type { Spot } from './coordinates'
import { hourUniform, paint, solid } from './materials'
import { piece } from './models'
import type { Path, RoadShape } from './path'

/** Each state is a list of outlines, each one [x, y, x, y, ...]. */
export type States = number[][][]

/** A box inside the canvas: left, bottom, width and height in CSS pixels. */
export type Box = [number, number, number, number]

const GREENS = ['#a4c972', '#abcf7a', '#9fc56d', '#aecf7f', '#a7cc76']
const BEVEL = 0.014

/** A flat ribbon along a line. */
export function ribbon(path: Path, width: number, lift: number): THREE.BufferGeometry {
  const count = path.length / 3
  const position: number[] = []
  const index: number[] = []
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - 1) * 3
    const b = Math.min(count - 1, i + 1) * 3
    const dx = path[b] - path[a]
    const dz = path[b + 1] - path[a + 1]
    const scale = width / 2 / (Math.hypot(dx, dz) || 1)
    const x = path[i * 3]
    const z = path[i * 3 + 1]
    const y = GROUND + lift
    position.push(x - dz * scale, y, z + dx * scale, x + dz * scale, y, z - dx * scale)
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  return g
}

/** The land, the roads, the light and the camera. */
export class Board {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400)
  readonly look = new THREE.Vector3()
  readonly outline: Spot[]
  private readonly renderer: THREE.WebGLRenderer
  private readonly sun = new THREE.DirectionalLight('#fff1d6', 2.7)
  private flight: {
    from: [THREE.Vector3, THREE.Vector3]
    to: [THREE.Vector3, THREE.Vector3]
    progress: number
    ms: number
  } | null = null

  constructor(canvas: HTMLCanvasElement, states: States, roads: RoadShape[]) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.setClearColor(0, 0)
    this.renderer = renderer

    const { scene, sun } = this
    scene.background = new THREE.Color('#e3eae6')
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(2048)
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.03
    scene.add(new THREE.HemisphereLight('#e6f4ff', '#a58d63', 1.05), sun, sun.target)

    const table = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ opacity: 0.2 }),
    )
    table.receiveShadow = true
    const land = new THREE.Mesh(
      mergeGeometries(
        states.flatMap((state, i) =>
          state.map((ring) => slab(ring, GREENS[(i * 7) % GREENS.length])),
        ),
      ),
      solid,
    )
    land.castShadow = land.receiveShadow = true
    const network = new THREE.Mesh(
      mergeGeometries(roads.map((road) => ribbon(road.flat(), 0.032, 0.012))),
      paint('#d6e3b4', 1, 0.3),
    )
    scene.add(table, land, network)

    this.outline = states.flat().flatMap((ring) => {
      const spots: Spot[] = []
      for (let i = 0; i < ring.length; i += 8) spots.push([toX(ring[i]), toZ(ring[i + 1])])
      return spots
    })
  }

  resize(width: number, height: number, aspect: number): void {
    this.renderer.setSize(width, height, false)
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }

  get distance(): number {
    return this.camera.position.distanceTo(this.look)
  }

  get moving(): boolean {
    return this.flight !== null
  }

  /** Moves to the closest view, at this tilt, that still shows every spot. */
  frame(spots: Spot[], tilt: number, ms: number, fill: [number, number]): void {
    const camera = this.camera.clone()
    const direction = new THREE.Vector3().setFromSphericalCoords(1, tilt, 0)
    const centre = new THREE.Vector3(0, GROUND, 0)
    const point = new THREE.Vector3()
    for (const [x, z] of spots) {
      centre.x += x / spots.length
      centre.z += z / spots.length
    }
    let distance = 60
    for (let i = 0; i < 40; i++) {
      camera.position.copy(centre).addScaledVector(direction, distance)
      camera.lookAt(centre)
      camera.updateMatrixWorld()
      const box = new THREE.Box2()
      for (const [x, z] of spots) {
        point.set(x, GROUND, z).project(camera)
        box.expandByPoint(new THREE.Vector2(point.x, point.y))
      }
      const half = Math.tan((camera.fov * Math.PI) / 360) * distance
      const middle = box.getCenter(new THREE.Vector2())
      const size = box.getSize(new THREE.Vector2())
      centre.x += middle.x * half * camera.aspect
      centre.z -= (middle.y * half * 0.8) / Math.cos(tilt)
      distance *= 0.4 + 0.3 * Math.max(size.x / fill[0], size.y / fill[1])
      distance = Math.max(20, distance)
    }
    const position = centre.clone().addScaledVector(direction, distance)
    if (ms) {
      const from: [THREE.Vector3, THREE.Vector3] = [this.camera.position.clone(), this.look.clone()]
      this.flight = { from, to: [position, centre], progress: 0, ms }
    } else {
      this.flight = null
      this.camera.position.copy(position)
      this.look.copy(centre)
      this.camera.lookAt(centre)
    }
  }

  /** Draws the board once in each box. `show` puts that side's trucks and routes on it. */
  render(hour: number, seconds: number, boxes: Box[], show: (side: number) => void): void {
    this.fly(seconds)
    this.moveSun(hour)
    hourUniform.value = hour
    const { renderer } = this
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    boxes.forEach((box, side) => {
      show(side)
      renderer.setViewport(...box)
      renderer.setScissor(...box)
      renderer.render(this.scene, this.camera)
    })
  }

  dispose(): void {
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose()
    })
    this.renderer.dispose()
  }

  private fly(seconds: number): void {
    const { flight } = this
    if (!flight) return
    flight.progress = Math.min(1, flight.progress + (seconds * 1000) / flight.ms)
    const p = flight.progress
    const eased = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2
    this.camera.position.lerpVectors(flight.from[0], flight.to[0], eased)
    this.look.lerpVectors(flight.from[1], flight.to[1], eased)
    this.camera.lookAt(this.look)
    if (p === 1) this.flight = null
  }

  /** By night the light comes from the other side, softer, so that shapes stay readable. */
  private moveSun(hour: number): void {
    const { sun, look } = this
    const angle = ((hour - 12) * Math.PI) / 12
    const byDay = Math.cos(angle) > 0
    const height = Math.abs(Math.cos(angle))
    const across = byDay ? -Math.sin(angle) : Math.sin(angle)
    sun.target.position.copy(look)
    sun.position.set(look.x + across * 40, 18 + height * 34, look.z + 16)
    sun.shadow.intensity = Math.min(1, height * 3) * (byDay ? 1 : 0.5)
    const reach = Math.min(30, Math.max(8, this.distance * 0.6))
    const shadow = sun.shadow.camera
    if (Math.abs(shadow.right - reach) < reach * 0.15) return
    shadow.left = shadow.bottom = -reach
    shadow.right = shadow.top = reach
    shadow.near = 1
    shadow.far = 140
    shadow.updateProjectionMatrix()
  }
}

function slab(ring: number[], color: string): THREE.BufferGeometry {
  const points: THREE.Vector2[] = []
  for (let i = 0; i < ring.length; i += 2)
    points.push(new THREE.Vector2(toX(ring[i]), -toZ(ring[i + 1])))
  const shape = new THREE.ExtrudeGeometry(new THREE.Shape(points), {
    depth: GROUND - BEVEL,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelOffset: -BEVEL - 0.012,
    bevelSegments: 1,
  })
  return piece(shape.rotateX(-Math.PI / 2), color)
}
