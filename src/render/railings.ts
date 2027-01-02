/**
 * Where a road bridge's railings stand: along its deck's whole edge but where the carriageway of a
 * road on the deck's level, as drawn, lies across it: a road that joins the bridge, the next piece
 * of the same bridge, the deck itself past a sharp bend. A road that only runs alongside the deck,
 * such as a second deck beside it, opens none. The map's walls for the cars (src/tools/parapets.ts)
 * open there too, and farther: beside a road alongside, over one up to 2 m under the deck and round
 * each road's end, where a car still goes through the railing. Within 0.7 m of a joining road's
 * carriageway a wall may stand with no railing.
 *
 * @module render/railings
 */
import { ROAD_LIFT } from "../sim/map/ground.ts"
import { MAP, type Road, type RoadLine, roadClassOf } from "../sim/map/index.ts"
import { eachTile } from "../sim/map/tiles.ts"
import { boxOver } from "./geometry.ts"

/** A railing stands this far past half its deck's carriageway, m: where the map's wall does (`PARAPET` in src/tools/parapets.ts). */
export const RAILING = 0.25
/** How thick a railing is, m. */
export const THICK = 0.35
/** The shortest stretch of railing drawn beside an opening, m: a shorter one is a stub. */
const STUB = 0.5
/**
 * A road lies on the deck's level while its profile is within this of the deck's top, m. Farther under it the deck hides
 * the road, and farther over it the road hides the railing. The map's walls open within ONE_LEVEL, twice as far: by
 * Sarzana that took 12 m of the A15's railing over a service track that joins its decks, but has sunk 1.5 m under them by
 * the railing.
 */
const LEVEL = 1
/** Two roads run alongside each other when they turn less than this (its cosine, 15°). */
const ALONGSIDE = Math.cos(Math.PI / 12)

/** A stretch of a segment, as shares of it. */
type Stretch = readonly [from: number, to: number]
/** The railing on one side of segment `k`, in order along it: `side` 1 the left of its way, -1 the right. */
export type Railings = (k: number, side: 1 | -1) => ReadonlyArray<Stretch>

const WHOLE: ReadonlyArray<Stretch> = [[0, 1]]
/** Railings along a whole deck, both sides: a footbridge's and the railway's. */
export const unbroken: Railings = () => WHOLE

type Point = readonly [x: number, y: number]

/** A carriageway's segment: its ends, their heights with the road's lift, m a.s.l., and its corners, in order round it. */
interface Carriageway {
  readonly ax: number
  readonly ay: number
  readonly bx: number
  readonly by: number
  readonly za: number
  readonly zb: number
  readonly corners: ReadonlyArray<Point>
  /** Whether its road shares a vertex with the deck's, rather than passing it. */
  readonly joins: boolean
}

/**
 * How far past vertex `k` a road's carriageway, `half` m either side of its line, runs on along its right edge, m, where it
 * bends left there (along its left edge where less than 0): to the corner its ribbon fills on the outside of a bend, as far
 * as the width at most. 0 at an end, where it is square.
 */
const fills = ({ pts, z }: RoadLine, k: number, half: number): number => {
  if (k === 0 || k === z.length - 1) return 0
  const px = pts[2 * k]! - pts[2 * k - 2]!,
    py = pts[2 * k + 1]! - pts[2 * k - 1]!,
    qx = pts[2 * k + 2]! - pts[2 * k]!,
    qy = pts[2 * k + 3]! - pts[2 * k + 1]!,
    turn = Math.atan2(px * qy - py * qx, px * qx + py * qy)
  return half * Math.max(-2, Math.min(2, Math.tan(turn / 2)))
}

/** Whether `a` and `b` share a vertex. */
const meet = (a: RoadLine, b: RoadLine): boolean => {
  for (let j = 0; j < a.pts.length; j += 2)
    for (let k = 0; k < b.pts.length; k += 2)
      if (a.pts[j] === b.pts[k] && a.pts[j + 1] === b.pts[k + 1]) return true
  return false
}

/**
 * Where along a railing a carriageway with `corners` lies under it, m: each corner its way along the railing's segment and off
 * the railing's middle, m. An empty stretch when it lies clear of it.
 */
const covered = (corners: ReadonlyArray<Point>): Stretch => {
  let from = Infinity,
    to = -Infinity
  const reach = (along: number) => {
    from = Math.min(from, along)
    to = Math.max(to, along)
  }
  for (const [n, [s0, o0]] of corners.entries()) {
    const [s1, o1] = corners[(n + 1) % corners.length]!
    if (Math.abs(o0) < THICK / 2) reach(s0)
    // Where the edge from this corner to the next crosses each of the railing's faces.
    for (const face of [-THICK / 2, THICK / 2])
      if (o0 < face !== o1 < face) reach(s0 + ((s1 - s0) * (face - o0)) / (o1 - o0))
  }
  return [from, to]
}

