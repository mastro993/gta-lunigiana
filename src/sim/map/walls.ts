/**
 * The walls' and trees' broad phases over the tiles in memory (`./tiles.ts`): each tile's walls and
 * trees gridded on the whole map's lattice for their kind on first use, a query answering in the
 * whole map's order whichever tiles hold its items (`./lattice.ts`).
 *
 * @module map/walls
 */
import { MAP } from "./global.ts"
import { pushTrunk, TRUNK } from "./kinds.ts"
import { CELL, cellBox, type CellGrid, cellGrid, queryCells } from "./lattice.ts"
import { derived, eachTile, type Tile } from "./tiles.ts"
import { WALL, wallsSaying } from "./wall-list.ts"

/** The kinds of wall `wallsNear` answers. */
export type WallKind = "walk" | "land" | "drive" | "traffic"

/** What a wall says (`WALL`) to stand in each kind's answers. */
const SAYING: Readonly<Record<WallKind, number>> = {
  walk: WALL.walk,
  land: WALL.walk | WALL.shore,
  drive: WALL.drive,
  traffic: WALL.drive | WALL.shore,
}

/** A broad phase over the walls of one kind in a tile: the grid's item k is the tile's wall `at[k]`. */
interface Walls {
  readonly walls: Tile["data"]["walls"]
  readonly at: Int32Array
  readonly grid: CellGrid
}

/** The tile's broad phase of wall `kind` on the kind's lattice, its walls answering in the whole map's order. */
const wallGrid = (tile: Tile, kind: WallKind): Walls => {
  const { walls } = tile.data,
    { flat, flags, ids } = walls,
    at = wallsSaying(flags, SAYING[kind])
  const grid = cellGrid(
    at.length,
    (k) => {
      const i = at[k]!,
        ax = flat[4 * i]!,
        ay = flat[4 * i + 1]!,
        bx = flat[4 * i + 2]!,
        by = flat[4 * i + 3]!
      return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)]
    },
    Int32Array.from(at, (i) => ids[i]!),
    MAP.walls.lattice[kind],
    CELL,
  )
  return { walls, at, grid }
}

/** Each tile's broad phase of each wall kind, built on first use. */
const wallsOf: Readonly<Record<WallKind, (tile: Tile) => Walls>> = {
  walk: derived((tile) => wallGrid(tile, "walk")),
  land: derived((tile) => wallGrid(tile, "land")),
  drive: derived((tile) => wallGrid(tile, "drive")),
  traffic: derived((tile) => wallGrid(tile, "traffic")),
}

/** The tile's tree broad phase (trees as points) on the trees' lattice, built on first use. */
const treesOf = derived((tile: Tile): CellGrid => {
  const { trees: t, ids } = tile.data
  return cellGrid(
    t.length / 3,
    (i) => [t[3 * i]!, t[3 * i + 1]!, t[3 * i]!, t[3 * i + 1]!],
    ids,
    MAP.walls.lattice.trees,
    CELL,
  )
})

/** Scratch for a query's tiles and their broad phases (reused: a query never nests). */
const treeTiles: Array<Tile> = [],
  treeGrids: Array<CellGrid> = []

/**
 * Tree broad phase (trees as points): calls `visit` with the position, size (`treeSize`) and id (its look's
 * seed, src/tools/trees.ts) of every tree in a cell the box overlaps, in the whole map's order (by
 * id) cell by cell; run the exact test. `visit` must not query again.
 */
export const treesIn = (
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  visit: (x: number, y: number, size: number, id: number) => void,
): void => {
  treeTiles.length = 0
  treeGrids.length = 0
  const [x0, y0, x1, y1] = cellBox(MAP.walls.lattice.trees, CELL, minX, minY, maxX, maxY)
  eachTile(x0, y0, x1, y1, (tile) => {
    treeTiles.push(tile)
    treeGrids.push(treesOf(tile))
  })
  queryCells(treeGrids, MAP.walls.lattice.trees, CELL, minX, minY, maxX, maxY, (g, k) => {
    const { trees, ids } = treeTiles[g]!.data
    visit(trees[3 * k]!, trees[3 * k + 1]!, trees[3 * k + 2]!, ids[k]!)
  })
}

/** A wall edge in metres. */
export interface Segment {
  readonly ax: number
  readonly ay: number
  readonly bx: number
  readonly by: number
}

