/**
 * The checks the under-decks map tests run on every road bridge of a built map, with the map loaded (issue #87): a walker on the
 * ground under a deck, where there is room to stand, and a car, where there is room for the truck (`TALLEST`), never come up onto it,
 * heading toward the ground under it that reaches near its top (`deckClimbs`); and along each road meeting each of its ends, a
 * walker and a car meet no wall with a level on their way onto it (`deckEndsShut`); and a walker under a deck heading out past its
 * end is never lifted onto it, or onto a road there, in one step (`deckEndLifts`, issue #300). They read the decks' lines from the map joined
 * back from its tiles and walk the game's own lookups: `settleFooting` as `FindFooting` settles a body and `groundZ` as the physics sets a
 * car's wheels, `walkBy` and `moveCar` with the walls the body meets on its level.
 *
 * @module sim/__tests__/under-decks
 */
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import type { JoinedMap } from "../../tools/map-file.ts"
import { segIndex } from "../../tools/spatial-index.ts"
import { carClear, moveCar, standClear, walkBy, wallsAlong } from "../body.ts"
import { moveCircles, segDist2 } from "../collide.ts"
import { settleFooting } from "../footing.ts"
import { atGrade, footZ, groundZ, roadLevel } from "../map/ground.ts"
import {
  BORE_KERB,
  DECK_SLAB,
  footReach,
  isBored,
  isDrivable,
  isRoadClass,
  ROAD_LIFT,
  ONE_LEVEL,
  ROAD_PAD,
  vergeOf,
} from "../map/kinds.ts"
import { PERSON_HEIGHT, PERSON_RADIUS } from "../tuning.ts"
import { VEHICLES } from "../vehicles.ts"

/** How far apart the check reads the ground under a deck's slab, along and across it, m. */
const SAMPLE = 1
/** A walker's step, m: about what `FindFooting` sees it move in one step at a walk. */
const STEP = 0.05
/** Ground this near a deck's top (m) is where a walker under it would come up onto it: within the game's `ON_DECK` of it. */
const NEAR = 0.45
/** How far in from a deck's ends the ground near its top is, at least, m: nearer, a road or a path coming onto the deck there leads up to it (the issue's measure). */
const IN_FROM_ENDS = 4
/** A footing this near a deck's surface (m) is on it. */
const ON = 0.02

/** A road bridge as shipped: its index in the map's roads, its line, its surface over its profile and its walkers' reach, m. */
interface Deck {
  readonly index: number
  readonly name: string
  readonly cls: string
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly lift: number
  readonly half: number
  readonly reach: number
}

/** Every road bridge of `map`. */
const decksOf = (map: JoinedMap): Array<Deck> =>
  map.roads.flatMap((r, index) => {
    if (r.bridge !== true) return []
    const cls = isRoadClass(r.cls) ? r.cls : "path"
    return [
      {
        index,
        name: `${r.cls} bridge ${r.id}`,
        cls,
        pts: r.pts,
        z: r.z,
        lift: ROAD_LIFT[cls],
        half: r.w / 2,
        reach: footReach(cls, r.w, r.verge),
      },
    ]
  })

/** `deck`'s surface at the point of its line nearest (x, y), and whether (x, y) lies abeam of that point (not past an end). */
const surfaceOf = (deck: Deck, x: number, y: number) => {
  const { pts, z } = deck
  let best = Infinity,
    level = z[0]!,
    abeam = false
  for (let k = 0; k + 1 < z.length; k++) {
    const ax = pts[2 * k]!,
      ay = pts[2 * k + 1]!,
      bx = pts[2 * k + 2]!,
      by = pts[2 * k + 3]!
    const { d2, t } = segDist2(x, y, ax, ay, bx, by)
    if (d2 >= best) continue
    best = d2
    level = z[k]! + (z[k + 1]! - z[k]!) * t + deck.lift
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2,
      u = l2 > 0 ? ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2 : 0
    abeam = (k > 0 || u >= 0) && (k + 2 < z.length || u <= 1)
  }
  return { level, abeam, d: Math.sqrt(best) }
}

