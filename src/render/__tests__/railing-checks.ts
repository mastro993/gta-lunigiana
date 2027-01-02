// The checks railings.test.ts (the bridges at a few places) and railings.map-test.ts and railings-cesena.map-test.ts (every
// bridge of a map) share: a railing stands along the whole edge of a bridge cars can drive on, but where the carriageway of a
// road on its level lies across it.
import assert from "node:assert/strict"
import { test } from "node:test"

import { wallsOf } from "../../sim/map/__tests__/wall-kinds.ts"
import type { Layer } from "../../sim/map/format/tile-file.ts"
import { ROAD_LIFT } from "../../sim/map/ground.ts"
import { MAP, type Road, roadClassOf } from "../../sim/map/index.ts"
import { isDrivable, ONE_LEVEL } from "../../sim/map/kinds.ts"
import { eachTile } from "../../sim/map/tiles.ts"
import { segIndex } from "../../tools/spatial-index.ts"
import { type Box, emptySink, type Triangles } from "../geometry.ts"
import { yOf, zOf } from "../ground.ts"
import { bridgeHex, deck, roadPieces } from "../lines.ts"
import { RAILING, THICK } from "../railings.ts"
import { wholeVectors } from "./chunk-cut.ts"

/** A railing as drawn: a box's middle line, m, its ends' heights the deck's top under them, m a.s.l., and the deck's segment it stands on. */
interface Drawn {
  readonly ax: number
  readonly ay: number
  readonly az: number
  readonly bx: number
  readonly by: number
  readonly bz: number
  readonly k: number
}

/** A railing's height over its deck's top, m, as `bridge` in lines.ts draws it. */
const TALL = 0.8
/** Numbers in `Triangles.position` for a `prism`: six faces of two triangles. */
const BOX = 6 * 2 * 9

/** The solid layer of `road`'s deck as the game draws it. */
export const deckDrawn = (road: Road): Triangles => {
  const sink = emptySink()
  roadPieces(road)[1]!.draw(() => sink, 0, road.z.length - 2)
  return sink.solid
}

/** The same with both its railings whole, whatever joins it. */
export const deckWhole = (road: Road): Triangles => {
  const sink = emptySink()
  deck(
    road.pts,
    (k) => yOf(road.z[k]!) + ROAD_LIFT[roadClassOf(road)],
    road.w,
    bridgeHex(road),
  ).draw(() => sink, 0, road.z.length - 2)
  return sink.solid
}

/** The railings in a deck's solid layer: each segment's slab is a box, then each railing on it, from its top face. */
export const railingsIn = ({ position: p }: Triangles): Array<Drawn> => {
  const out: Array<Drawn> = []
  let k = -1
  for (let b = 0; b < p.length; b += BOX) {
    // The top face's corners: its first triangle's, and the last of its second. The first and last share an end of the box.
    const at = (v: number) => [p[b + 3 * v]!, p[b + 3 * v + 1]!, p[b + 3 * v + 2]!] as const,
      [a0, b0, b1, a1] = [at(0), at(1), at(2), at(5)]
    if (Math.abs(Math.hypot(a1[0] - a0[0], a1[2] - a0[2]) - THICK) > 1e-6) {
      k++
      continue
    }
    out.push({
      ax: (a0[0] + a1[0]) / 2,
      ay: -(a0[2] + a1[2]) / 2,
      az: zOf(a0[1]) - TALL,
      bx: (b0[0] + b1[0]) / 2,
      by: -(b0[2] + b1[2]) / 2,
      bz: zOf(b0[1]) - TALL,
      k,
    })
  }
  return out
}

/** The walls that stop cars, with their levels, in the tiles under a box: twice where two tiles hold one. */
export const driveWalls = ([minX, minY, maxX, maxY]: Box): {
  readonly walls: ReadonlyArray<number>
  readonly levels: ReadonlyArray<number>
} => {
  const walls: Array<number> = [],
    levels: Array<number> = []
  eachTile(minX, minY, maxX, maxY, ({ data }) => {
    const found = wallsOf(data.walls, "drive")
    for (const v of found.walls) walls.push(v)
    for (const v of found.levels) levels.push(v)
  })
  return { walls, levels }
}

