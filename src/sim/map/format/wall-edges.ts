/**
 * A tile's walls as steps along the edges its file already holds (docs/map/file-tile.md, "The walls
 * along the edges"): most walls are an edge of a building or a barrier, whole, and the build lists
 * them in the vectors' order, so each is stored as how far along the tile's edges it lies from the
 * wall before, 0 for nearly all. A wall on no edge (a cliff's, the water's, a piece of an edge a road
 * opens) is free: its coordinates are stored.
 *
 * @module map/format/wall-edges
 */
import type { Barrier, Building } from "../index.ts"

/** The vectors whose edges the walls lie on: `TileVectors`' buildings and barriers. */
interface Edged {
  readonly buildings: { readonly items: ReadonlyArray<Pick<Building, "outer" | "holes">> }
  readonly barriers: { readonly items: ReadonlyArray<Pick<Barrier, "pts">> }
}

/** A free wall's step: the edge of the wall before again, which a wall is never stored as. */
const FREE = -1

/**
 * The edges of `vectors`, flat (ax, ay, bx, by): each building's, its outer ring's then its holes',
 * from each vertex to the next and from the last to the first, then each barrier's. An edge's number
 * is its place here, so a change to the order changes what every tile decodes to (`MAP_VERSION`).
 */
const edgesOf = ({ buildings, barriers }: Edged): Float64Array => {
  const rings = buildings.items.flatMap(({ outer, holes = [] }) => [outer, ...holes]),
    lines = barriers.items.map(({ pts }) => pts).filter((pts) => pts.length > 0),
    values = (n: number, xy: ArrayLike<number>) => n + 2 * xy.length
  const edges = new Float64Array(rings.reduce(values, 0) + lines.reduce(values, -4 * lines.length))
  let at = 0
  const add = (xy: ArrayLike<number>, from: number, to: number) => {
    edges[at++] = xy[from]!
    edges[at++] = xy[from + 1]!
    edges[at++] = xy[to]!
    edges[at++] = xy[to + 1]!
  }
  for (const ring of rings)
    for (let k = 0; k < ring.length; k += 2) add(ring, k, k + 2 === ring.length ? 0 : k + 2)
  for (const line of lines) for (let k = 2; k < line.length; k += 2) add(line, k - 2, k)
  return edges
}

/** A tile's walls as its file holds them. */
export interface SteppedWalls {
  /** For each wall, its edge's number less the one after the edge of the last wall on one (0 before any); `FREE` for a free wall. */
  readonly steps: Int32Array
  /** The free walls in their order, flat (ax, ay, bx, by). */
  readonly free: ReadonlyArray<number>
}

/** The walls `flat` (ax, ay, bx, by) as steps along the edges of `vectors`: a wall is on an edge where the four decimetres are the same. */
export const stepWalls = (flat: ArrayLike<number>, vectors: Edged): SteppedWalls => {
  const edges = edgesOf(vectors),
    dm = (v: number) => Math.round(v * 10),
    keyOf = (from: ArrayLike<number>, k: number) =>
      `${dm(from[4 * k]!)},${dm(from[4 * k + 1]!)},${dm(from[4 * k + 2]!)},${dm(from[4 * k + 3]!)}`
  const keys = Array.from({ length: edges.length / 4 }, (_, e) => keyOf(edges, e)),
    numbers = new Map(keys.map((key, e) => [key, e])),
    steps = new Int32Array(flat.length / 4),
    free: Array<number> = []
  let next = 0
  for (let w = 0; w < steps.length; w++) {
    const key = keyOf(flat, w),
      // the next edge before another of the same coordinates (a fence mapped twice)
      step = (keys[next] === key ? next : (numbers.get(key) ?? next + FREE)) - next
    steps[w] = step
    if (step === FREE) for (let d = 0; d < 4; d++) free.push(flat[4 * w + d]!)
    else next += step + 1
  }
  return { steps, free }
}

/** The walls of `steps` along the edges of `vectors`, flat (ax, ay, bx, by): what `stepWalls` made them from, in decimetres. */
export const placeWalls = (
  steps: Int32Array,
  free: Float64Array,
  vectors: Edged,
): Float64Array<ArrayBuffer> => {
  const edges = edgesOf(vectors),
    out = new Float64Array(4 * steps.length)
  let next = 0,
    freed = 0
  for (let w = 0; w < steps.length; w++) {
    const step = steps[w]!,
      onEdge = step !== FREE
    if (onEdge) next += step + 1
    const from = onEdge ? edges : free,
      at = 4 * (onEdge ? next - 1 : freed++)
    for (let d = 0; d < 4; d++) out[4 * w + d] = from[at + d]!
  }
  return out
}