/**
 * A wall edge in metres, and its level (m a.s.l.) when it has one: a bridge's parapet stands at its
 * deck's top, and stops only a body whose ground stands within `ONE_LEVEL` of it (`meets` in
 * src/sim/body.ts); a wall with none stops anyone.
 */
export interface Wall extends Segment {
  readonly level: number | undefined
  /** What it says (`WALL`): a trunk's edge says nothing. */
  readonly flags: number
}

/** A reused answer and its reused walls. */
interface Answer {
  readonly found: Array<Wall>
  readonly pool: Array<{
    ax: number
    ay: number
    bx: number
    by: number
    level: number | undefined
    flags: number
  }>
}
const answer = (): Answer => ({ found: [], pool: [] })
/** One reused answer per wall kind. */
const answers: Readonly<Record<WallKind, Answer>> = {
  walk: answer(),
  land: answer(),
  drive: answer(),
  traffic: answer(),
}
/** Scratch for `pushTrunk`: the four edges of one trunk square, 16 numbers. */
const trunk: Array<number> = []
/** Scratch for a wall query's tiles' walls and broad phases. */
const wallTiles: Array<Walls> = [],
  wallGrids: Array<CellGrid> = []

/**
 * Wall segments that may touch the box (a broad-phase superset: run the exact test, e.g.
 * `moveCircles`). "walk" stops anyone on foot (buildings, slopes > 35°, cliffs, walls, bounds,
 * trunks); "land" adds the water's edge, which people and animals appear clear of (none where a road
 * crosses); "drive" stops vehicles (`walk`'s plus slopes > 25° off-road, guard rails, parapets and
 * road-exit caps); "traffic" adds the water's edge to it, for what AI drivers keep to and where
 * vehicles spawn. Water stops neither feet nor wheels. Every tree trunk is a square of `pushTrunk`
 * edges. The walls come first, then the trunks, each in the order the whole map's broad phase gave
 * them (`./lattice.ts`: a wall lives in its midpoint's tile and sticks out of it by up to
 * `MAP.walls.reach`, so the tiles that far round the box are read). Each wall carries its level, a
 * trunk none: the query answers every level, and `wallsAlong` (src/sim/body.ts) keeps those a body
 * meets. The array and the walls in it are reused by the next call of the same kind: copy the
 * coordinates to keep them.
 */
export const wallsNear = (
  kind: WallKind,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): ReadonlyArray<Wall> => {
  const { found, pool } = answers[kind]
  found.length = 0
  const add = (ax: number, ay: number, bx: number, by: number, level: number, flags: number) => {
    const s =
      pool[found.length] ??
      (pool[found.length] = { ax: 0, ay: 0, bx: 0, by: 0, level: undefined, flags: 0 })
    s.ax = ax
    s.ay = ay
    s.bx = bx
    s.by = by
    s.level = Number.isNaN(level) ? undefined : level
    s.flags = flags
    found.push(s)
  }
  const r = MAP.walls.reach
  wallTiles.length = 0
  wallGrids.length = 0
  const [x0, y0, x1, y1] = cellBox(MAP.walls.lattice[kind], CELL, minX, minY, maxX, maxY)
  eachTile(x0 - r, y0 - r, x1 + r, y1 + r, (tile) => {
    const walls = wallsOf[kind](tile)
    wallTiles.push(walls)
    wallGrids.push(walls.grid)
  })
  queryCells(wallGrids, MAP.walls.lattice[kind], CELL, minX, minY, maxX, maxY, (g, k) => {
    const {
        walls: { flat, levels, flags },
        at,
      } = wallTiles[g]!,
      i = at[k]!
    add(flat[4 * i]!, flat[4 * i + 1]!, flat[4 * i + 2]!, flat[4 * i + 3]!, levels[i]!, flags[i]!)
  })
  treesIn(minX - TRUNK / 2, minY - TRUNK / 2, maxX + TRUNK / 2, maxY + TRUNK / 2, (x, y) => {
    trunk.length = 0
    pushTrunk(trunk, x, y)
    for (let k = 0; k < trunk.length; k += 4)
      add(trunk[k]!, trunk[k + 1]!, trunk[k + 2]!, trunk[k + 3]!, NaN, 0)
  })
  return found
}
