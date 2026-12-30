/**
 * Which way the sea lies from a building by it, read from the whole map's coarse land cover: it
 * answers anywhere at any time, so a building looks the same whichever tiles are in memory.
 *
 * @module render/buildings/seaside
 */
import { coarseCoverAt } from "../../sim/map/coarse.ts"
import { MAP } from "../../sim/map/index.ts"

const { cell, x0, y0 } = MAP.coarse
/** The seaside reaches this far from the sea, m: the first blocks behind the promenade. */
const REACH = 500
const STEPS = Math.ceil(REACH / cell)

type Way = readonly [ux: number, uy: number]

/** The way from (x, y) to the mean of the sea within REACH of it. */
const look = (x: number, y: number): Way | undefined => {
  let ux = 0,
    uy = 0
  for (let j = -STEPS; j <= STEPS; j++)
    for (let i = -STEPS; i <= STEPS; i++) {
      const dx = i * cell,
        dy = j * cell
      if (Math.hypot(dx, dy) > REACH || coarseCoverAt(x + dx, y + dy) !== "sea") continue
      ux += dx
      uy += dy
    }
  const len = Math.hypot(ux, uy)
  return len === 0 ? undefined : [ux / len, uy / len]
}

/** What `look` found, by the square of the coarse lattice it looked from: all of one square's points read the same cover. */
const known = new Map<string, Way | undefined>()

/** The unit direction from map point (x, y) to the sea; undefined where none lies within REACH. */
export const towardSea = (x: number, y: number): Way | undefined => {
  const key = `${Math.floor((x - x0) / cell)}_${Math.floor((y - y0) / cell)}`
  if (!known.has(key)) known.set(key, look(x, y))
  return known.get(key)
}
