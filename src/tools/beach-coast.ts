// The coastline moved out round the beaches it cuts through. OSM's coastline and Regione Liguria's
// beaches (Spiagge, drawn on AGEA's 2022 orthophoto) are two readings of one waterline, and where
// OSM's is the older the sea covered sand the photo shows (Fiumaretta, up to 46 m wide). Where a
// beach of sand or pebbles reaches BEACH_OUT or more past the coastline, the line follows the
// beach's seaward edge instead, so all the build reads from it agrees: the sea's areas, its floor,
// the beach face and the walls along the shore. Only + − × ÷ and sqrt, so every architecture builds
// the same sea (`map-key.test.ts`).
import { type CoastLine, coastIndex } from "./coast.ts"
import {
  arcLengths,
  boxesMeet,
  nearestAlong,
  type P,
  ringBox,
  signedArea,
  type V,
} from "./geometry.ts"
import { clipPieces } from "./play-area.ts"
import { SPIAGGE } from "./shore.ts"
import type { LocalPolygon } from "./ucs.ts"

/**
 * How far past the coastline a beach reaches, at its widest, for the line to go round it, m: three
 * of the map's cells. The two waterlines lie up to 11.3 m apart along Marinella, where the strip
 * between them is the waves' wash on the photo; the beaches whose strip is dry sand or pebbles reach
 * 13 m out or more.
 */
export const BEACH_OUT = 12

/** A stretch of a line, from arc length `from` to `to`, and the points that take its place. */
interface Detour {
  readonly from: number
  readonly to: number
  readonly pts: ReadonlyArray<P>
}

const toV = ([x, y]: P): V => ({ x, y })

/**
 * The detours of the open line `pts` round the beach `ring`. Where the line enters the beach, the
 * beach's edge walked with the beach on the left runs out into the sea and back to where the line
 * next leaves it. Of that arc the detour takes what lies between the points nearest the line's
 * two ends, so a beach whose end stands a few metres off the coastline is joined to it, with no
 * inlet left behind.
 */
const detours = (
  pts: ReadonlyArray<V>,
  arc: ReadonlyArray<number>,
  ring: ReadonlyArray<P>,
  distance: (x: number, y: number) => number,
): Array<Detour> => {
  const walk = signedArea(ring) > 0 ? ring : ring.toReversed(),
    edge = [...walk, walk[0]!].map(toV),
    along = arcLengths(edge),
    round = along.at(-1)!
  const at = (v: V) => nearestAlong(edge, along, v.x, v.y).s
  /** How far on round the edge from `s` the point at `q` lies, in [0, round). */
  const ahead = (s: number, q: number) => (((q - s) % round) + round) % round
  const inside = clipPieces([ring.flat()], pts).map((p) => [p.pts[0]!, p.pts.at(-1)!] as const)
  const leaves = inside.map(([, leave]) => ({ v: leave, s: at(leave) }))
  return inside.flatMap(([enter]) => {
    const s = at(enter),
      leave = leaves.reduce((a, b) => (ahead(s, b.s) < ahead(s, a.s) ? b : a)),
      end = ahead(s, leave.s)
    const between = walk
      .map((p, k) => ({ p: toV(p), d: ahead(s, along[k]!) }))
      .filter(({ d }) => d > 0 && d < end)
      .sort((a, b) => a.d - b.d)
      .map(({ p }) => p)
    if (!between.some((p) => distance(p.x, p.y) >= BEACH_OUT)) return []
    const out = [enter, ...between, leave.v],
      on = out.map((p) => nearestAlong(pts, arc, p.x, p.y).s)
    const first = on.indexOf(Math.min(...on)),
      last = on.lastIndexOf(Math.max(...on))
    return first < last
      ? [
          {
            from: on[first]!,
            to: on[last]!,
            pts: out.slice(first, last + 1).map((p): P => [p.x, p.y]),
          },
        ]
      : []
  })
}

/** Points nearer than this to the one before are left out of a moved line, m: half the rings' 0.1 m rounding. */
const SAME = 0.05

/** The point at arc length `s` of `pts` (arc lengths `arc`). */
const pointOn = (pts: ReadonlyArray<P>, arc: ReadonlyArray<number>, s: number): P => {
  const k = Math.max(
      1,
      arc.findIndex((a) => a >= s),
    ),
    t = (s - arc[k - 1]!) / (arc[k]! - arc[k - 1]!)
  const [ax, ay] = pts[k - 1]!,
    [bx, by] = pts[k]!
  return [ax + t * (bx - ax), ay + t * (by - ay)]
}

/**
 * `lines` with each open one led round the sand and pebble `beaches` that reach BEACH_OUT or more
 * into the sea past it; an islet's ring, and the coastline everywhere else, stay as OSM draws them.
 * Throws where two beaches claim overlapping stretches of one line.
 */
export const aroundBeaches = (
  lines: ReadonlyArray<CoastLine>,
  beaches: ReadonlyArray<LocalPolygon>,
): Array<CoastLine> => {
  const index = coastIndex(lines)
  const rings = beaches
    .filter(({ code }) => SPIAGGE[code] === "sand" || SPIAGGE[code] === "pebble")
    .map(({ rings: [outer] }) => outer!)
  return lines.map((line) => {
    if (line.closed) return line
    const pts = line.pts.map(toV),
      arc = arcLengths(pts),
      box = ringBox(line.pts.flat())
    const moves = rings
      .filter((ring) => boxesMeet(box, ringBox(ring.flat())))
      .flatMap((ring) => detours(pts, arc, ring, index.distance))
      .sort((a, b) => a.from - b.from)
    if (moves.length === 0) return line
    const out: Array<P> = []
    const add = (p: P) => {
      const q = out.at(-1)
      if (q === undefined || Math.hypot(p[0] - q[0], p[1] - q[1]) >= SAME) out.push(p)
    }
    let done = 0
    for (const { from, to, pts: round } of [...moves, { from: Infinity, to: Infinity, pts: [] }]) {
      if (from < done)
        throw new Error(`two beaches move the coastline at ${out.at(-1)!.join(", ")}`)
      line.pts.forEach((p, k) => {
        if (arc[k]! >= done && arc[k]! <= from) add(p)
      })
      if (from === Infinity) break
      add(pointOn(line.pts, arc, from))
      round.forEach(add)
      add(pointOn(line.pts, arc, to))
      done = to
    }
    return { pts: out, closed: false }
  })
}