/** A point under `deck`'s slab: where, and its ground's room under the deck's top, m. */
interface Under {
  readonly x: number
  readonly y: number
  readonly ground: number
  readonly room: number
  /** How far along the deck from its nearer end, m. */
  readonly fromEnd: number
}

/**
 * The points under `deck`'s slab every SAMPLE m along and across each segment, by segment, row (along) and column (across), and
 * each one's ground at the terrain's level (`atGrade`).
 */
const underOf = (deck: Deck): Array<Array<Array<Under>>> => {
  const { pts, z } = deck,
    half = deck.half + DECK_SLAB.margin
  const lengths = z
      .slice(1)
      .map((_, k) => Ops.hypot(pts[2 * k + 2]! - pts[2 * k]!, pts[2 * k + 3]! - pts[2 * k + 1]!)),
    total = lengths.reduce((sum, l) => sum + l, 0)
  const out: Array<Array<Array<Under>>> = []
  for (let k = 0, s = 0; k + 1 < z.length; s += lengths[k]!, k++) {
    const ax = pts[2 * k]!,
      ay = pts[2 * k + 1]!,
      len = lengths[k]!
    if (len === 0) continue
    const ux = (pts[2 * k + 2]! - ax) / len,
      uy = (pts[2 * k + 3]! - ay) / len,
      along = Math.ceil(len / SAMPLE),
      across = Math.ceil((2 * half) / SAMPLE)
    const rows: Array<Array<Under>> = []
    for (let a = 0; a <= along; a++) {
      const d = (len * a) / along,
        top = z[k]! + ((z[k + 1]! - z[k]!) * d) / len + deck.lift
      const row: Array<Under> = []
      for (let c = 0; c <= across; c++) {
        const o = -half + (2 * half * c) / across,
          x = ax + ux * d - uy * o,
          y = ay + uy * d + ux * o,
          ground = atGrade(x, y)
        row.push({ x, y, ground, room: top - ground, fromEnd: Math.min(s + d, total - s - d) })
      }
      rows.push(row)
    }
    out.push(rows)
  }
  return out
}

/** Who comes up onto a deck from under it (`climbOf`): a walker or a car. */
interface Body {
  /** Its name in the check's lines. */
  readonly name: string
  /** Room for it under a deck: its underside (DECK_SLAB.depth under its top) this much over the ground, m under its top. */
  readonly room: number
  /** How far apart its steps are, m. */
  readonly step: number
  /** How far off a deck's line it is on the deck, m. */
  readonly reach: (deck: Deck) => number
  /** Whether it stands at `at` on the ground `z`, heading `angle`, clear of the walls it meets there. */
  readonly clear: (at: Vec2.Vec2, z: number, angle: number) => boolean
  /** It moves by `delta` from `at`, its ground `z`, heading `angle`, stopped by the walls it meets on its level. */
  readonly move: (
    at: Vec2.Vec2,
    z: number,
    angle: number,
    delta: Vec2.Vec2,
  ) => { readonly position: Vec2.Vec2; readonly blocked: boolean }
  /** Its ground at (x, y), nearest `near`: its footing settled there on foot (`settleFooting`), `groundZ` under a car's wheels. */
  readonly ground: (x: number, y: number, near: number) => number
}

/** A walker, PERSON_HEIGHT tall (`walkBy` with the walk walls). */
const WALKER: Body = {
  name: "a walker",
  room: DECK_SLAB.depth + PERSON_HEIGHT,
  step: STEP,
  reach: (deck) => deck.reach,
  clear: (at, z) => standClear(at, z),
  move: (at, z, _, delta) => walkBy(at, delta, PERSON_RADIUS, z),
  ground: settleFooting,
}

