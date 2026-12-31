// The walk walls at the sheer steps round the road bridges' ends (issue #300). A road at grade never
// dips under the terrain but may float metres over it (the build lays no embankment under it), so
// where a road carries on from a deck's end, its edge can stand that far over the ground beside it
// and under the deck. Past that edge the road's surface is the only ground, and someone walking in
// under it was lifted onto it, or onto the deck, in one step: at 182 of Lunigiana's 2,326 deck ends,
// up to 6 m. A wall stands along each such edge wherever the ground at the terrain's level
// (`atGrade`) steps STEP or more, at a level that everyone on the ground at its foot meets and
// nobody on the road over it does; but none across the way of someone who walks onto the deck along
// a road meeting its end, on its centreline or either verge (`waysOnto`), nor on a road at the
// step's foot, but where the ground over the step covers it clear of its middle.
import { Ops } from "@typeonce/ritmo-math"

import { segmentDistance } from "../sim/collide.ts"
import type { Ground } from "../sim/map/ground-model.ts"
import { BORE_KERB, isBored, ON_DECK, ONE_LEVEL, ROAD_PAD, vergeOf } from "../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../sim/tuning.ts"
import {
  type Deck,
  decksOf,
  isLifted,
  type Line,
  offSegment,
  type Segment,
  segmentsOf,
  walkSide,
} from "./deck-space.ts"
import type { RoadF } from "./features.ts"
import { grownBox, nearBoxes, r1, ringBox } from "./geometry.ts"
import { segIndex } from "./spatial-index.ts"
import type { Levelled } from "./walls.ts"

type Point = readonly [number, number]

/** The least step the walls stop, m: under the metre no one is to be lifted (the issue's measure), as a walker crosses an edge at a slant. */
const STEP = 0.8
/** A step that lifts someone, m (the issue's measure): a walk along a road's verge that takes one is no way onto its deck. */
const LIFT = 1
/**
 * How far past where a deck's walkers go, round its end, the steps are walled, m: the deck's last few metres and the road's
 * first. 1352409596 lifts a walker 6.4 m from its end.
 */
const ROUND = 6
/** How far apart an edge is read along it, m. */
const ALONG = 0.25
/**
 * Where the ground is read across an edge, m off it: where two edges nearly meet, the ground between
 * them is a sliver a few centimetres wide, which still holds whoever steps on it. Where the edges
 * of two roads on two levels cross, their surfaces blend into a ramp 0.8 m wide with a flat foot
 * along each: 0.1 m off the edge of the SS1's (86257908 by Sarzana), 5 m high, it rose under STEP.
 */
const ACROSS = [-0.15, -0.1, -0.05, -0.02, 0.02, 0.05, 0.1, 0.15] as const
/**
 * How near its middle a road at a step's foot may have a wall, m, where it lies under the edge of
 * the road over it, COVER to one side of the wall, whose surface lifted whoever stepped there: the
 * motorway 520616095 reaches 5 m in under the end of 100468174. No other wall stands on a road.
 */
const MIDDLE = 0.7
const COVER = 0.25
/** How far off a wall the walls' check stands someone on a road's middle (map.map-test.ts), m. */
const NEAR_BY = 0.6
/** A wall stands at least this far under the ground over the step, m: past ONE_LEVEL from anyone there. */
const UNDER_TOP = ONE_LEVEL + ON_DECK
/** A wall's level lies within this of all the ground at its foot, m: ONE_LEVEL and a quarter of a metre to spare. */
const MEETS = ONE_LEVEL - 0.25
/** How far a piece may stray from the edge it stands along, m. */
const BENT = 0.05
/**
 * How far in from the edge, on the side of the ground over the step, a wall stands, m: as far as the
 * rounding of its ends to 0.1 m may move them. Rounded outside the edge, a wall pushed whoever
 * stepped off the path past the end of 314323375 back up onto it.
 */
const INSIDE = 0.07
/** The longest wall piece, m. */
const PIECE = 4
/** How far along a road meeting a deck's end the walk onto the deck is tried, and how far onto the deck, m; and its step. */
const RUN_UP = 6
const PACE = 0.1
/** A pace each of eight ways, m. */
const HEADINGS = Array.from({ length: 8 }, (_, k): Point => [
  PACE * Ops.cos((k * Math.PI) / 4),
  PACE * Ops.sin((k * Math.PI) / 4),
])
/** How far clear of a walker's body on a way onto a deck the walls stand, m. */
const SPARE = 0.1
/** A footing this near a deck's top is on it, m. */
const ON = 0.05

