import { TRUCKS } from '../planner/rules'

/** One colour for each warehouse. Its trucks and their routes wear it too. */
export const WAREHOUSE_COLORS = ['#e8412c', '#2563d9', '#ffc51f', '#8a3fc4', '#ff5fae']
const INK = ['#ffffff', '#ffffff', '#17201c', '#ffffff', '#17201c']

export const truckColor = (truck: number) => WAREHOUSE_COLORS[TRUCKS[truck]]
export const truckInk = (truck: number) => INK[TRUCKS[truck]]