/** A Panda, under room for the truck, the drive walls' headroom (`TALLEST` in src/tools/deck-walls.ts; `moveCar` with the drive walls met on its wheels' level). */
const CAR: Body = {
  name: "a Panda",
  room: DECK_SLAB.depth + VEHICLES.truck.height,
  step: 0.1,
  reach: (deck) => deck.half + ROAD_PAD,
  clear: (at, z, angle) => carClear("panda", { ...at, angle }, z),
  move: (at, z, angle, delta) => {
    const walls = wallsAlong(
      "drive",
      at.x,
      at.y,
      delta.x,
      delta.y,
      VEHICLES.panda.length / 2 + 0.5,
      z,
    )
    return (
      moveCar("panda", { ...at, angle }, angle, delta, walls) ?? { position: at, blocked: true }
    )
  },
  ground: groundZ,
}

/**
 * Where `body` under `deck` comes up onto it: from each point under its slab with its room, on the ground (`onLifted` says where it
 * would stand on another deck instead), clear of the walls it meets there and next to a point with less room (its edge), it heads
 * straight toward the nearest point under the slab whose ground stands within NEAR of the deck's top and IN_FROM_ENDS or more from
 * its ends, a step at a time, keeping to its level, until it gets there, a wall it meets on its level stops it (sliding along one,
 * it would be on another way, round the wall), or it steps onto another deck (that deck's walls and ends are its own). It comes up
 * onto the deck where its ground turns to the deck's surface at a point abeam of the deck: past either end it is on the road
 * carrying on. The first such way, or undefined.
 */
const climbOf = (
  deck: Deck,
  body: Body,
  onLifted: (p: { readonly x: number; readonly y: number; readonly ground: number }) => boolean,
): string | undefined => {
  const under = underOf(deck)
  const targets = under.flat(2).filter((p) => p.room <= NEAR && p.fromEnd >= IN_FROM_ENDS)
  if (targets.length === 0) return undefined
  for (const rows of under)
    for (let a = 0; a < rows.length; a++)
      for (let c = 0; c < rows[a]!.length; c++) {
        const start = rows[a]![c]!
        if (start.room < body.room) continue
        let edge = false
        for (let da = -1; da <= 1; da++)
          for (let dc = -1; dc <= 1; dc++) {
            const n = rows[a + da]?.[c + dc]
            if (n !== undefined && n.room < body.room) edge = true
          }
        if (!edge || onLifted(start)) continue
        let target = targets[0]!
        for (const t of targets)
          if (Vec2.distanceSquared(t, start) < Vec2.distanceSquared(target, start)) target = t
        const angle = Ops.atan2(target.y - start.y, target.x - start.x)
        if (!body.clear(start, start.ground, angle)) continue
        let at: Vec2.Vec2 = start,
          ground = start.ground
        const steps = Math.ceil((2 * Vec2.distance(start, target)) / body.step)
        for (let s = 0; s < steps; s++) {
          const way = Vec2.subtract(target, at),
            d = Vec2.length(way)
          if (d < body.step) break
          const moved = body.move(at, ground, angle, Vec2.scale(way, body.step / d))
          at = moved.position
          ground = body.ground(at.x, at.y, ground)
          const on = surfaceOf(deck, at.x, at.y)
          // On another deck now, it goes along that one: its own walls and ends are its business.
          if (Math.abs(ground - on.level) >= ON && onLifted({ ...at, ground })) break
          if (on.abeam && on.d <= body.reach(deck) && Math.abs(ground - on.level) < ON)
            return `${deck.name}: ${body.name} ${start.room.toFixed(2)} m under its top at (${start.x.toFixed(2)}, ${start.y.toFixed(2)}) comes up onto it at (${at.x.toFixed(2)}, ${at.y.toFixed(2)}), ${ground.toFixed(2)} m, heading for (${target.x.toFixed(2)}, ${target.y.toFixed(2)})`
          // Stopped by a wall, it stays where it is: going round one is another way.
          if (moved.blocked) break
        }
      }
  return undefined
}

/**
 * Where a walker or a car under a road deck of `map` (the map loaded) comes up onto it from where there is room for it on the
 * ground (not on another deck or in a tunnel under it, out of the ground's reach): one line per deck and body (`climbOf`), a car
 * only under a drivable deck.
 */