/** The part of `from` … `to` where `over`, as good as straight between them, lies within LEVEL of 0. */
const onLevel = (from: number, to: number, over: (s: number) => number): Stretch | undefined => {
  const a = over(from),
    b = over(to)
  if (Math.max(a, b) <= -LEVEL || Math.min(a, b) >= LEVEL) return undefined
  /** The end whose height is `z`, or where it comes within the level from there. */
  const edge = (z: number, end: number) =>
    Math.abs(z) < LEVEL ? end : from + ((to - from) * (Math.sign(z) * LEVEL - a)) / (b - a)
  return [edge(a, from), edge(b, to)]
}

/** `stretches` less `gap`. */
const less = (stretches: ReadonlyArray<Stretch>, gap: Stretch): ReadonlyArray<Stretch> =>
  gap[0] >= gap[1]
    ? stretches
    : stretches
        .flatMap(([from, to]): Array<Stretch> => [
          [from, Math.min(to, gap[0])],
          [Math.max(from, gap[1]), to],
        ])
        .filter(([from, to]) => from < to)

/**
 * The carriageways that may lie across a railing of `road`'s segments `k0` … `k1`, its own among them, from the tiles
 * under them: a tile holds every road within `HALO` of it.
 */
const carriagewaysBy = (road: Road, k0: number, k1: number): ReadonlyArray<Carriageway> => {
  const out: Array<Carriageway> = [],
    [minX, minY, maxX, maxY] = boxOver(road.pts, k0, Math.min(k1 + 1, road.z.length - 1)),
    off = road.w / 2 + RAILING
  eachTile(minX, minY, maxX, maxY, ({ vectors: { roads } }) => {
    for (const [n, id] of roads.ids.entries()) {
      const info = MAP.roads[id]!,
        line = roads.items[n]!,
        { pts, z } = line,
        half = info.w / 2,
        lift = ROAD_LIFT[roadClassOf(info)],
        // A bend's corner lies up to sqrt(5) halves of the width off its vertex.
        far = 3 * half + off
      let joins: boolean | undefined
      for (let k = 0; k + 1 < z.length; k++) {
        const ax = pts[2 * k]!,
          ay = pts[2 * k + 1]!,
          bx = pts[2 * k + 2]!,
          by = pts[2 * k + 3]!
        if (
          Math.max(ax, bx) < minX - far ||
          Math.min(ax, bx) > maxX + far ||
          Math.max(ay, by) < minY - far ||
          Math.min(ay, by) > maxY + far
        )
          continue
        const l = Math.hypot(bx - ax, by - ay)
        if (l === 0) continue
        const ux = (bx - ax) / l,
          uy = (by - ay) / l,
          from = fills(line, k, half),
          to = fills(line, k + 1, half),
          /** The point `along` m along the segment and `off` m to its left. */
          at = (along: number, off: number): Point => [
            ax + ux * along - uy * off,
            ay + uy * along + ux * off,
          ]
        out.push({
          ax,
          ay,
          bx,
          by,
          za: z[k]! + lift,
          zb: z[k + 1]! + lift,
          corners: [
            at(Math.min(0, from), half),
            at(l + Math.max(0, -to), half),
            at(l + Math.max(0, to), -half),
            at(Math.min(0, -from), -half),
          ],
          joins: (joins ??= meet(road, line)),
        })
      }
    }
  })
  return out
}

/** The railings of bridge `road` along its segments `k0` … `k1`. */
export const railingsAlong = (road: Road, k0: number, k1: number): Railings => {
  const { pts, z, w } = road,
    lift = ROAD_LIFT[roadClassOf(road)],
    ways = carriagewaysBy(road, k0, k1)
  return (k, side) => {
    const ax = pts[2 * k]!,
      ay = pts[2 * k + 1]!,
      dx = pts[2 * k + 2]! - ax,
      dy = pts[2 * k + 3]! - ay,
      len = Math.hypot(dx, dy)
    if (len === 0) return WHOLE
    const ux = dx / len,
      uy = dy / len,
      off = side * (w / 2 + RAILING)
    let stands = WHOLE
    for (const way of ways) {
      const vx = way.bx - way.ax,
        vy = way.by - way.ay,
        l = Math.hypot(vx, vy)
      if (!way.joins && Math.abs(ux * vx + uy * vy) > ALONGSIDE * l) continue
      const [from, to] = covered(
        way.corners.map(([x, y]) => [
          (x - ax) * ux + (y - ay) * uy,
          (y - ay) * ux - (x - ax) * uy - off,
        ]),
      )
      if (from >= len || to <= 0) continue
      /** How far over the deck's top the road's profile lies by the railing `s` m along the segment, m. */
      const over = (s: number) => {
        const x = ax + ux * s - uy * off,
          y = ay + uy * s + ux * off,
          t = Math.max(0, Math.min(1, ((x - way.ax) * vx + (y - way.ay) * vy) / (l * l)))
        return way.za + (way.zb - way.za) * t - (z[k]! + ((z[k + 1]! - z[k]!) * s) / len) - lift
      }
      const gap = onLevel(Math.max(0, from), Math.min(len, to), over)
      if (gap !== undefined) stands = less(stands, [gap[0] / len, gap[1] / len])
    }
    return stands === WHOLE
      ? WHOLE
      : stands.filter(([from, to]) => (to - from) * len >= STUB || to - from === 1)
  }
}