/** The bridges of `roads` cars can drive on. */
export const railedBridges = ({ items }: Layer<Road>): Array<Road> =>
  items.filter((r) => r.bridge === true && isDrivable(roadClassOf(r)))

/** How far apart the railings are read, m. */
const STEP = 0.25
/** A railing or a wall this near a point of a deck's railing line stands there, m: the map rounds its walls' ends to 0.1 m. */
const NEAR = 0.3
/** A railing ends up to this far short of a carriageway, m: half its thickness and the longest stub left out. */
const SHORT = 0.7
/** The map's wall reaches up to this far into a carriageway, m: the build opens it at samples 0.25 m apart, and rounds them. */
const INTO = 0.5
/** A road is on a deck's level, where it opens a railing, within this of the deck's top, m, give or take `MARGIN`: a railing starts where the road's profile leaves it. */
const LEVEL = 1
const MARGIN = 0.05

/** A carriageway's segment: its road's index among the roads read, and its place along it. */
interface Way {
  readonly n: number
  readonly k: number
}

/** The segments of `roads`, each found within `by` m of its carriageway's edge. */
const waysOf = ({ items }: Layer<Road>, by: number) => {
  const ways = segIndex<Way>()
  for (const [n, { pts, z, w }] of items.entries())
    for (let k = 0; k + 1 < z.length; k++)
      ways.add(pts[2 * k]!, pts[2 * k + 1]!, pts[2 * k + 2]!, pts[2 * k + 3]!, w / 2 + by, { n, k })
  return ways
}

/** The profile of `road`'s segment `k` with its surface's lift, m a.s.l., at the point `t` of the way along it. */
const levelOf = (road: Road, k: number, t: number): number =>
  road.z[k]! + (road.z[k + 1]! - road.z[k]!) * t + ROAD_LIFT[roadClassOf(road)]

/** Each road's vertices, as strings. */
const verticesOf = ({ pts, z }: Road): ReadonlySet<string> =>
  new Set(z.map((_, n) => `${pts[2 * n]},${pts[2 * n + 1]}`))

/** Which way segment `k` of a road runs, radians. */
const wayOf = ({ pts }: Road, k: number): number =>
  Math.atan2(pts[2 * k + 3]! - pts[2 * k + 1]!, pts[2 * k + 2]! - pts[2 * k]!)

/**
 * How far in from the edge of `road`'s carriageway along its segment `k`, as drawn, (x, y) lies, m, or less than 0 off it: the
 * carriageway is square at the segment's ends, and fills the outside of the bend to the next one.
 */
const depthIn = (road: Road, k: number, x: number, y: number): number => {
  const { pts, z, w } = road,
    /** How far along segment `n` the point lies, past its end, and off its line, m. */
    on = (n: number) => {
      const ax = pts[2 * n]!,
        ay = pts[2 * n + 1]!,
        dx = pts[2 * n + 2]! - ax,
        dy = pts[2 * n + 3]! - ay,
        l = Math.hypot(dx, dy),
        along = ((x - ax) * dx + (y - ay) * dy) / l
      return { along, past: along - l, off: Math.abs((y - ay) * dx - (x - ax) * dy) / l }
    },
    { along, past, off } = on(k)
  if (along < 0) return -1
  if (past < 0) return Math.min(along, -past, w / 2 - off)
  if (k + 2 >= z.length) return -1
  const next = on(k + 1)
  return next.along < 0 ? w / 2 - Math.max(off, next.off) : -1
}

/** Whether `road`'s segment `k` only runs alongside `bridge`'s segment `j`: under 15° off its way, its road sharing no vertex with the deck. */
const isAlongside = (bridge: Road, j: number, road: Road, k: number): boolean => {
  const turn = Math.abs(wayOf(bridge, j) - wayOf(road, k)) % Math.PI
  return (
    Math.min(turn, Math.PI - turn) < Math.PI / 12 &&
    verticesOf(bridge).isDisjointFrom(verticesOf(road))
  )
}