export const deckClimbs = (map: JoinedMap): Array<string> => {
  // Every lifted road's segments out to its walkers' reach, with its surface along them.
  const lifted = segIndex<{ readonly za: number; readonly zb: number }>()
  for (const r of map.roads) {
    if (r.bridge !== true && r.tunnel !== true) continue
    const cls = isRoadClass(r.cls) ? r.cls : "path",
      reach = footReach(cls, r.w, r.verge)
    for (let k = 0; k + 1 < r.z.length; k++)
      lifted.add(r.pts[2 * k]!, r.pts[2 * k + 1]!, r.pts[2 * k + 2]!, r.pts[2 * k + 3]!, reach, {
        za: r.z[k]! + ROAD_LIFT[cls],
        zb: r.z[k + 1]! + ROAD_LIFT[cls],
      })
  }
  const onLifted = (p: { readonly x: number; readonly y: number; readonly ground: number }) => {
    let on = false
    lifted.within(p.x, p.y, ({ data: { za, zb } }, _, t) => {
      if (Math.abs(za + (zb - za) * t - p.ground) < ON) on = true
    })
    return on
  }
  return decksOf(map).flatMap((deck) =>
    (isDrivable(deck.cls) ? [WALKER, CAR] : [WALKER]).flatMap(
      (body) => climbOf(deck, body, onLifted) ?? [],
    ),
  )
}

/** A step this high or more lifts a walker, m (issue #300's measure). */
const LIFT = 1
/** The room a walk out past a deck's end starts with, m under the deck's top: over a person's height under its slab, and less than the walls under the decks are there for. */
const ROOM = [2.75, 8] as const
/** How far in from the deck's end those walks start, m, and how far apart; and their steps, m. */
const FROM = { near: 1.5, far: 14, every: 0.5 } as const
const PACE = 0.1
/** A pace each of eight ways, m: who crosses an edge at a slant takes more of a step than who walks square to it. */
const HEADINGS = Array.from({ length: 8 }, (_, k) =>
  Vec2.scale({ x: Ops.cos((k * Math.PI) / 4), y: Ops.sin((k * Math.PI) / 4) }, PACE),
)
/** Where across the deck those walks start, and where across it 1 m past its end they head, as shares of its half width: at every bridge, and, closer together and out past its verges, at the bridges a test names. */
const WALKS = {
  every: { across: [-1, -0.5, 0, 0.5, 1], toward: [-1, 0, 1] },
  named: {
    across: [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1],
    toward: Array.from({ length: 17 }, (_, k) => (k - 8) / 4),
  },
} as const
/** A footing this near a surface is on it, m: where several meet, a body stands on their blend, or on the ground under one it steps up to. */
const ONTO = 0.5
/** The most steps one takes: past the far start's distance, sliding along the walls. */
const PACES = 250

/**
 * Where a walker under a deck of `map` (the map loaded), on the open ground, is lifted LIFT m or more in one step onto the deck or
 * onto a road meeting its end: from every start under the deck by either end (FROM) clear of the walls, with ROOM over it, toward
 * three points 1 m past the end, one straight on and one off either edge of the carriageway, sliding along the walls it meets as in
 * the game (`walkBy`). A walker in a bore under the deck is left out: its walls are its own (bore-walls.ts). One line per deck end, its highest lift.
 * With `ids`, only at those bridges, on many more walks (WALKS).
 */
