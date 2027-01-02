/**
 * The play area's outline, as the build writes it into the global file (`MAP.outline`) and as the
 * build and the game both test points against it: flat rings [x0, y0, x1, y1, ...], each closed
 * from its last vertex back to its first, outer rings counter-clockwise and holes clockwise, so the
 * play area lies left of every edge. It imports no map data, so the build shares it. Only + − × ÷
 * and sqrt, so every architecture answers alike; a vertical or horizontal edge is measured by a
 * plain difference of coordinates, so a rectangle answers bit for bit as a box test does.
 *
 * @module map/outline
 */
import { segDist2 } from "../collide.ts"

/** Flat rings [x0, y0, x1, y1, ...]: outer rings counter-clockwise, holes clockwise. */
export type Rings = ReadonlyArray<ReadonlyArray<number>>

/** Within this distance of an edge (m), a point lies on it: for slanted edges, whose distances round. */
const ON = 1e-9

/**
 * Whether (x, y) lies within `margin` (m) of edge a–b; with `margin` 0, whether it lies on it. Beside
 * a vertical edge it compares x with the edge's X ± margin (a horizontal one y with Y ± margin), as
 * a box test with a margin does.
 */
const nearEdge = (
  x: number,
  y: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  margin: number,
): boolean => {
  if (ax === bx && y >= Math.min(ay, by) && y <= Math.max(ay, by))
    return margin > 0 ? x > ax - margin && x < ax + margin : x === ax
  if (ay === by && x >= Math.min(ax, bx) && x <= Math.max(ax, bx))
    return margin > 0 ? y > ay - margin && y < ay + margin : y === ay
  const { d2 } = segDist2(x, y, ax, ay, bx, by)
  return margin > 0 ? d2 < margin * margin : d2 <= ON * ON
}

/**
 * A ring's edges by horizontal band, so a test visits the few edges near a point rather than every
 * edge: band `b` spans y from `minY + b · size`, and `edges[starts[b]]` up to `edges[starts[b + 1]]`
 * are the edges (each by its end vertex `i`, from vertex `i − 1`) whose y range meets it.
 */
interface Bands {
  readonly minY: number
  readonly size: number
  readonly count: number
  readonly starts: Int32Array
  readonly edges: Int32Array
}

/**
 * How far past `margin` (m) a band's edges are tested for `nearEdge`: a computed distance is off by
 * far less than this from the true one, so no edge `nearEdge` would find lies beyond it.
 */
const REACH = 1

/**
 * The band y lies in, clamped to the ring's bands; NaN for a NaN y, whose loops then run no band.
 * It never decreases as y grows, so an edge from y0 to y1 is in every band of a y between them.
 */
const bandOf = (b: Pick<Bands, "minY" | "size" | "count">, y: number): number =>
  Math.min(b.count - 1, Math.max(0, Math.floor((y - b.minY) / b.size)))

const banded = new WeakMap<ReadonlyArray<number>, Bands>()

/** The bands of `ring`, made on its first test and kept while the ring lives (a ring never changes once tested). */
const bandsOf = (ring: ReadonlyArray<number>): Bands => {
  const known = banded.get(ring)
  if (known !== undefined) return known
  const n = ring.length / 2
  let minY = Infinity,
    maxY = -Infinity
  for (let i = 0; i < n; i++) {
    minY = Math.min(minY, ring[2 * i + 1]!)
    maxY = Math.max(maxY, ring[2 * i + 1]!)
  }
  // One band a vertex: a few edges a band on an outline that winds as a part's mask does.
  const count = Math.max(1, n),
    grid = { minY, size: (maxY - minY) / count || 1, count }
  const across = (i: number, visit: (band: number) => void) => {
    const y0 = ring[2 * i + 1]!,
      y1 = ring[2 * (i === 0 ? n - 1 : i - 1) + 1]!
    for (let k = bandOf(grid, Math.min(y0, y1)), hi = bandOf(grid, Math.max(y0, y1)); k <= hi; k++)
      visit(k)
  }
  const starts = new Int32Array(count + 1)
  for (let i = 0; i < n; i++) across(i, (k) => starts[k + 1]!++)
  for (let k = 0; k < count; k++) starts[k + 1]! += starts[k]!
  const edges = new Int32Array(starts[count]!),
    fill = starts.slice(0, count)
  for (let i = 0; i < n; i++) across(i, (k) => (edges[fill[k]!++] = i))
  const bands = { ...grid, starts, edges }
  banded.set(ring, bands)
  return bands
}

