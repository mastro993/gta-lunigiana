/**
 * The street lamps round the view, handed to every lit material (`lamp-light.ts`): each lamp near the
 * view lights its own street, however many a town holds, with no three light (a light's count is in
 * every lit program's key, and each one costs every fragment of the frame, by day too), its light ending at the
 * houses round it (`lamp-walls.ts`). The window is
 * a square of cells round the view's focus, and each cell lists the lamps whose light can reach it,
 * the nearest its centre first. It is filled again only when the focus has moved `REFILL` m or a tile
 * under it came or went, past the frame's edge, so no light is seen to come on.
 *
 * @module render/sky/lamp-field
 */
import { Vector2 } from "three"

import { residentTile, type Tile, tilesOver } from "../../sim/map/tiles.ts"
import { hungLamp } from "../buildings/front-lamps.ts"
import { CELL, CELLS, LAMP_UNIFORMS, MOST_LAMPS, PER_CELL, STREET } from "./lamp-light.ts"
import type { StreetLamp } from "./lamp-places.ts"
import { TABLE, WALL_UNIFORMS, wallsRound } from "./lamp-walls.ts"
import { lampsIn } from "./lamps.ts"
import { floatsOf } from "./textures.ts"

/** The focus moves this far, m, before the window is filled again round it. */
const REFILL = 32
/** Where `lamp`'s light stands: map x and y, and render y. */
export const lightOf = (lamp: StreetLamp): readonly [number, number, number] => [
  lamp.x + lamp.nx * STREET.out,
  lamp.y + lamp.ny * STREET.out,
  lamp.h - STREET.down,
]

/** The lamps, of `lamps`, whose light can reach the cell from (x, y) to `CELL` m past it, nearest its centre first, as their places in the list. */
export const lampsReaching = (
  lamps: ReadonlyArray<StreetLamp>,
  x: number,
  y: number,
): Array<number> => {
  const found: Array<{ readonly k: number; readonly d: number }> = []
  for (const [k, lamp] of lamps.entries()) {
    const [lx, ly] = lightOf(lamp),
      dx = Math.max(x - lx, 0, lx - x - CELL),
      dy = Math.max(y - ly, 0, ly - y - CELL)
    if (dx * dx + dy * dy < STREET.range ** 2)
      found.push({ k, d: Math.hypot(lx - x - CELL / 2, ly - y - CELL / 2) })
  }
  return found.sort((a, b) => a.d - b.d || a.k - b.k).map(({ k }) => k)
}

/** The window of lamps round the view: one a page, as the uniforms are. */
export class LampField {
  /** The lamps in the window, in the list's order, each where it is drawn hanging (`hungLamp`). */
  lamps: ReadonlyArray<StreetLamp> = []
  private readonly at = new Vector2(Number.NaN, Number.NaN)
  private tiles: ReadonlyArray<Tile | undefined> = []
  /** The window's lamps' walls, kept while the lamp stays in it: only those the view nears are worked out anew. */
  private walls: ReadonlyMap<StreetLamp, Float32Array> = new Map()

  /** Follows the view's focus, map (x, y): fills the window again once it has moved `REFILL` m or the tiles in memory under it changed. */
  follow(x: number, y: number): void {
    const near = Math.abs(x - this.at.x) < REFILL && Math.abs(y - this.at.y) < REFILL
    if (!near) this.at.set(x, y)
    const half = (CELL * CELLS) / 2,
      x0 = CELL * Math.floor((this.at.x - half) / CELL),
      y0 = CELL * Math.floor((this.at.y - half) / CELL),
      x1 = x0 + 2 * half,
      y1 = y0 + 2 * half,
      r = STREET.range
    const tiles = Array.from(tilesOver(x0 - r, y0 - r, x1 + r, y1 + r), residentTile)
    if (near && tiles.length === this.tiles.length && tiles.every((t, k) => t === this.tiles[k]))
      return
    this.tiles = tiles
    this.fill(x0, y0, x1, y1)
  }

  private fill(x0: number, y0: number, x1: number, y1: number): void {
    const { uLampCells, uLampList, uLampCorner } = LAMP_UNIFORMS,
      { uLampWalls } = WALL_UNIFORMS,
      cells = floatsOf(uLampCells.value),
      list = floatsOf(uLampList.value),
      lamps: Array<StreetLamp> = [],
      r = STREET.range
    lampsIn(x0 - r, y0 - r, x1 + r, y1 + r, (_id, lamp) => {
      if (lamps.length < MOST_LAMPS) lamps.push(hungLamp(lamp))
    })
    this.lamps = lamps
    const walls = new Map<StreetLamp, Float32Array>(),
      tables = floatsOf(uLampWalls.value)
    for (const [k, lamp] of lamps.entries()) {
      const [x, y, h] = lightOf(lamp)
      list.set([x, h, -y], 4 * k)
      const table = tables.subarray(TABLE * k, TABLE * (k + 1)),
        kept = this.walls.get(lamp)
      if (kept !== undefined) table.set(kept)
      // One read with tiles out of memory is worked out again at the next fill.
      if (kept !== undefined || wallsRound(x, y, h, r, table))
        walls.set(lamp, kept ?? table.slice())
    }
    this.walls = walls
    cells.fill(-1)
    // Each cell's lamps come from the few whose light reaches its row of cells.
    for (let j = 0; j < CELLS; j++) {
      const y = y0 + j * CELL,
        row = lamps.flatMap((lamp, k) => (Math.abs(lamp.y - y) < r + 2 * CELL ? [k] : [])),
        held = row.map((k) => lamps[k]!)
      if (row.length === 0) continue
      for (let i = 0; i < CELLS; i++)
        for (const [n, k] of lampsReaching(held, x0 + i * CELL, y)
          .slice(0, PER_CELL)
          .entries())
          cells[PER_CELL * (j * CELLS + i) + n] = row[k]!
    }
    uLampCorner.value.set(x0, y0)
    uLampCells.value.needsUpdate = uLampList.value.needsUpdate = uLampWalls.value.needsUpdate = true
  }
}