export const deckEndLifts = (map: JoinedMap, ids?: ReadonlyArray<number>): Array<string> => {
  const walks = ids === undefined ? WALKS.every : WALKS.named
  const vertices = new Map<string, Array<number>>()
  map.roads.forEach((r, i) => {
    if (r.bridge === true) return
    for (let k = 0; 2 * k < r.pts.length; k++) {
      const key = `${r.pts[2 * k]},${r.pts[2 * k + 1]}`
      vertices.set(key, [...(vertices.get(key) ?? []), i])
    }
  })
  const decks = decksOf(map).filter(
    ({ index }) => ids === undefined || ids.includes(map.roads[index]!.id),
  )
  return decks.flatMap((deck) =>
    ([0, deck.z.length - 1] as const).flatMap((end) => {
      const inward = alongFrom(deck.pts, end, end === 0 ? 1 : -1, FROM.far),
        origin = inward[0]!,
        meeting = vertices.get(`${deck.pts[2 * end]},${deck.pts[2 * end + 1]}`) ?? []
      /** The point `s` m in from the end along the deck and `off` m to its left there. */
      const under = (s: number, off: number): Vec2.Vec2 => {
        let left = s
        for (let k = 1; k < inward.length; k++) {
          const a = inward[k - 1]!,
            way = Vec2.subtract(inward[k]!, a),
            len = Vec2.length(way)
          if (len === 0 || (left > len && k + 1 < inward.length)) {
            left -= len
            continue
          }
          const u = Vec2.scale(way, 1 / len)
          return { x: a.x + u.x * left - u.y * off, y: a.y + u.y * left + u.x * off }
        }
        return origin
      }
      const length = inward.slice(1).reduce((sum, p, k) => sum + Vec2.distance(inward[k]!, p), 0),
        goals = walks.toward.map((side) => under(-1, side * deck.half))
      let highest = 0,
        line: string | undefined
      for (let s = FROM.near; s <= length; s += FROM.every)
        for (const across of walks.across) {
          const start = under(s, across * deck.half),
            from = atGrade(start.x, start.y),
            room = surfaceOf(deck, start.x, start.y).level - from
          if (room < ROOM[0] || room > ROOM[1] || !standClear(start, from)) continue
          for (const goal of goals) {
            let at = start,
              z = from
            for (let q = 0; q < PACES && Vec2.distance(at, goal) > PACE; q++) {
              const step = Vec2.scale(Vec2.subtract(goal, at), PACE / Vec2.distance(at, goal)),
                next = walkBy(at, step, PERSON_RADIUS, z).position,
                footing = settleFooting(next.x, next.y, z)
              const rise = footing - z
              if (rise >= LIFT) {
                const on = surfaceOf(deck, next.x, next.y),
                  open = Math.abs(z - atGrade(at.x, at.y)) < NEAR,
                  onto = [
                    ...(on.d <= deck.reach && Math.abs(on.level - footing) < ONTO ? ["it"] : []),
                    ...meeting.flatMap((i) => {
                      const { cls, id, w } = map.roads[i]!
                      return Math.abs((roadLevel(i, next.x, next.y) ?? NaN) - footing) < ONTO &&
                        offLine(map.roads[i]!.pts, next) <= w / 2 + ROAD_PAD
                        ? [`${cls} ${id}`]
                        : []
                    }),
                  ]
                if (open && onto.length > 0 && rise > highest) {
                  highest = rise
                  line = `${deck.name}: its ${end === 0 ? "first" : "last"} end, at (${origin.x.toFixed(1)}, ${origin.y.toFixed(1)}), a walker from (${start.x.toFixed(1)}, ${start.y.toFixed(1)}) is lifted ${rise.toFixed(2)} m onto ${onto[0]} at (${next.x.toFixed(1)}, ${next.y.toFixed(1)})`
                }
                break
              }
              if (Vec2.distance(next, at) < 0.002) break
              at = next
              z = footing
            }
          }
        }
      return line === undefined ? [] : [line]
    }),
  )
}

/** Whether `meeting`, a way at grade, is the approach of `deck`, a path's or steps' bridge: a path or steps itself. */
const approach = (deck: Deck, meeting: { readonly cls: string; readonly tunnel?: boolean }) =>
  (deck.cls === "path" || deck.cls === "steps") &&
  (meeting.cls === "path" || meeting.cls === "steps") &&
  meeting.tunnel !== true