/**
 * Calls `visit` with each edge of `ring` (by its end vertex `i`, the edge from vertex `i − 1`) whose
 * y range meets [y0, y1], an edge in several of the bands it spans once for each, and some edges of
 * those bands that miss it: a caller tests each edge it is given, and finds every one it would find
 * over all of them. Its bands are made on the ring's first test, as `insideRings`'.
 */
export const edgesAcross = (
  ring: ReadonlyArray<number>,
  y0: number,
  y1: number,
  visit: (i: number) => void,
): void => {
  const bands = bandsOf(ring),
    { starts, edges } = bands
  for (let b = bandOf(bands, y0), hi = bandOf(bands, y1); b <= hi; b++)
    for (let e = starts[b]!; e < starts[b + 1]!; e++) visit(edges[e]!)
}

/** `pointInRing` over the edges of `ring` that come as high as y alone (`edgesAcross`): for a long ring many points are tested against. */
export const inRing = (x: number, y: number, ring: ReadonlyArray<number>): boolean => {
  let inside = false
  edgesAcross(ring, y, y, (i) => {
    const j = i === 0 ? ring.length / 2 - 1 : i - 1,
      xi = ring[2 * i]!,
      yi = ring[2 * i + 1]!,
      xj = ring[2 * j]!,
      yj = ring[2 * j + 1]!
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  })
  return inside
}

/**
 * Whether (x, y) lies in the area the rings bound (an edge counts as in it) with no edge closer
 * than `margin` m (≥ 0). On a rectangle this is `x >= minX + margin && x <= maxX − margin` and the
 * same in y, to the bit. Even-odd over each ring's edges that cross y's band (an edge that misses
 * the band cannot straddle y), and `nearEdge` over those whose bands come within `margin` and
 * `REACH` of y, each edge tested as a walk over all of them tests it, so the answer is that walk's.
 * A ring's bands are made on its first test, so a ring must not change once tested.
 */
export const insideRings = (rings: Rings, x: number, y: number, margin = 0): boolean => {
  let odd = false,
    on = false
  for (const ring of rings) {
    const n = ring.length / 2,
      bands = bandsOf(ring),
      { starts, edges } = bands,
      k = bandOf(bands, y)
    for (let e = starts[k]!; e < starts[k + 1]!; e++) {
      const i = edges[e]!,
        j = i === 0 ? n - 1 : i - 1
      const xi = ring[2 * i]!,
        yi = ring[2 * i + 1]!,
        xj = ring[2 * j]!,
        yj = ring[2 * j + 1]!
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd
    }
    // A margin not above 0 (NaN too) tests for on an edge, as `nearEdge` does.
    const reach = Math.max(margin || 0, 0) + REACH,
      hi = bandOf(bands, y + reach)
    for (let b = bandOf(bands, y - reach); b <= hi; b++)
      for (let e = starts[b]!; e < starts[b + 1]!; e++) {
        const i = edges[e]!,
          j = i === 0 ? n - 1 : i - 1
        if (
          nearEdge(x, y, ring[2 * j]!, ring[2 * j + 1]!, ring[2 * i]!, ring[2 * i + 1]!, margin)
        ) {
          if (margin > 0) return false
          on = true
        }
      }
  }
  return odd || on
}

/** Distance (m) from (x, y) to edge a–b: beside a vertical edge |x − X|, beside a horizontal one |y − Y|, exactly. */
export const edgeDistance = (
  x: number,
  y: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number => {
  if (ax === bx && y >= Math.min(ay, by) && y <= Math.max(ay, by)) return Math.abs(x - ax)
  if (ay === by && x >= Math.min(ax, bx) && x <= Math.max(ax, bx)) return Math.abs(y - ay)
  return Math.sqrt(segDist2(x, y, ax, ay, bx, by).d2)
}

/** Distance (m) from (x, y) to the nearest edge of the rings (`edgeDistance`). */
export const ringsDistance = (rings: Rings, x: number, y: number): number => {
  let best = Infinity
  for (const ring of rings) {
    const n = ring.length / 2
    for (let i = 0, j = n - 1; i < n; j = i++)
      best = Math.min(
        best,
        edgeDistance(x, y, ring[2 * j]!, ring[2 * j + 1]!, ring[2 * i]!, ring[2 * i + 1]!),
      )
  }
  return best
}
