/**
 * Which map tiles each chunk of the static world reads (`src/sim/map/tiles.ts`), and which chunks a
 * view reaches (`chunksWithin`). A chunk's terrain lies on the tiles under its square (an apron
 * chunk's, the edge tiles it clamps to), which also hold every road, river and
 * building it draws (render/pieces), and reads one cell round it for its borders (render/sky/border), from its base; its base is those and, for an apron chunk, the tiles under its
 * square's mirror image across the map edge, where its mirrored trees stand, and those holding the
 * trees round its trees (render/tree-shape's `standReads`). Its build reads the
 * tiles under its needs box: the base's box and where its pieces draw (`Piece.reads`, or the
 * segments it draws and their neighbours) `REACH` m round, known once its base is in (`needs`).
 * A pure function of the map and the pieces.
 *
 * @module render/chunk-tiles
 */
import type { Vector3 } from "three"

import { finished } from "../sim/map/format/sections.ts"
import { MAP } from "../sim/map/index.ts"
import { tileKey } from "../sim/map/kinds.ts"
import { slotsOver, tileSlot } from "../sim/map/tiles.ts"
import { boundBox, CHUNKS, chunkRect, screenDistance } from "./chunks.ts"
import { boxOver, type Piece } from "./geometry.ts"
import { standReads } from "./tree-shape.ts"

/**
 * How far round a piece's segments (or its `reads` box) its draw reads the ground, m: a mitred
 * ribbon's edge (twice the 12 m widest road's half width at the sharpest mitre), the ballast bed's
 * foot, a lamp's pole, a name board's posts, a building's window sills (1 m out of its walls), a
 * crossing's housings and cabinet off its box, a portal's throat (at most 41 m into the hill).
 */
const REACH = 50

/** Every chunk's and every tile's part in the streaming plan (`chunkTiles`); tiles are indices into `MAP.tiles`. */
export interface ChunkTiles {
  /** Each tile's key, by index. */
  readonly keys: ReadonlyArray<string>
  /** Each tile's index, by key. */
  readonly index: ReadonlyMap<string, number>
  /** Per chunk, the tiles under its terrain, which hold its pieces; the ring of cells round it that the build reads too is in `base`. */
  readonly terrain: ReadonlyArray<ReadonlyArray<number>>
  /** Per chunk, the tiles its build reads whatever it draws (its terrain's among them): its needs are known once these are in. */
  readonly base: ReadonlyArray<ReadonlyArray<number>>
  /** Per tile, the chunks whose base holds it. */
  readonly bases: ReadonlyArray<ReadonlyArray<number>>
  /** Per chunk, the tile that holds its middle, or off the listed tiles (a notch, the apron) the first its terrain reads. */
  readonly owner: Uint16Array
  /**
   * Every chunk's box from its terrain tiles' lowest and highest nodes (`boundBox`): never smaller than its exact box. The
   * `World` that takes the plan (`takePlan`) narrows a chunk's to its exact box once its terrain is in (`exactBox`).
   */
  readonly boxes: Float32Array
  /**
   * Per level of `BLOCKS`, every block's box (the layout of `boxes`): round the boxes of its chunks. A block is a square of
   * the chunk grid, not a tile: a tile at a notch's edge owns up to thousands of chunks over the notch.
   */
  readonly blockBoxes: ReadonlyArray<Float32Array>
  /**
   * The tiles chunk `key`'s build reads drawing `entries` ((piece, k0, k1) triples: `Pieces.entries` in render/pieces), each `piece(n)`
   * the piece named by the triple at `n`: its base's, and those under the box `REACH` m round each piece's `reads` or the
   * vertices k0 − 1 … k1 + 2 it draws.
   */
  readonly needs: (
    key: number,
    entries: ReadonlyArray<number>,
    piece: (n: number) => Piece,
  ) => ReadonlyArray<number>
}

