/**
 * The centre of a building, MAP-free so the build's cut can place a farm in the tile that holds its
 * centre before the map is loaded.
 *
 * @module map/building-centre
 */
import type { Building } from "./index.ts"

/** The centre of `building`: the mean of its outer ring's vertices. */
export const buildingCentre = ({
  outer,
}: Pick<Building, "outer">): { readonly x: number; readonly y: number } => {
  let x = 0,
    y = 0
  const n = outer.length / 2
  for (let k = 0; k < outer.length; k += 2) [x, y] = [x + outer[k]!, y + outer[k + 1]!]
  return { x: x / n, y: y / n }
}
