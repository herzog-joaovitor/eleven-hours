import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { solid } from './materials'

interface Placing {
  at?: [number, number, number]
  turn?: [number, number, number]
  /** How much the piece shines at night. */
  glow?: number
}

/** One painted piece of a model. */
export function piece(
  shape: THREE.BufferGeometry,
  color: string,
  { at = [0, 0, 0], turn = [0, 0, 0], glow = 0 }: Placing = {},
): THREE.BufferGeometry {
  const g = shape.index ? shape.toNonIndexed() : shape
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(1, 1, 1),
    ),
  )
  const count = g.attributes.position.count
  const colors = new Float32Array(count * 3)
  const c = new THREE.Color(color)
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(count).fill(glow), 1))
  g.deleteAttribute('uv')
  return g
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const soft = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, r)
const tube = (r: number, h: number, sides = 16) => new THREE.CylinderGeometry(r, r, h, sides)

export function assemble(pieces: THREE.BufferGeometry[]): THREE.Mesh {
  const mesh = new THREE.Mesh(mergeGeometries(pieces), solid)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export function truckModel(color: string): THREE.Mesh {
  const pieces = [
    piece(soft(0.64, 0.3, 0.27), '#ffffff', { at: [-0.12, 0.27, 0], glow: 0.28 }),
    piece(box(0.6, 0.07, 0.275), color, { at: [-0.12, 0.3, 0], glow: 0.6 }),
    piece(box(0.86, 0.05, 0.2), '#2a2f33', { at: [0, 0.1, 0] }),
    piece(soft(0.2, 0.27, 0.26, 0.045), color, { at: [0.34, 0.24, 0], glow: 0.5 }),
    piece(box(0.02, 0.11, 0.21), '#20343f', { at: [0.438, 0.285, 0] }),
    piece(box(0.09, 0.09, 0.264), '#20343f', { at: [0.37, 0.285, 0] }),
    piece(soft(0.12, 0.07, 0.22), color, { at: [0.3, 0.39, 0] }),
    piece(box(0.03, 0.05, 0.25), '#d5dadc', { at: [0.44, 0.13, 0] }),
  ]
  for (const z of [-0.085, 0.085]) {
    pieces.push(
      piece(box(0.02, 0.035, 0.05), '#fff3c4', { at: [0.452, 0.17, z], glow: 2.5 }),
      piece(box(0.02, 0.03, 0.05), '#ff3524', { at: [-0.445, 0.15, z], glow: 1.6 }),
    )
  }
  for (const x of [-0.36, -0.27, -0.18, 0.2, 0.36])
    for (const z of [-0.115, 0.115])
      pieces.push(
        piece(tube(0.055, 0.05, 14), '#16191b', { at: [x, 0.055, z], turn: [Math.PI / 2, 0, 0] }),
      )
  return assemble(pieces)
}

export function warehouseModel(color: string): THREE.Mesh {
  const gable = new THREE.Shape([
    new THREE.Vector2(-0.42, 0),
    new THREE.Vector2(0, 0.24),
    new THREE.Vector2(0.42, 0),
  ])
  const roof = new THREE.ExtrudeGeometry(gable, { depth: 1.16, bevelEnabled: false })
    .rotateY(Math.PI / 2)
    .translate(-0.58, 0.47, -0.76)
  const pieces = [
    piece(box(1.5, 0.05, 1.2), '#8d9499', { at: [0, 0.025, -0.66] }),
    piece(box(1.1, 0.42, 0.74), '#f4f1ea', { at: [0, 0.26, -0.76] }),
    piece(roof, color, { glow: 0.25 }),
  ]
  for (const x of [-0.34, 0, 0.34])
    pieces.push(
      piece(box(0.24, 0.26, 0.03), '#39454c', { at: [x, 0.18, -0.38] }),
      piece(box(0.24, 0.04, 0.05), color, { at: [x, 0.33, -0.37] }),
      piece(box(0.2, 0.05, 0.02), '#ffdf94', { at: [x, 0.4, -0.38], glow: 1.6 }),
    )
  return assemble(pieces)
}

/** Three houses. The seed makes each town a little different. */
export function townModel(seed: number): THREE.Mesh {
  const vary = (n: number) => (((Math.sin(seed * 12.9 + n * 78.2) * 43758.5) % 1) + 1) % 1
  const walls = ['#f6efe2', '#f3d9a4', '#e9b9a0', '#cfe0e4']
  const pieces = [piece(tube(0.42, 0.03, 28), '#c9c4b4', { at: [0, 0.015, -0.46] })]
  const houses: [number, number][] = [
    [-0.18, -0.56],
    [0.1, -0.62],
    [0.2, -0.34],
  ]
  houses.forEach(([x, z], i) => {
    const h = 0.2 + vary(i) * 0.32
    const w = 0.17 + vary(i + 5) * 0.06
    pieces.push(
      piece(box(w, h, w), walls[Math.floor(vary(i + 9) * 4)], { at: [x, h / 2 + 0.03, z] }),
      piece(box(w + 0.03, 0.035, w + 0.03), '#b5533c', { at: [x, h + 0.045, z] }),
    )
    for (let y = 0.13; y < h; y += 0.1)
      pieces.push(piece(box(w * 0.7, 0.045, w + 0.006), '#ffd98a', { at: [x, y, z], glow: 1.9 }))
  })
  return assemble(pieces)
}

export function parcelModel(): THREE.Mesh {
  return assemble([
    piece(soft(0.5, 0.4, 0.5), '#c98b4b', { glow: 0.5 }),
    piece(box(0.12, 0.41, 0.51), '#ffd23c', { glow: 0.9 }),
    piece(box(0.51, 0.41, 0.12), '#ffd23c', { glow: 0.9 }),
  ])
}

export function barrierModel(): THREE.Mesh {
  const pieces = [-0.26, 0.26].map((z) =>
    piece(box(0.05, 0.62, 0.05), '#e8ecee', { at: [0, 0.31, z] }),
  )
  for (let i = 0; i < 6; i++)
    pieces.push(
      piece(box(0.06, 0.13, 0.098), i % 2 ? '#ffffff' : '#d92f23', {
        at: [0, 0.6, -0.245 + i * 0.098],
        glow: 1,
      }),
    )
  return assemble(pieces)
}
