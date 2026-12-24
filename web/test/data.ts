import { readFileSync } from 'node:fs'
import type { RoadData } from '../src/planner/roads'

export const roadData: RoadData = JSON.parse(
  readFileSync(new URL('../public/data/roads.json', import.meta.url), 'utf8'),
)

export const placeOf = (name: string): number => {
  const place = roadData.places.findIndex(([n]) => n === name)
  if (place < 0) throw new Error(`No place called ${name}`)
  return place
}