/** An end of a deck: where, the deck, and the way along its line there (a unit vector). */
interface End {
  readonly x: number
  readonly y: number
  readonly deck: Deck
  readonly ux: number
  readonly uy: number
}

/** The points of a-b every `step` m or less, both ends included. */
const between = ([ax, ay]: Point, [bx, by]: Point, step: number): Array<Point> => {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step))
  return Array.from({ length: n + 1 }, (_, q) => [
    ax + ((bx - ax) * q) / n,
    ay + ((by - ay) * q) / n,
  ])
}

/** The points of the flat line `pts` from its vertex `k` on, `toward` +1 or −1, as far as RUN_UP m along it. */
const alongFrom = (pts: ReadonlyArray<number>, k: number, toward: 1 | -1): Array<Point> => {
  const out: Array<Point> = [[pts[2 * k]!, pts[2 * k + 1]!]]
  let left = RUN_UP
  for (let j = k + toward; left > 0 && j >= 0 && 2 * j < pts.length; j += toward) {
    const [ax, ay] = out.at(-1)!,
      dx = pts[2 * j]! - ax,
      dy = pts[2 * j + 1]! - ay,
      len = Math.hypot(dx, dy),
      f = Math.min(1, left / (len || 1))
    out.push([ax + dx * f, ay + dy * f])
    left -= len
  }
  return out
}

/**
 * `path` moved `by(q)` m to its left at its point q, square to its way there; `round` a bend's corner,
 * on out to where its two sides' lines meet (twice as far at most), else straight past it.
 */
const beside = (
  path: ReadonlyArray<Point>,
  by: (q: number) => number,
  round: boolean,
): Array<Point> =>
  path.map(([x, y], q) => {
    const a = path[Math.max(0, q - 1)]!,
      b = path[Math.min(path.length - 1, q + 1)]!,
      len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      ux = (b[0] - a[0]) / len,
      uy = (b[1] - a[1]) / len,
      on = Math.hypot(b[0] - x, b[1] - y),
      cos = on === 0 ? 1 : ((b[0] - x) * ux + (b[1] - y) * uy) / on,
      off = by(q) / (round ? Math.max(0.5, cos) : 1)
    return [x - uy * off, y + ux * off]
  })

/**
 * The ways onto the decks from their `ends`, each a point every PACE m within a body's radius of it,
 * with the footing of someone there: along each of `roads` meeting an end, from RUN_UP m back along
 * it to RUN_UP m onto the deck, on its centreline and on either verge, round a bend's corner or
 * straight past it, where the walk (`footZ`) takes no step of LIFT or more, nor would a pace off it
 * any way (who crosses an edge at a slant takes more of a step than who walks square to it), and
 * ends on the deck's top.
 */
const waysOnto = (
  { footZ, roadLevel }: Pick<Ground, "footZ" | "roadLevel">,
  roads: ReadonlyArray<RoadF>,
  lines: ReadonlyArray<Line>,
  ends: ReadonlyArray<End>,
) => {
  const at = new Map<string, Array<End>>()
  for (const e of ends) at.set(`${e.x},${e.y}`, [...(at.get(`${e.x},${e.y}`) ?? []), e])
  const out = segIndex<number>()
  /** Walks `path`, setting out at `level`, and adds it where it is a way onto `deck`. */
  const walk = (path: ReadonlyArray<Point>, level: number, { segs }: Deck) => {
    const points = path.slice(1).flatMap((b, k) => between(path[k]!, b, PACE))
    let z = footZ(...points[0]!, level)
    const way: Array<readonly [number, number, number]> = []
    for (const [x, y] of points) {
      const next = footZ(x, y, z)
      if (next - z >= LIFT) return
      z = next
      if (HEADINGS.some(([dx, dy]) => footZ(x + dx, y + dy, z) - z >= LIFT)) return
      way.push([x, y, z])
    }
    const [x, y] = points.at(-1)!
    let top = Infinity,
      d = Infinity
    for (const s of segs) {
      const off = offSegment(s, x, y)
      if (off.d < d) [d, top] = [off.d, off.z]
    }
    if (Math.abs(z - top) > ON) return
    for (const [px, py, pz] of way) out.add(px, py, px, py, PERSON_RADIUS + SPARE, pz)
  }
  roads.forEach((r, road) => {
    const { pts } = lines[road]!
    for (let k = 0; 2 * k < pts.length; k++)
      for (const { deck } of at.get(`${pts[2 * k]},${pts[2 * k + 1]}`) ?? []) {
        if (deck.road === road) continue
        const line = lines[deck.road]!.pts,
          first = line[0] === pts[2 * k] && line[1] === pts[2 * k + 1],
          onto = alongFrom(line, first ? 0 : line.length / 2 - 1, first ? 1 : -1),
          { cls, w } = roads[deck.road]!
        for (const toward of [1, -1] as const) {
          if (2 * (k + toward) < 0 || 2 * (k + toward) >= pts.length) continue
          const back = alongFrom(pts, k, toward).reverse(),
            level = roadLevel(road, ...back[0]!)
          if (level === undefined) continue
          for (const [side, round] of [
            [0, false],
            [1, false],
            [1, true],
            [-1, false],
            [-1, true],
          ] as const)
            walk(
              beside(
                [...back, ...onto.slice(1)],
                (q) => side * (q < back.length ? vergeOf(r.cls, r.w) : vergeOf(cls, w)),
                round,
              ),
              level,
              deck,
            )
        }
      }
  })
  return out
}