/** A railing of `bridge` that stands on the carriageway of `road` on its level. */
interface Crossing {
  readonly bridge: Road
  readonly road: Road
  /** The road only runs alongside the deck there (`isAlongside`). */
  readonly alongside: boolean
  /** How much of the railing stands on it, m. */
  length: number
  /** The farthest it stands in from the carriageway's edge, m, and where. */
  depth: number
  at: string
}

/**
 * Every railing of `bridges` that stands on the carriageway of one of `roads` on its level, as drawn (`depthIn`); `drawn` gives a bridge's deck, the game's unless given.
 */
export const crossings = (
  roads: Layer<Road>,
  bridges: ReadonlyArray<Road> = railedBridges(roads),
  drawn: (road: Road) => Triangles = deckDrawn,
): Array<Crossing> => {
  const ways = waysOf(roads, 0),
    { items } = roads,
    out: Array<Crossing> = []
  for (const bridge of bridges) {
    const found = new Map<string, Crossing>()
    for (const { ax, ay, az, bx, by, bz, k: on } of railingsIn(drawn(bridge))) {
      const len = Math.hypot(bx - ax, by - ay),
        steps = Math.max(1, Math.ceil(len / STEP)),
        [ux, uy] = [(bx - ax) / len, (by - ay) / len]
      for (let s = 0; s <= steps; s++) {
        const t = s / steps,
          z = az + (bz - az) * t,
          here = new Set<Crossing>()
        // Both faces and the middle, a centimetre in.
        for (const o of [-THICK / 2 + 0.01, 0, THICK / 2 - 0.01]) {
          const x = ax + (bx - ax) * t - uy * o,
            y = ay + (by - ay) * t + ux * o
          ways.within(x, y, ({ data: { n, k } }, _, u) => {
            const road = items[n]!,
              depth = depthIn(road, k, x, y)
            if (depth < 0.01) return
            if (Math.abs(levelOf(road, k, u) - z) >= LEVEL - MARGIN) return
            const alongside = isAlongside(bridge, on, road, k),
              key = `${n} ${alongside}`
            let c = found.get(key)
            if (c === undefined)
              found.set(key, (c = { bridge, road, alongside, length: 0, depth: 0, at: "" }))
            here.add(c)
            if (depth > c.depth) [c.depth, c.at] = [depth, `(${x.toFixed(1)}, ${y.toFixed(1)})`]
          })
        }
        for (const c of here) c.length += len / (steps + 1)
      }
    }
    out.push(...found.values())
  }
  return out
}

/** A crossing as a fault or a note reads: the two roads, how much of the railing stands there and where. */
export const told = ({ bridge, road, length, depth, at }: Crossing): string =>
  `bridge ${bridge.id} over road ${road.id}: ${length.toFixed(1)} m, up to ${depth.toFixed(1)} m in, at ${at}`

/**
 * Where one of `bridges` has no railing and should: no carriageway on its level, but one that only runs alongside, lies within
 * `SHORT` of its railing's line there, or one of the map's `walls` for the cars stands there on its level, farther than `INTO`
 * inside that carriageway. One line per bridge, at the first place.
 */
