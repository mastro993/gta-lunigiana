// Which tile holds a point, as the cut (tile-map.ts) and the upgrader of an older build (map-upgrade.ts)
// both place the walls, trees, farms and lamps: the tile that holds it, or in an unlisted one (an L's
// notch) the listed tile round it nearest the point, the first in key order on a tie. A pure function
// of the map's bounds, its tiles and its cell, so no closure here keeps the dense layers alive.
import { TILE, tileRange, tilesRound } from "../sim/map/kinds.ts"

/** The tile index holding lattice step `n` (cells from the origin), clamped to the list, as src/sim/map/tiles.ts reads it. */
const indexOf = (n: number, lo: number, hi: number, nodes: number) =>
  Math.min(hi, Math.max(lo, Math.floor(n / nodes)))

/** Where the tiles of a map lie: its slots (the box of tile indices round the listed ones, row by row), which are listed, and the listed tiles round each unlisted one. */
export interface Placement {
  readonly range: ReturnType<typeof tileRange>
  /** How many slots the box holds. */
  readonly slots: number
  readonly slotOf: (i: number, j: number) => number
  readonly listed: Uint8Array
  readonly isListed: (i: number, j: number) => boolean
  /** Per unlisted slot, the listed tiles round it (`tilesRound`); none for a listed one. */
  readonly around: ReadonlyArray<ReadonlyArray<readonly [number, number]>>
  /** The slot of the tile holding the cell that holds (x, y), clamped to the box. */
  readonly cellSlot: (x: number, y: number) => number
  /** The slot a wall, tree, farm or lamp at (x, y) goes to. */
  readonly slotAt: (x: number, y: number) => number
}

/** The placement of the map with `bounds`, the listed `tiles` and a heightmap of `cell` m cells. */
export const placement = (
  bounds: Parameters<typeof tileRange>[0],
  tiles: ReadonlyArray<{ readonly i: number; readonly j: number }>,
  cell: number,
): Placement => {
  const n = TILE / cell,
    range = tileRange(bounds),
    across = range.i1 - range.i0 + 1,
    slots = across * (range.j1 - range.j0 + 1)
  const slotOf = (i: number, j: number) => (j - range.j0) * across + i - range.i0
  const listed = new Uint8Array(slots)
  for (const { i, j } of tiles) listed[slotOf(i, j)] = 1
  const isListed = (i: number, j: number) =>
    i >= range.i0 && i <= range.i1 && j >= range.j0 && j <= range.j1 && listed[slotOf(i, j)] === 1
  const around = Array.from({ length: slots }, (_, s) =>
    listed[s] === 1
      ? []
      : tilesRound(range.i0 + (s % across), range.j0 + Math.floor(s / across), isListed),
  )
  const cellSlot = (x: number, y: number) =>
    slotOf(indexOf(x / cell, range.i0, range.i1, n), indexOf(y / cell, range.j0, range.j1, n))
  const slotAt = (x: number, y: number) => {
    const s = cellSlot(x, y)
    let best = s,
      least = Infinity
    for (const [i, j] of around[s]!) {
      const dx = Math.max(TILE * i - x, 0, x - TILE * (i + 1)),
        dy = Math.max(TILE * j - y, 0, y - TILE * (j + 1))
      if (dx * dx + dy * dy < least) [best, least] = [slotOf(i, j), dx * dx + dy * dy]
    }
    return best
  }
  return { range, slots, slotOf, listed, isListed, around, cellSlot, slotAt }
}

/** The item indices of `items` by slot: item k in the slot `slotAt` gives for its point, each slot's in ascending order. */
export const bySlot = (
  items: ReadonlyArray<{ readonly x: number; readonly y: number }>,
  slotAt: (x: number, y: number) => number,
): ReadonlyMap<number, ReadonlyArray<number>> => {
  const out = new Map<number, Array<number>>()
  items.forEach(({ x, y }, k) => {
    const s = slotAt(x, y),
      list = out.get(s)
    if (list === undefined) out.set(s, [k])
    else list.push(k)
  })
  return out
}
