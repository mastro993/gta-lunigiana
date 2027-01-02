// The width a river's water spreads over where OSM draws it as a polygon: the flow width of the
// waterways' vertices inside it (`Water.span`), which the game's depth and current read in place of
// the line's `w`, which is 25 m at most, while a river polygon is 124-340 m wide along the Magra's
// estuary.
import { inRings, pointInRing, segDist2, staticGrid } from "../sim/collide.ts"
import { r1, ringBox } from "./geometry.ts"

/** A polygon's rings (the first outer, the rest holes), flat (x, y) each. */
type Rings = ReadonlyArray<ReadonlyArray<number>>

/** Bucket side of the edges' broad phase, m. */
const BUCKET = 64
/**
 * The directions a circle's centre is moved in, sixteen, built from square roots alone (`Math.sqrt`
 * is exact), as `Math.cos` and `Math.sin` are not on every platform: a build gives the same bits on
 * every machine.
 */
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = (() => {
  const h = Math.sqrt(0.5),
    a = Math.sqrt(0.2)
  return [
    [1, 0],
    [h, h],
    [0, 1],
    [-h, h],
    [-1, 0],
    [-h, -h],
    [0, -1],
    [h, -h],
    [2 * a, a],
    [a, 2 * a],
    [-a, 2 * a],
    [-2 * a, a],
    [-2 * a, -a],
    [-a, -2 * a],
    [a, -2 * a],
    [2 * a, -a],
  ].map(([x, y]) => [x!, y!] as const)
})()
/** A move of the circle's centre counts when its radius gains this much, m. */
const GAIN = 0.01
/** The step sizes the circle's centre is moved by, m. */
const STEPS = [1, 2, 4, 8, 16, 32, 16, 8, 4, 2, 1]

const SAMPLES = 32

/**
 * The width of the polygon `rings` at a point inside it, m: the diameter of the widest circle that
 * lies inside its outer ring and holds the point, less the share of that circle that is an island
 * (a hole): the water across the river, not the length of a chord.
 */
export const polygonWidth = (rings: Rings): ((x: number, y: number) => number) => {
  const [outer = [], ...islands] = rings
  const edges: Array<number> = []
  for (let k = 0; k < outer.length; k += 2)
    edges.push(
      outer[k]!,
      outer[k + 1]!,
      outer[(k + 2) % outer.length]!,
      outer[(k + 3) % outer.length]!,
    )
  const near = staticGrid(
    edges.length / 4,
    (i) => [
      Math.min(edges[4 * i]!, edges[4 * i + 2]!),
      Math.min(edges[4 * i + 1]!, edges[4 * i + 3]!),
      Math.max(edges[4 * i]!, edges[4 * i + 2]!),
      Math.max(edges[4 * i + 1]!, edges[4 * i + 3]!),
    ],
    BUCKET,
  )
  const boxes = islands.map((ring) => ringBox(ring))
  const toOutline = (x: number, y: number): number => {
    let reach = 16,
      best = Number.POSITIVE_INFINITY
    for (;;) {
      near(x - reach, y - reach, x + reach, y + reach, (i) => {
        const { d2 } = segDist2(
          x,
          y,
          edges[4 * i]!,
          edges[4 * i + 1]!,
          edges[4 * i + 2]!,
          edges[4 * i + 3]!,
        )
        best = Math.min(best, d2)
      })
      if (Math.sqrt(best) <= reach) return Math.sqrt(best)
      reach *= 2
    }
  }
  const wetShare = (cx: number, cy: number, r: number): number => {
    const near = islands.filter((_, k) => {
      const [x0, y0, x1, y1] = boxes[k]!
      return x1 >= cx - r && x0 <= cx + r && y1 >= cy - r && y0 <= cy + r
    })
    if (near.length === 0) return 1
    let disc = 0,
      dry = 0
    for (let i = 0; i < SAMPLES; i++)
      for (let j = 0; j < SAMPLES; j++) {
        const x = cx + ((2 * i + 1) / SAMPLES - 1) * r,
          y = cy + ((2 * j + 1) / SAMPLES - 1) * r
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue
        disc++
        if (near.some((ring) => pointInRing(x, y, ring))) dry++
      }
    return disc === 0 ? 1 : 1 - dry / disc
  }
  return (x, y) => {
    let cx = x,
      cy = y,
      r = toOutline(x, y)
    for (const step of STEPS)
      for (;;) {
        let bx = cx,
          by = cy,
          br = r
        for (const [dx, dy] of DIRECTIONS) {
          const nx = cx + dx * step,
            ny = cy + dy * step
          const nr = toOutline(nx, ny)
          // Inside the outline asked last: a walk of it all, and few steps come as far as it.
          if (nr > br + GAIN && Math.hypot(nx - x, ny - y) <= nr && pointInRing(nx, ny, outer))
            [bx, by, br] = [nx, ny, nr]
        }
        if (br === r) break
        ;[cx, cy, r] = [bx, by, br]
      }
    return 2 * r * wetShare(cx, cy, r)
  }
}

/**
 * The flow width of each vertex of a waterway of width `w` (m) at `pts` (flat x, y): the widest
 * river polygon of `polygons` it lies in (`polygonWidth`, to 0.1 m) where that is wider than `w`,
 * else `w`. Undefined when no vertex is widened, for a piece to carry no table.
 */
export const flowWidths = (
  pts: ReadonlyArray<number>,
  w: number,
  polygons: ReadonlyArray<{
    readonly rings: Rings
    readonly width: (x: number, y: number) => number
  }>,
): Array<number> | undefined => {
  const span = Array.from({ length: pts.length / 2 }, (_, k) => {
    const x = pts[2 * k]!,
      y = pts[2 * k + 1]!
    let widest = w
    for (const p of polygons) if (inRings(p.rings, x, y)) widest = Math.max(widest, p.width(x, y))
    return widest === w ? w : r1(widest)
  })
  return span.some((s) => s !== w) ? span : undefined
}