/**
 * The map box chunk `key` reads the ground and the trees in, besides its pieces: its square, and
 * where it lies past a map edge, the square mirrored across that edge too (the trees mirrored into
 * the apron stand in the tiles there), widened to the trees round its trees (`standReads`).
 */
const squareReads = (key: number): [number, number, number, number] => {
  const { minX, minY, maxX, maxY } = chunkRect(key),
    bounds = MAP.bounds
  return [
    ...standReads(
      maxX > bounds.maxX ? Math.min(minX, 2 * bounds.maxX - maxX) : minX,
      maxY > bounds.maxY ? Math.min(minY, 2 * bounds.maxY - maxY) : minY,
      minX < bounds.minX ? Math.max(maxX, 2 * bounds.minX - minX) : maxX,
      minY < bounds.minY ? Math.max(maxY, 2 * bounds.minY - minY) : maxY,
    ),
  ]
}

/** Where chunk `key` reads the ground: `squareReads` and where its `entries` draw (see `ChunkTiles.needs`). */
const needsBox = (
  key: number,
  entries: ReadonlyArray<number>,
  pieceAt: (n: number) => Piece,
): [number, number, number, number] => {
  const box = squareReads(key)
  for (let n = 0; n < entries.length; n += 3) {
    const piece = pieceAt(n),
      last = piece.pts.length / 2 - 1
    const [minX, minY, maxX, maxY] =
      piece.reads ??
      boxOver(piece.pts, Math.max(0, entries[n + 1]! - 1), Math.min(last, entries[n + 2]! + 2))
    box[0] = Math.min(box[0], minX - REACH)
    box[1] = Math.min(box[1], minY - REACH)
    box[2] = Math.max(box[2], maxX + REACH)
    box[3] = Math.max(box[3], maxY + REACH)
  }
  return box
}

/** Chunks along a block's side, level by level: 8.2 km, then 1 km. */
const BLOCKS = [64, 8] as const

/** Blocks of `side` chunks in a row of the chunk grid. */
const across = (side: number): number => Math.ceil(CHUNKS.x / side)

/** Grows the box of chunk `key`'s block on each level of `blockBoxes` to hold the chunk's own of `boxes`. */
const growBlocks = (
  blockBoxes: ReadonlyArray<Float32Array>,
  boxes: Float32Array,
  key: number,
): void => {
  const cx = key % CHUNKS.x,
    cy = Math.floor(key / CHUNKS.x)
  for (let level = 0; level < BLOCKS.length; level++) {
    const side = BLOCKS[level]!,
      out = blockBoxes[level]!,
      block = Math.floor(cy / side) * across(side) + Math.floor(cx / side)
    for (let k = 0; k < 6; k += 2) {
      out[block * 6 + k] = Math.min(out[block * 6 + k]!, boxes[key * 6 + k]!)
      out[block * 6 + k + 1] = Math.max(out[block * 6 + k + 1]!, boxes[key * 6 + k + 1]!)
    }
  }
}

/**
 * The chunks of `plan` whose boxes lie within `reach` screen metres of the point (r, u) for a camera with `axes`, by owner,
 * then key: the order their tiles are asked for in. It measures the blocks of the grid, then those inside the ones in reach,
 * then their chunks, so its cost does not grow with the map or with what a tile owns.
 */
export const chunksWithin = (
  plan: Pick<ChunkTiles, "blockBoxes" | "boxes" | "owner">,
  { right, up }: { readonly right: Vector3; readonly up: Vector3 },
  r: number,
  u: number,
  reach: number,
): ReadonlyArray<number> => {
  const found: Array<number> = []
  const search = (level: number, x0: number, y0: number, x1: number, y1: number): void => {
    const side = BLOCKS[level] ?? 1,
      boxes = plan.blockBoxes[level] ?? plan.boxes,
      inner = side / (BLOCKS[level + 1] ?? 1)
    const row = across(side),
      endX = Math.min(x1, row),
      endY = Math.min(y1, Math.ceil(CHUNKS.y / side))
    for (let y = y0; y < endY; y++)
      for (let x = x0; x < endX; x++) {
        // A block's box holds its chunks' boxes: none of them is nearer than it.
        if (!(screenDistance(boxes, y * row + x, right, up, r, u) <= reach)) continue
        if (side === 1) found.push(y * row + x)
        else search(level + 1, x * inner, y * inner, (x + 1) * inner, (y + 1) * inner)
      }
  }
  search(0, 0, 0, CHUNKS.x, CHUNKS.y)
  return found.sort((a, b) => plan.owner[a]! - plan.owner[b]! || a - b)
}