export const unrailed = (
  roads: Layer<Road>,
  { walls, levels }: ReturnType<typeof driveWalls>,
  bridges: ReadonlyArray<Road> = railedBridges(roads),
): Array<string> => {
  const ways = waysOf(roads, SHORT),
    stops = segIndex<number>(),
    { items } = roads,
    index = new Map(items.map((r, n) => [r, n]))
  for (const [w, level] of levels.entries())
    stops.add(walls[4 * w]!, walls[4 * w + 1]!, walls[4 * w + 2]!, walls[4 * w + 3]!, NEAR, level)
  return bridges.flatMap((bridge) => {
    const rails = segIndex<null>(),
      { pts, z, w, id } = bridge,
      me = index.get(bridge)!
    for (const { ax, ay, bx, by } of railingsIn(deckDrawn(bridge)))
      rails.add(ax, ay, bx, by, NEAR, null)
    for (let k = 0; k + 1 < z.length; k++) {
      const [ax, ay, bx, by] = [pts[2 * k]!, pts[2 * k + 1]!, pts[2 * k + 2]!, pts[2 * k + 3]!],
        len = Math.hypot(bx - ax, by - ay),
        steps = Math.ceil(len / STEP)
      for (const side of [-1, 1])
        for (let s = 0; s <= steps; s++) {
          const o = (side * (w / 2 + RAILING)) / len,
            x = ax + ((bx - ax) * s) / steps - (by - ay) * o,
            y = ay + ((by - ay) * s) / steps + (bx - ax) * o
          let railed = false,
            walled = false,
            // How far inside a carriageway on the deck's level the place lies, m.
            inside = -Infinity
          rails.within(x, y, () => void (railed = true))
          if (railed) continue
          const top = levelOf(bridge, k, s / steps),
            here = `at (${x.toFixed(1)}, ${y.toFixed(1)})`
          ways.within(x, y, ({ data: { n, k: j } }, d2, u) => {
            const road = items[n]!
            if (n === me && j === k) return
            if (Math.abs(levelOf(road, j, u) - top) >= LEVEL + MARGIN) return
            if (!isAlongside(bridge, k, road, j))
              inside = Math.max(inside, road.w / 2 - Math.sqrt(d2))
          })
          if (inside === -Infinity) return [`bridge ${id}: no railing, and no road there, ${here}`]
          stops.within(x, y, ({ data }) => void (walled ||= Math.abs(data - top) < ONE_LEVEL))
          if (walled && inside > INTO) return [`bridge ${id}: no railing by the map's wall ${here}`]
        }
    }
    return []
  })
}

/** A railing left standing longer than this on the carriageway of a road that is no bridge is named in the map tests, m. */
const NAMED = 5

/**
 * The map tests: every bridge of the map cars can drive on. `beside` names what the rule leaves standing where no second deck
 * runs alongside: each railing over `NAMED` m long on the carriageway of a road that is no bridge, as `bridge/road`.
 */
export const checkEveryBridge = (beside: ReadonlyArray<string>): void => {
  const { roads } = wholeVectors(),
    { minX, minY, maxX, maxY } = MAP.bounds,
    left = crossings(roads)
  test("railings: none of a bridge cars can drive on stands on the carriageway of a road on its level, but one that only runs alongside", () => {
    assert.ok(railedBridges(roads).length > 0, "the map has bridges")
    assert.deepEqual(left.filter((c) => !c.alongside).map(told), [])
  })
  test("railings: one opens only where the carriageway of a road on its level reaches it, and never by a wall the map stands for the cars", () => {
    assert.deepEqual(unrailed(roads, driveWalls([minX, minY, maxX, maxY])), [])
  })
  test("railings: one left on the carriageway of a road alongside stands between two decks, or is named here", (t) => {
    const alongside = left.filter((c) => c.alongside),
      others = alongside.filter((c) => c.road.bridge !== true),
      metres = (of: ReadonlyArray<Crossing>) => of.reduce((sum, c) => sum + c.length, 0).toFixed(0)
    const long = alongside.filter((c) => c.length > NAMED || c.road.bridge !== true)
    t.diagnostic(
      `${metres(alongside)} m in all, ${metres(others)} m of it on ${others.length} roads that are no bridge; over ${NAMED} m, or on those:\n${long.map(told).join("\n")}`,
    )
    assert.deepEqual(
      others
        .filter((c) => c.length > NAMED)
        .map((c) => `${c.bridge.id}/${c.road.id}`)
        .toSorted(),
      beside.toSorted(),
    )
  })
}