/**
 * The walk walls at the steps round the ends of the bridges of `roads` (their shipped `lines`) on
 * `ground`, the game's: flat (ax, ay, bx, by) pieces of PIECE m at most, and each one's level, m a.s.l.
 */
export const endSteps = (
  ground: Pick<Ground, "atGrade" | "footZ" | "roadLevel">,
  roads: ReadonlyArray<RoadF>,
  lines: ReadonlyArray<Line>,
): Levelled => {
  const { atGrade } = ground
  const ends = decksOf(roads, lines).flatMap((deck): Array<End> => {
    const first = deck.segs[0],
      last = deck.segs.at(-1),
      { pts } = lines[deck.road]!
    return first === undefined || last === undefined
      ? []
      : [
          { x: first.ax, y: first.ay, deck, ux: first.ux, uy: first.uy },
          { x: pts.at(-2)!, y: pts.at(-1)!, deck, ux: last.ux, uy: last.uy },
        ]
  })
  const reach = ({ deck }: End) => walkSide(roads[deck.road]!) + ROUND,
    // Which roads to look at, by the squares about the ends, and which points lie round an end: within its reach.
    near = nearBoxes(ends.map((e) => grownBox([e.x, e.y, e.x, e.y], reach(e)))),
    rounds = segIndex<true>(),
    ways = waysOnto(ground, roads, lines, ends),
    rooms = segIndex<number>()
  for (const e of ends) rounds.add(e.x, e.y, e.x, e.y, reach(e), true)
  const byEnd = (x: number, y: number): boolean => {
    let by = false
    rounds.within(x, y, () => void (by = true))
    return by
  }
  roads.forEach((r, i) => {
    // A bore's room reaches past its carriageway, out to its walls.
    const room = r.w / 2 + (isBored(r) ? BORE_KERB : 0)
    if (near(...grownBox(ringBox(lines[i]!.pts), room))) rooms.addLine(lines[i]!.pts, room, i)
  })
  const walls: Array<number> = [],
    levels: Array<number> = []
  /**
   * Whether (x, y) lies on a road, or in a tunnel's bore, whose surface meets a wall of `level`, but where the ground over the
   * step covers it, MIDDLE or more off its middle: there that ground, `top` at the step (a sliver narrower than COVER) or COVER
   * to one side of the wall along (nx, ny), stands STEP or more over it. Never in a tunnel: the hill over it covers all of it,
   * and lifts nobody off its floor.
   */
  const driven = (x: number, y: number, level: number, nx: number, ny: number, top: number) => {
    const over = Math.max(
      top,
      atGrade(x + nx * COVER, y + ny * COVER),
      atGrade(x - nx * COVER, y - ny * COVER),
    )
    let on = false
    rooms.within(x, y, ({ data: road }, d2) => {
      const z = ground.roadLevel(road, x, y) ?? NaN,
        strip = roads[road]!.tunnel !== true && Math.sqrt(d2) >= MIDDLE && over - z >= STEP
      if (strip) return
      // Read a body's reach round the point too, as whoever touches the wall stands off it on a road
      // that climbs.
      for (const [dx, dy] of [
        [0, 0],
        [NEAR_BY, 0],
        [-NEAR_BY, 0],
        [0, NEAR_BY],
        [0, -NEAR_BY],
      ] as const)
        on ||= Math.abs((ground.roadLevel(road, x + dx, y + dy) ?? NaN) - level) < ONE_LEVEL
    })
    return on
  }
  /** The walls along `edge`, its points ALONG m apart, where the ground steps across it: half that long where it does at one point alone. */
  const wall = (edge: ReadonlyArray<Point>) => {
    let run: Array<Point> = [],
      way: Point = [0, 0],
      level = Infinity,
      highest = -Infinity
    const close = () => {
      if (run.length > 0) {
        const [ax, ay] = run[0]!,
          [bx, by] = run.at(-1)!,
          past = run.length > 1 ? 0 : ALONG / 2
        walls.push(
          ...[ax - way[0] * past, ay - way[1] * past, bx + way[0] * past, by + way[1] * past].map(
            r1,
          ),
        )
        levels.push(Math.floor(level * 10) / 10)
      }
      run = []
      level = Infinity
      highest = -Infinity
    }
    edge.forEach(([x, y], q) => {
      const [px, py] = edge[Math.max(0, q - 1)]!,
        [qx, qy] = edge[Math.min(edge.length - 1, q + 1)]!,
        len = Math.hypot(qx - px, qy - py)
      if (len === 0 || !byEnd(x, y)) return close()
      const nx = (py - qy) / len,
        ny = (qx - px) / len,
        across = ACROSS.map((off) => atGrade(x + nx * off, y + ny * off)),
        low = Math.min(...across),
        top = Math.max(...across),
        under = Math.min(low, top - UNDER_TOP)
      if (top - low < STEP) return close()
      let open = false
      ways.within(x, y, ({ data: z }) => {
        open ||= Math.abs(z - under) < ONE_LEVEL
      })
      // Nor on a road at the step's foot, but where the ground over the step covers it.
      if (open || driven(x, y, under, nx, ny, top)) return close()
      const inside = across.indexOf(top) < ACROSS.length / 2 ? -INSIDE : INSIDE,
        at: Point = [x + nx * inside, y + ny * inside]
      // One level a piece, which all the ground at its foot meets, and along the edge, no chord across
      // its bend, where a body touching the wall would be over the step: else the next starts where it ends.
      const [fx, fy] = run[0] ?? at,
        chord = { ax: fx, ay: fy, bx: at[0], by: at[1] }
      if (
        run.length > PIECE / ALONG ||
        (run.length > 0 && Math.max(highest, low) - Math.min(level, under) > MEETS) ||
        run.some(([rx, ry]) => segmentDistance(chord, rx, ry) > BENT)
      ) {
        const last = run.at(-1)!
        close()
        run = [last]
      }
      run.push(at)
      way = [(qx - px) / len, (qy - py) / len]
      level = Math.min(level, under)
      highest = Math.max(highest, low)
    })
    close()
  }
  /** Both sides of `segs`, `o` m off them. */
  const sides = (segs: ReadonlyArray<Segment>, o: number) => {
    for (const { ax, ay, ux, uy, len } of segs)
      for (const side of [-o, o])
        wall(
          between(
            [ax - uy * side, ay + ux * side],
            [ax + ux * len - uy * side, ay + uy * len + ux * side],
            ALONG,
          ),
        )
  }
  /** Across the line at (x, y), square to (ux, uy), `o` m either way. */
  const across = (x: number, y: number, ux: number, uy: number, o: number) =>
    wall(between([x - uy * o, y + ux * o], [x + uy * o, y - ux * o], ALONG))
  // The edges of the surfaces round the ends, where the ground can step: a road's at grade, its
  // sides and round each vertex of it, and where it stops under a deck it meets (`underCut` in
  // src/sim/map/ground-buckets.ts): across its end square to it, square to the deck, and along the
  // deck's own sides.
  roads.forEach((r, i) => {
    if (r.tunnel === true) return
    const o = r.w / 2 + ROAD_PAD,
      whole = segmentsOf(lines[i]!, 0),
      segs = whole.filter(({ ax, ay, ux, uy, len }) => {
        const bx = ax + ux * len,
          by = ay + uy * len
        return near(
          ...grownBox([Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)], o),
        )
      })
    if (segs.length === 0) return
    sides(segs, o)
    const first = whole[0]!,
      last = whole.at(-1)!
    for (const [s, a] of [
      [first, 0],
      [last, last.len],
    ] as const)
      across(s.ax + s.ux * a, s.ay + s.uy * a, s.ux, s.uy, o + ROUND)
    if (isLifted(r)) return
    const n = Math.ceil((2 * Math.PI * o) / ALONG)
    for (const { ax, ay, ux, uy, len } of segs)
      for (const a of segs.at(-1) === last && ax === last.ax && ay === last.ay ? [0, len] : [0])
        wall(
          Array.from({ length: n + 1 }, (_, q) => [
            ax + ux * a + o * Ops.cos((2 * Math.PI * q) / n),
            ay + uy * a + o * Ops.sin((2 * Math.PI * q) / n),
          ]),
        )
  })
  return { walls, levels }
}