/** How far along a road meeting a deck's end the walk and the drive onto it start, and how far onto the deck they run, m. */
const RUN_UP = 6
/** How far past a deck's end, along it, a verge walk onto it may run beside it, m: the build opens the walk walls round the end so far (`ONTO` in src/tools/deck-walls.ts). */
const BESIDE = 2
/**
 * A road turning onto a deck's end more than this (the cosine of 30°) is no drive onto it along the line: a Panda driven along it
 * turns in place at the end and swings its nose over the deck's parapet, where a driver steers round the corner (joints.map-test.ts
 * leaves such joints out alike). Track bridge 697036175 at Aulla turns 78° off its residential road.
 */
const TURN = Ops.cos(Math.PI / 6)

/** How far `p` lies off the flat line `pts`, m. */
const offLine = (pts: ReadonlyArray<number>, p: Vec2.Vec2): number => {
  let d2 = Infinity
  for (let k = 0; k + 3 < pts.length; k += 2)
    d2 = Math.min(d2, segDist2(p.x, p.y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!).d2)
  return Math.sqrt(d2)
}

/** The points of the flat line `pts` from its vertex `k` on, `toward` +1 or −1, as far as `most` m along it. */
const alongFrom = (
  pts: ReadonlyArray<number>,
  k: number,
  toward: 1 | -1,
  most: number,
): Array<Vec2.Vec2> => {
  const out: Array<Vec2.Vec2> = [{ x: pts[2 * k]!, y: pts[2 * k + 1]! }]
  let left = most
  for (let j = k + toward; left > 0 && j >= 0 && 2 * j < pts.length; j += toward) {
    const a = out.at(-1)!,
      b = { x: pts[2 * j]!, y: pts[2 * j + 1]! },
      d = Vec2.distance(a, b)
    out.push(d <= left ? b : Vec2.add(a, Vec2.scale(Vec2.subtract(b, a), left / d)))
    left -= d
  }
  return out
}

/** Points every STEP m or less along the polyline `path`. */
const stepsAlong = (path: ReadonlyArray<Vec2.Vec2>): Array<Vec2.Vec2> =>
  path.slice(1).flatMap((b, k) => {
    const a = path[k]!,
      n = Math.max(1, Math.ceil(Vec2.distance(a, b) / STEP))
    return Array.from({ length: n }, (_, q) =>
      Vec2.add(a, Vec2.scale(Vec2.subtract(b, a), (q + 1) / n)),
    )
  })

/** The polyline `path` moved `by[q]` m to its left (negative: to its right) at its point q, along the mean of its segments' normals there. */
const offsetPath = (path: ReadonlyArray<Vec2.Vec2>, by: (q: number) => number): Array<Vec2.Vec2> =>
  path.map((p, q) => {
    const a = path[Math.max(0, q - 1)]!,
      b = path[Math.min(path.length - 1, q + 1)]!,
      d = Vec2.distance(a, b) || 1
    return { x: p.x - ((b.y - a.y) / d) * by(q), y: p.y + ((b.x - a.x) / d) * by(q) }
  })

/**
 * How far off a road's centreline the check walks its verge, m: where its pedestrians do (`walkSide` in src/sim/route.ts), and in a
 * tunnel, where none do, 0.1 m clear of its bore walls.
 */
const sideOf = (road: JoinedMap["roads"][number]) => {
  const verge = road.verge ?? vergeOf(road.cls, road.w)
  return isBored(road) ? Math.min(verge, road.w / 2 + BORE_KERB - PERSON_RADIUS - 0.1) : verge
}

