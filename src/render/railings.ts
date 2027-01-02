/**
 * Where a road bridge's railings stand: along its deck's whole edge but where the carriageway of a
 * road on the deck's level, as drawn, lies across it: a road that joins the bridge, the next piece
 * of the same bridge, the deck itself past a sharp bend. A road that only runs alongside the deck,
 * such as a second deck beside it, opens none. The map's walls for the cars (src/tools/parapets.ts)
 * open there too, and by a road alongside and one up to 2 m under or over the deck, where a car still
 * goes through the railing. Within 0.7 m of a joining road's carriageway a wall may stand with no
 * railing.
 *
 * @module render/railings
 */
import { carriagewayCorners, FARTHEST } from "../sim/map/carriageway.ts"
import { platformTop, railDecksNear, ROAD_LIFT } from "../sim/map/ground.ts"
import { MAP, type Road, type RoadLine, roadClassOf } from "../sim/map/index.ts"
import { RAIL_DECK } from "../sim/map/rail-decks.ts"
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

/** A bridge's deck: its line, its class and its width, m. */
type Deck = Pick<Road, "cls" | "w" | "pts" | "z">

/** A stretch of a segment, as shares of it. */
type Stretch = readonly [from: number, to: number]
/** The railing on one side of segment `k`, in order along it: `side` 1 the left of its way, -1 the right. */
export type Railings = (k: number, side: 1 | -1) => ReadonlyArray<Stretch>

const WHOLE: ReadonlyArray<Stretch> = [[0, 1]]
/** Railings along a whole deck, both sides: a footbridge's. */
export const unbroken: Railings = () => WHOLE

type Point = readonly [x: number, y: number]

/** A carriageway's segment: its ends, their heights with the road's lift, m a.s.l., and its corners (`carriagewayCorners`). */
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
 * under them (a tile holds every road within `HALO` of it), and the rail bridges' decks by them.
 */
const carriagewaysBy = (road: Deck, k0: number, k1: number): ReadonlyArray<Carriageway> => {
  const out: Array<Carriageway> = [],
    [minX, minY, maxX, maxY] = boxOver(road.pts, k0, Math.min(k1 + 1, road.z.length - 1)),
    off = road.w / 2 + RAILING
  const add = (info: Pick<Road, "cls" | "w">, line: RoadLine) => {
    const { pts, z } = line,
      half = info.w / 2,
      lift = ROAD_LIFT[roadClassOf(info)],
      far = FARTHEST * half + off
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
      const corners = carriagewayCorners(pts, k, half)
      if (corners.length === 0) continue
      out.push({
        ax,
        ay,
        bx,
        by,
        za: z[k]! + lift,
        zb: z[k + 1]! + lift,
        corners,
        joins: (joins ??= meet(road, line)),
      })
    }
  }
  eachTile(minX, minY, maxX, maxY, ({ vectors: { roads } }) => {
    for (const [n, id] of roads.ids.entries()) add(MAP.roads[id]!, roads.items[n]!)
  })
  for (const deck of railDecksNear(minX, minY, maxX, maxY)) add(deck, deck)
  return out
}

/** The railings of bridge `road`, a rail bridge's deck too (`railDeckRailings`), along its segments `k0` … `k1`. */
export const railingsAlong = (road: Deck, k0: number, k1: number): Railings => {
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

/** How far apart a rail deck's railing looks for a platform, m. */
const LOOK = 0.5

/** The railings of the rail bridge along `line` by its segments `k0` … `k1`: none beside a station's platform at its level, which goes on from the deck. */
export const railDeckRailings = (line: RoadLine, k0: number, k1: number): Railings => {
  const { pts, z } = line,
    stands = railingsAlong({ ...RAIL_DECK, ...line }, k0, k1)
  return (k, side) => {
    const ax = pts[2 * k]!,
      ay = pts[2 * k + 1]!,
      dx = pts[2 * k + 2]! - ax,
      dy = pts[2 * k + 3]! - ay,
      len = Math.hypot(dx, dy),
      n = Math.ceil(len / LOOK),
      off = (side * (RAIL_DECK.w / 2 + RAILING)) / (len || 1)
    let left = stands(k, side)
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n,
        platform = platformTop(ax + dx * t - dy * off, ay + dy * t + dx * off)
      if (platform !== undefined && Math.abs(platform - z[k]! - (z[k + 1]! - z[k]!) * t) < LEVEL)
        left = less(left, [j / n, (j + 1) / n])
    }
    return left
  }
}