/** How many chunks `chunkTilesSteps` plans between two of its yields. */
const PLANNED_PER_STEP = 64

/**
 * The part every chunk and tile plays in streaming the static world; it reads no tile. It yields every `PLANNED_PER_STEP` chunks,
 * so that the browser host can plan it in slices while the start's tiles download (`providePlan`).
 */
export function* chunkTilesSteps(): Generator<void, ChunkTiles> {
  const keys = MAP.tiles.map(({ i, j }) => tileKey(i, j)),
    index = new Map(keys.map((key, t) => [key, t]))
  // Most chunks read the same few lists: one array per distinct list.
  const lists = new Map<string, ReadonlyArray<number>>()
  const tileOfSlot = new Map(MAP.tiles.map(({ i, j }, t) => [tileSlot(i, j), t])),
    over = (minX: number, minY: number, maxX: number, maxY: number): ReadonlyArray<number> => {
      const found = slotsOver(minX, minY, maxX, maxY)
      const name = found.join(" ")
      let list = lists.get(name)
      if (list === undefined) lists.set(name, (list = found.map((slot) => tileOfSlot.get(slot)!)))
      return list
    }
  const count = CHUNKS.x * CHUNKS.y,
    terrain: Array<ReadonlyArray<number>> = [],
    base: Array<ReadonlyArray<number>> = [],
    bases = keys.map((): Array<number> => []),
    owner = new Uint16Array(count),
    boxes = new Float32Array(count * 6),
    blockBoxes = BLOCKS.map((side) =>
      new Float32Array(across(side) * Math.ceil(CHUNKS.y / side) * 6).map((_, k) =>
        k % 2 === 0 ? Infinity : -Infinity,
      ),
    )
  for (let key = 0; key < count; key++) {
    const { minX, minY, maxX, maxY } = chunkRect(key)
    terrain.push(over(minX, minY, maxX, maxY))
    base.push(over(...squareReads(key)))
    for (const t of base[key]!) bases[t]!.push(key)
    const x = (minX + maxX) / 2,
      y = (minY + maxY) / 2
    owner[key] = over(x, y, x, y)[0] ?? terrain[key]![0]!
    boundBox(
      boxes,
      key,
      terrain[key]!.map((t) => MAP.tiles[t]!),
    )
    growBlocks(blockBoxes, boxes, key)
    if (key % PLANNED_PER_STEP === PLANNED_PER_STEP - 1) yield
  }
  return {
    keys,
    index,
    terrain,
    base,
    bases,
    owner,
    boxes,
    blockBoxes,
    needs: (key, entries, piece) => over(...needsBox(key, entries, piece)),
  }
}

/** The part every chunk and tile plays in streaming the static world, planned in one go; it reads no tile. */
export const chunkTiles = (): ChunkTiles => finished(chunkTilesSteps())

/** The plan the host made in slices, until `World` takes it. */
let provided: ChunkTiles | undefined

/** Hands over a plan (`chunkTilesSteps` run to its end) for the next `World` to use in place of planning its own. */
export const providePlan = (plan: ChunkTiles): void => {
  provided = plan
}

/** The plan the host handed over, for the one `World` that takes it (released here), else a plan of its own. */
export const takePlan = (): ChunkTiles => {
  const plan = provided ?? chunkTiles()
  provided = undefined
  return plan
}
