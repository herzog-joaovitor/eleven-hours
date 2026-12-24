import * as THREE from 'three'
import type { Camera } from 'three'
import { clamp } from './path'

export type LabelStyle = 'plain' | 'card' | 'alert'

interface Label {
  element: HTMLElement
  position: THREE.Vector3
  /** Lower ranks win when two labels want the same space. */
  rank: number
  below: boolean
  group: string
}

/** Names on one map. Labels that would overlap a more important one are hidden. */
export class Labels {
  private labels: Label[] = []
  private readonly projected = new THREE.Vector3()

  constructor(private readonly container: HTMLElement) {}

  add(
    group: string,
    text: string,
    position: [number, number, number],
    { rank, style = 'plain', below = false }: { rank: number; style?: LabelStyle; below?: boolean },
  ): void {
    const element = document.createElement('b')
    element.textContent = text
    element.className = style
    this.container.append(element)
    this.labels.push({ element, position: new THREE.Vector3(...position), rank, below, group })
    this.labels.sort((a, b) => a.rank - b.rank)
  }

  clear(group?: string): void {
    this.labels = this.labels.filter((label) => {
      if (group && label.group !== group) return true
      label.element.remove()
      return false
    })
  }

  place(camera: Camera, hidden: ReadonlySet<string>): void {
    const width = this.container.clientWidth
    const height = this.container.clientHeight
    const taken: DOMRect[] = []
    for (const { element, position, below, group } of this.labels) {
      const point = this.projected.copy(position).project(camera)
      const x = ((point.x + 1) / 2) * width
      const y = ((1 - point.y) / 2) * height
      const w = element.offsetWidth
      const h = element.offsetHeight
      const left = clamp(x - w / 2, 2, Math.max(2, width - w - 2))
      const top = below ? y + 9 : y - h - 8
      const box = new DOMRect(left, top, w, h)
      const visible =
        !hidden.has(group) &&
        x >= left &&
        x <= left + w &&
        top > 0 &&
        box.bottom < height &&
        !taken.some((other) => overlaps(other, box))
      if (visible) {
        taken.push(box)
        element.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`
      }
      element.style.visibility = visible ? 'visible' : 'hidden'
    }
  }
}

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right + 3 && a.right > b.left - 3 && a.top < b.bottom && a.bottom > b.top
