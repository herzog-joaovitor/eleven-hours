/**
 * The data files use Mercator units, 100 to a degree. The board is centred on
 * Brazil, with x to the east, z to the south and the ground at GROUND.
 */
export const CENTRE_X = 33.5
export const CENTRE_Z = 27
export const GROUND = 0.36

export const toX = (x: number) => x / 100 - CENTRE_X
export const toZ = (y: number) => y / 100 - CENTRE_Z

export type Spot = [x: number, z: number]