/**
 * Where the road at an end of a road deck of `map` (the map loaded) no longer leads onto it: along each road meeting the end (one
 * with a vertex there), from RUN_UP m back along it to RUN_UP m onto the deck, a walker (`walkBy`) on its centreline and on either
 * verge (`sideOf`: the road's, then the deck's) and, along a drivable road onto a drivable deck that
 * turns less than TURN onto it, a Panda (`moveCar`) on its centreline, that set out on the road's level and keep to their level
 * (`settleFooting`, `groundZ`), and that with nothing to stop them are on the
 * deck as they cross its end and still at the last, meet a wall with a level on their way: before the walls under the decks only
 * the parapets had one, and they line the deck. A road meeting the deck's end off its level (a profile at odds with the deck's)
 * leads onto it with no wall either, and is left out, but a path or steps at grade meeting a path's or steps' deck: it is that
 * deck's approach (src/tools/path-approaches.ts), and its walker on its centreline gets onto the deck. Before the approaches, the
 * sidewalk 1409723237 and the footway 1339933984 at Aulla met their bridges' ends 7.7 and 9.9 m under them, and their walkers
 * walked on under the decks.
 * One line per deck end.
 */
export const deckEndsShut = (map: JoinedMap): Array<string> => {
  const vertices = new Map<string, Array<readonly [number, number]>>()
  map.roads.forEach((r, i) => {
    for (let k = 0; 2 * k < r.pts.length; k++) {
      const key = `${r.pts[2 * k]},${r.pts[2 * k + 1]}`
      vertices.set(key, [...(vertices.get(key) ?? []), [i, k]])
    }
  })
  return decksOf(map).flatMap((deck) => {
    const n = deck.z.length
    return ([0, n - 1] as const).flatMap((end) => {
      const onto = alongFrom(deck.pts, end, end === 0 ? 1 : -1, RUN_UP)
      const at = `${deck.pts[2 * end]},${deck.pts[2 * end + 1]}`
      const where = `${deck.name}: its ${end === 0 ? "first" : "last"} end, at (${onto[0]!.x.toFixed(1)}, ${onto[0]!.y.toFixed(1)}),`
      const onDeck = (p: Vec2.Vec2, z: number) => Math.abs(surfaceOf(deck, p.x, p.y).level - z) < ON
      // The deck's top at its end, and the way into it from there.
      const top = surfaceOf(deck, onto[0]!.x, onto[0]!.y).level,
        inward = Vec2.normalizeOr(Vec2.subtract(onto[1]!, onto[0]!), Vec2.zero)
      for (const [road, k] of vertices.get(at) ?? []) {
        if (road === deck.index) continue
        const meeting = map.roads[road]!,
          { pts, cls } = meeting
        for (const toward of [1, -1] as const) {
          if (2 * (k + toward) < 0 || 2 * (k + toward) >= pts.length) continue
          const back = alongFrom(pts, k, toward, RUN_UP).reverse(),
            centre = [...back, ...onto.slice(1)],
            // The walk and the drive set out on the road's own level, not the highest there: the SP20 (172810305) runs onto
            // its bridge 310074429 from under the A15's deck, whose parapet the drive met, set out on the deck.
            start = roadLevel(road, back[0]!.x, back[0]!.y)
          // On foot, on the centreline and either verge, where nothing stops the walker on its way and it is on the deck at its end.
          for (const [verge, on] of [
            [0, "its centreline"],
            [1, "its left verge"],
            [-1, "its right verge"],
          ] as const) {
            const path = offsetPath(centre, (q) =>
                q < back.length ? verge * sideOf(meeting) : verge * sideOf(map.roads[deck.index]!),
              ),
              steps = stepsAlong(path),
              from = path[0]!,
              // The step that crosses onto the deck's end.
              across = stepsAlong(path.slice(0, back.length)).length
            let free = footZ(from.x, from.y, start),
              onto0 = false,
              off0 = 0,
              lifted = 0,
              lowest = free,
              beside = -Infinity
            steps.forEach((p, q) => {
              const was = free
              free = settleFooting(p.x, p.y, free)
              lifted = Math.max(
                lifted,
                free - was,
                ...HEADINGS.map(({ x, y }) => settleFooting(p.x + x, p.y + y, free) - free),
              )
              if (q === across) {
                onto0 = onDeck(p, free)
                off0 = Math.abs(surfaceOf(deck, p.x, p.y).level - free)
              }
              if (q >= across) return
              lowest = Math.min(lowest, free)
              beside = Math.max(beside, Vec2.dot(Vec2.subtract(p, onto[0]!), inward))
            })
            const last = steps.at(-1)!
            if (!onto0 || !onDeck(last, free)) {
              // An approach's walker stands on the deck's level as it crosses its end and at the last
              // (a road's deck beside a sidewalk's bridge may hold it, a few centimetres higher).
              const offLast = Math.abs(surfaceOf(deck, last.x, last.y).level - free)
              if (verge === 0 && approach(deck, meeting) && Math.max(off0, offLast) >= ONE_LEVEL)
                return [
                  `${where} a walker along ${meeting.cls} ${meeting.id}, its approach, never gets onto it: ${free.toFixed(2)} m at its last`,
                ]
              continue
            }
            // A verge dipping ONE_LEVEL under the deck's end on its way (a ditch), running beside the deck more than BESIDE m
            // past its end (a road turning back along it), or lifting its walker LIFT in a pace any way off it (issue #300), is
            // no way onto it at its end: the walls under the deck and round its end meet its walkers as they meet anyone under or
            // beside the deck.
            if (verge !== 0 && (top - lowest >= ONE_LEVEL || beside > BESIDE || lifted >= LIFT))
              continue
            let p: Vec2.Vec2 = from,
              footing = footZ(from.x, from.y, start)
            for (const q of steps) {
              const step = Vec2.subtract(q, p)
              const walls = wallsAlong(
                "walk",
                p.x,
                p.y,
                step.x,
                step.y,
                PERSON_RADIUS + 0.5,
                footing,
              )
              const moved = moveCircles(
                p,
                [Vec2.zero],
                step,
                PERSON_RADIUS,
                walls.filter((w) => w.level !== undefined),
              )
              if (moved.blocked)
                return [
                  `${where} a walker along ${meeting.cls} ${meeting.id}, on ${on}, meets a wall at (${p.x.toFixed(1)}, ${p.y.toFixed(1)}), ${footing.toFixed(2)} m`,
                ]
              p = moved.position
              footing = settleFooting(p.x, p.y, footing)
            }
          }
          if (!isDrivable(deck.cls) || !isDrivable(cls)) continue
          const last = back.at(-1)!,
            heading = Vec2.normalizeOr(Vec2.subtract(last, back.at(-2) ?? last), Vec2.zero)
          if (Vec2.dot(heading, inward) < TURN) continue
          // By car, on the centreline, likewise.
          const steps = stepsAlong(centre),
            from = centre[0]!,
            across = stepsAlong(back).length
          let wheelsFree = groundZ(from.x, from.y, start),
            wheelsOnto = false
          steps.forEach((p, q) => {
            wheelsFree = groundZ(p.x, p.y, wheelsFree)
            if (q === across) wheelsOnto = onDeck(p, wheelsFree)
          })
          if (!wheelsOnto || !onDeck(steps.at(-1)!, wheelsFree)) continue
          let pose = { ...from, angle: 0 },
            wheels = groundZ(from.x, from.y, start)
          for (const q of steps) {
            const step = Vec2.subtract(q, pose),
              angle = Ops.atan2(step.y, step.x)
            const walls = wallsAlong(
              "drive",
              pose.x,
              pose.y,
              step.x,
              step.y,
              VEHICLES.panda.length / 2 + 0.5,
              wheels,
            )
            const moved = moveCar(
              "panda",
              { ...pose, angle },
              angle,
              step,
              walls.filter((w) => w.level !== undefined),
            )
            if (moved === undefined || moved.blocked)
              return [
                `${where} a Panda along ${meeting.cls} ${meeting.id} meets a wall at (${pose.x.toFixed(1)}, ${pose.y.toFixed(1)}), its wheels at ${wheels.toFixed(2)} m`,
              ]
            pose = { ...moved.position, angle }
            wheels = groundZ(pose.x, pose.y, wheels)
          }
        }
      }
      return []
    })
  })
}
