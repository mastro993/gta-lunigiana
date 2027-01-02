/**
 * The water at a point: which reach of which river or stream is there, or which lake, how high its
 * surface stands at the discharge the catchment gives, and how fast and which way it flows. A reach
 * holds water out to its gravel bed's half-width (`Water.bed`; a narrow stream's 3 m), where the map
 * build carves its bank; across that the surface is level, downstream it runs from the depth and
 * speed of `channelOf` between its two vertices. A river polygon (`Area.waters`) widens its
 * waterways' beds to its outline: anywhere in it the water is that of the nearest reach of its own
 * waterways where they run in it. A lake and the sea (`Area.level`) stand still at their level, the
 * way out toward the nearest of their banks (src/sim/water/banks.ts); no river stands under the
 * sea's (`SEA_LEVEL`), which holds it up at its mouth. The current runs down the reach, slower
 * where the water is shallower (Manning's speed with depth, `DEPTH_SPEED`); it is zero where the
 * water meets the bank, and in a lake or the sea. The water comes from the tile holding the point
 * (`placeAt`), which holds every river whose bed reaches it, every water area over it, and each of
 * those areas' waterways (src/tools/tile-vectors.ts).
 *
 * @module water/rivers
 */
import { Ops } from "@typeonce/ritmo-math"

import { walkBy } from "../body.ts"
import type { Breach } from "../breaches.ts"
import { segD2, segDist2 } from "../collide.ts"
import { addToBuckets, bucketItems, emptyBuckets } from "../map/buckets.ts"
import { finished } from "../map/format/sections.ts"
import type { Layer } from "../map/format/tile-file.ts"
import { atGrade, boreAt, deckNear } from "../map/ground.ts"
import { type Area, isWaterArea, type Water } from "../map/index.ts"
import { IN_POLYGON, ONE_LEVEL, reachOf } from "../map/kinds.ts"
import type { Rings } from "../map/outline.ts"
import { derivedInSteps } from "../map/stepped.ts"
import {
  eachTile,
  type Place,
  placeAt,
  placeRegion,
  type Region,
  residentTile,
  residentTiles,
} from "../map/tiles.ts"
import { coastOf, edgesOf, shoreward } from "./banks.ts"
import { channelOf, SEA_LEVEL, SPEED, STAGE } from "./channel.ts"
import { bandedSpans, holds } from "./spans.ts"

/** One straight reach between two vertices of a water piece, with what its two ends carry. */
interface Reach {
  /** The piece's index in the whole map's water. */
  readonly piece: number
  readonly ax: number
  readonly ay: number
  readonly bx: number
  readonly by: number
  /** Unit vector downstream. */
  readonly ux: number
  readonly uy: number
  /** How far across (m) it holds water: the bed's half-width. */
  readonly reach: number
  readonly bedA: number
  readonly bedB: number
  readonly stageA: number
  readonly stageB: number
  readonly speedA: number
  readonly speedB: number
}

/** A water area's surface at a point whatever the flow: the bed, how far it rises per unit stage, and its flow (a unit vector downstream and the mean speed per unit), as a river's ribbon carries them. */
interface PoolSurface {
  readonly bed: number
  readonly stage: number
  readonly ux: number
  readonly uy: number
  readonly speed: number
}

/** A lake, a sea piece or a river polygon: its index in the whole map's areas, its kind, its rings, and still water's level or the reaches of its waterways. */
interface Pool {
  readonly id: number
  readonly kind: "river" | "lake" | "sea"
  readonly rings: Rings
  /** The box of its outer ring: minX, minY, maxX, maxY. */
  readonly box: readonly [number, number, number, number]
  /** Still water's level, m a.s.l. */
  readonly level?: number
  /** Still water's banks, the edges it heads for the nearest of, flat (ax, ay, ex, ey) each (`poolsOf`); none for a river polygon. */
  readonly banks: ReadonlyArray<number>
  /** A river polygon's reaches inside it (`insideOf`), by piece then vertex, when it has no `level`. */
  readonly reaches: ReadonlyArray<Reach>
  /** The nearest of `reaches` to (x, y), however far (`nearestIn`). */
  readonly nearest: (x: number, y: number) => Nearest
  /** Its surface at (x, y) whatever the flow: its level, or its nearest waterway's bed, stage and flow there. */
  readonly surface: (x: number, y: number) => PoolSurface
}

/** Speed grows with depth as Jarrett's Manning does (R^0.83): the shallows at the edge flow slower than the middle. */
const DEPTH_SPEED = 2 / 3 + 0.16
/** At most this many times the mean depth counts toward the speed (a pothole is no faster). */
const DEEPEST = 1.5
/** Bucket side of the reaches' broad phase, m. */
const CELL = 32

/**
 * The water where a body stands: its depth there (m), the surface's height (m a.s.l.), the current (m/s, world frame), and the
 * way across to the nearer bank (a unit vector, square to the reach; toward the nearest shore in a lake, the nearest coast in
 * the sea).
 */
export interface WaterHere {
  readonly depth: number
  readonly level: number
  readonly vx: number
  readonly vy: number
  readonly bankX: number
  readonly bankY: number
}

/** The nearest of some reaches to a point, and where along it. */
interface Nearest {
  readonly reach: Reach
  readonly t: number
}

/** Where along which reach a point's water comes from (none: still water's), and the water area it lies in. */
interface Hit {
  readonly reach: Reach | undefined
  readonly t: number
  readonly pool: Pool | undefined
}

/** `items` as a layer, each its own index: the whole map's lists, as a test hands them. */
const whole = <T>(items: ReadonlyArray<T> | Layer<T>): Layer<T> =>
  "ids" in items ? items : { ids: items.map((_, k) => k), items }

/** The nearest reach of `own` (by piece then vertex) to (x, y), however far, and where along it: the first on a tie. */
export const nearestOf = (own: ReadonlyArray<Reach>, x: number, y: number): Nearest => {
  let best = own[0]!,
    bestD2 = Number.MAX_VALUE,
    bestT = 0
  for (const r of own) {
    const { d2, t } = segDist2(x, y, r.ax, r.ay, r.bx, r.by)
    if (d2 < bestD2) [best, bestD2, bestT] = [r, d2, t]
  }
  return { reach: best, t: bestT }
}

/**
 * How much farther than the nearest from the middle of a `CELL` square a reach can lie and still be
 * the nearest to a point of the square, m: twice the half diagonal such a point lies off the
 * middle, and a millimetre for the rounding.
 */
const CELL_SPAN = CELL * Math.SQRT2 + 1e-3

/**
 * `nearestOf` over `own` for any point, the same answer to the bit: it asks only the reaches that can
 * be the nearest to a point of the point's `CELL` square, in their order, gathered by one walk over
 * them all on the square's first lookup. The Magra's polygon has 2,302 reaches, a square a few.
 */
const nearestIn = (own: ReadonlyArray<Reach>) => {
  const squares = emptyBuckets<Reach>(CELL)
  return (x: number, y: number): Nearest => {
    const cx = Math.floor(x / CELL),
      cy = Math.floor(y / CELL)
    let near = bucketItems(squares, cx, cy)
    if (near.length === 0) {
      const mx = (cx + 0.5) * CELL,
        my = (cy + 0.5) * CELL,
        off2 = new Float64Array(own.length)
      let least = Infinity
      // A plain loop: a `least` a callback writes is allocated anew at each write.
      for (let k = 0; k < own.length; k++) {
        const r = own[k]!,
          d2 = segD2(mx, my, r.ax, r.ay, r.bx, r.by)
        off2[k] = d2
        if (d2 < least) least = d2
      }
      const far2 = (Math.sqrt(least) + CELL_SPAN) ** 2
      own.forEach((r, k) => {
        if (off2[k]! <= far2) addToBuckets(squares, r, mx, my, mx, my)
      })
      near = bucketItems(squares, cx, cy)
    }
    return nearestOf(near, x, y)
  }
}

/** Reaches handled between two pauses while a place's water is worked out (`waterSteps`). */
const STEP_REACHES = 256

/** The reaches of `w`'s pieces, by piece then vertex (a zero-length one holds none). */
const reachesOf = function* (w: Layer<Water>): Generator<void, Array<Reach>> {
  const out: Array<Reach> = []
  let paused = 0
  for (const [k, piece] of w.items.entries()) {
    const ch = channelOf(piece),
      { pts } = piece
    for (let i = 0; i + 1 < pts.length / 2; i++) {
      const ax = pts[2 * i]!,
        ay = pts[2 * i + 1]!,
        bx = pts[2 * i + 2]!,
        by = pts[2 * i + 3]!,
        length = Ops.hypot(bx - ax, by - ay)
      if (length <= 0) continue
      out.push({
        piece: w.ids[k]!,
        ax,
        ay,
        bx,
        by,
        ux: (bx - ax) / length,
        uy: (by - ay) / length,
        reach: reachOf(piece),
        bedA: ch.bed[i]!,
        bedB: ch.bed[i + 1]!,
        stageA: ch.stage[i]!,
        stageB: ch.stage[i + 1]!,
        speedA: ch.speed[i]!,
        speedB: ch.speed[i + 1]!,
      })
    }
    if (out.length - paused >= STEP_REACHES) {
      paused = out.length
      yield
    }
  }
  return out
}

/**
 * The parts of `reaches` inside `rings`, each cut where it crosses their edges (`bandedSpans`), its
 * bed, stage and speed read at its new ends, in their order; all of `reaches` where none lies
 * inside. A river polygon's water is its waterways' where they run in it, as the map build carves
 * it (`nearestOn` in src/tools/water-areas.ts): a ditch on the terrace beside the Magra's polygon on the
 * plain (1070845492), its nearest waterway 259 m off, held it 7.3 m over the Magra at (−15744, −4608).
 */
const insideOf = function* (
  reaches: ReadonlyArray<Reach>,
  rings: ReadonlyArray<ReadonlyArray<number>>,
): Generator<void, Array<Reach>> {
  const spans = bandedSpans(rings, IN_POLYGON),
    at = (a: number, b: number, t: number) => a + (b - a) * t
  const out: Array<Reach> = []
  for (const [n, r] of reaches.entries()) {
    if (n % STEP_REACHES === STEP_REACHES - 1) yield
    for (const [t0, t1] of spans(r.ax, r.ay, r.bx, r.by))
      out.push(
        t0 === 0 && t1 === 1
          ? r
          : {
              ...r,
              ax: at(r.ax, r.bx, t0),
              ay: at(r.ay, r.by, t0),
              bx: at(r.ax, r.bx, t1),
              by: at(r.ay, r.by, t1),
              bedA: at(r.bedA, r.bedB, t0),
              bedB: at(r.bedA, r.bedB, t1),
              stageA: at(r.stageA, r.stageB, t0),
              stageB: at(r.stageA, r.stageB, t1),
              speedA: at(r.speedA, r.speedB, t0),
              speedB: at(r.speedA, r.speedB, t1),
            },
      )
  }
  return out.length > 0 ? out : [...reaches]
}

/** The surface along `reach`, at `t` from its start (0) to its end (1): the drawn water's too (`render/water.ts`). */
export const surfaceAlong = ({ reach: r, t }: Nearest): PoolSurface => ({
  bed: r.bedA + (r.bedB - r.bedA) * t,
  stage: r.stageA + (r.stageB - r.stageA) * t,
  ux: r.ux,
  uy: r.uy,
  speed: r.speedA + (r.speedB - r.speedA) * t,
})

/**
 * `Pool.surface` of still water at `level`, or of a river polygon by its `nearest` reach:
 * made here, apart from `poolsOf`, whose scope it would keep alive with every reach and edge of the
 * tile (2 MB a tile round Pontremoli).
 */
const surfaceOf =
  (level: number | undefined, nearest: Pool["nearest"]) =>
  (x: number, y: number): PoolSurface =>
    level === undefined
      ? surfaceAlong(nearest(x, y))
      : { bed: level, stage: 0, ux: 1, uy: 0, speed: 0 }

/**
 * The lakes, the sea pieces and the river polygons of `a`, still water first, each kind by index,
 * with their waterways' reaches among `reaches`. Still water heads for the nearest of its banks: a
 * lake's shore, and the coast of every sea piece `a` holds, as the pieces are one water cut along
 * the tiles' sides (`coastOf`: no closure across a river's or a lake's mouth); where it has none,
 * the nearest of its own edges. A river polygon `known` has already is that one.
 */
const poolsOf = function* (
  a: Layer<Area>,
  reaches: ReadonlyArray<Reach>,
  known: ReadonlyMap<number, Pool>,
): Generator<void, Array<Pool>> {
  const edges = a.items.map((area) =>
    isWaterArea(area.kind) && area.level !== undefined ? edgesOf(area.rings) : undefined,
  )
  const coast = coastOf(
    a.items.flatMap((area, k) => (area.kind === "sea" ? (edges[k]?.shore ?? []) : [])),
    a,
  )
  yield
  const pools: Array<Pool> = []
  for (const [k, area] of a.items.entries()) {
    const { kind } = area
    if (!isWaterArea(kind) || (area.level === undefined && area.waters === undefined)) continue
    const pool = known.get(a.ids[k]!)
    if (pool !== undefined) {
      pools.push(pool)
      continue
    }
    const own = edges[k],
      shore = kind === "sea" ? coast : (own?.shore ?? [])
    const ring = area.rings[0]!
    let minX = Number.MAX_VALUE,
      minY = Number.MAX_VALUE,
      maxX = -Number.MAX_VALUE,
      maxY = -Number.MAX_VALUE
    for (let n = 0; n < ring.length; n += 2) {
      minX = Math.min(minX, ring[n]!)
      maxX = Math.max(maxX, ring[n]!)
      minY = Math.min(minY, ring[n + 1]!)
      maxY = Math.max(maxY, ring[n + 1]!)
    }
    const ways = new Set(area.waters ?? []),
      { level } = area
    const ownReaches =
        level === undefined
          ? yield* insideOf(
              reaches.filter((r) => ways.has(r.piece)),
              area.rings,
            )
          : [],
      nearest = nearestIn(ownReaches)
    pools.push({
      id: a.ids[k]!,
      kind,
      rings: area.rings,
      box: [minX, minY, maxX, maxY],
      ...(level === undefined ? {} : { level }),
      banks: shore.length > 0 ? shore : (own?.all ?? []),
      reaches: ownReaches,
      nearest,
      surface: surfaceOf(level, nearest),
    })
    yield
  }
  return pools.sort((p, q) => (p.level === undefined ? 1 : 0) - (q.level === undefined ? 1 : 0))
}

/** The water of `hit` at (x, y) over a floor at `floor` m a.s.l. at `q` m³/s per km²; undefined where the floor is above it. */
const waterOf = (
  x: number,
  y: number,
  hit: Hit,
  floor: number,
  q: number,
): WaterHere | undefined => {
  const { pool, reach: r, t } = hit
  if (r === undefined) {
    const level = pool!.level!,
      depth = level - floor
    if (depth <= 0) return undefined
    const [bankX, bankY] = shoreward(pool!.banks, x, y)
    return { depth, level, vx: 0, vy: 0, bankX, bankY }
  }
  const mean = (r.stageA + (r.stageB - r.stageA) * t) * (q > 0 ? Ops.pow(q, STAGE) : 0),
    bed = r.bedA + (r.bedB - r.bedA) * t,
    flowing = bed + mean,
    // No river stands under the sea: at its mouth the sea holds it up, and the same flow runs slower
    // through the deeper water (`held` over the bed rather than `mean`).
    level = Math.max(flowing, SEA_LEVEL),
    held = flowing < SEA_LEVEL ? level - bed : mean,
    depth = level - floor
  if (depth <= 0) return undefined
  const along =
    mean > 0
      ? (r.speedA + (r.speedB - r.speedA) * t) *
        Ops.pow(q, SPEED) *
        (mean / held) *
        Ops.pow(Math.min(DEEPEST, depth / held), DEPTH_SPEED)
      : 0
  // Square to the reach, toward the side the point is on (the left bank from the very middle), in a
  // river polygon too: an edge of its own may be another polygon's of the same river.
  const side = (x - r.ax) * -r.uy + (y - r.ay) * r.ux >= 0 ? 1 : -1
  return {
    depth,
    level,
    vx: r.ux * along,
    vy: r.uy * along,
    bankX: -r.uy * side,
    bankY: r.ux * side,
  }
}

/** The water of some rivers, streams and water areas, as lookups at a point (`waterIndex`). */
interface WaterIndex {
  /** The lakes, the sea pieces and the river polygons, still water first, each kind by index. */
  readonly pools: ReadonlyArray<Pool>
  /** The water at (x, y) over a floor at `floor` m a.s.l. at `q` m³/s per km² (`waterAt`). */
  readonly at: (x: number, y: number, floor: number, q: number) => WaterHere | undefined
  /** As `at`, with the floor read only where there is water (`floor()` reads the tiles), none where it has none. */
  readonly under: (
    x: number,
    y: number,
    floor: () => number | undefined,
    q: number,
  ) => WaterHere | undefined
}

/**
 * The water of `water` (rivers and streams) and of the water areas of `areas`, each with its index
 * in the whole map's list (ascending; a plain list, a test's or the whole map's, counts from 0), as
 * lookups at a point: the game's over a tile's (`waterAt`, `waterUnder`), a test's over its own.
 * The points looked up lie in `within` (anywhere when not given): the buckets hold only the reaches
 * that reach a bucket over it. A tile holds whole every river whose river polygon comes near it:
 * round Pontremoli the Magra, the Vara and their tributaries 34 km down to the sea. `known` holds
 * the river polygons worked out before from the same map, by index (none when not given).
 */
export const waterIndex = (...of: Parameters<typeof waterSteps>): WaterIndex =>
  finished(waterSteps(...of))

/** `waterIndex`, pausing as it goes: about `STEP_REACHES` reaches, or one water area, between two pauses. */
const waterSteps = function* (
  water: Layer<Water> | ReadonlyArray<Water>,
  areas: Layer<Area> | ReadonlyArray<Area>,
  within: Region = [-Infinity, -Infinity, Infinity, Infinity],
  known: ReadonlyMap<number, Pool> = new Map(),
): Generator<void, WaterIndex> {
  const reaches = yield* reachesOf(whole(water)),
    near = emptyBuckets<Reach>(CELL)
  // The buckets' edges round `within`: a reach that reaches none of its buckets is never asked for.
  const x0 = CELL * Math.floor(within[0] / CELL),
    y0 = CELL * Math.floor(within[1] / CELL),
    x1 = CELL * (Math.floor(within[2] / CELL) + 1),
    y1 = CELL * (Math.floor(within[3] / CELL) + 1)
  for (const r of reaches) {
    const minX = Math.min(r.ax, r.bx) - r.reach,
      minY = Math.min(r.ay, r.by) - r.reach,
      maxX = Math.max(r.ax, r.bx) + r.reach,
      maxY = Math.max(r.ay, r.by) + r.reach
    if (maxX < x0 || minX > x1 || maxY < y0 || minY > y1) continue
    addToBuckets(near, r, minX, minY, maxX, maxY)
  }
  // Still water first: where a stream runs through a lake, the water is the lake's.
  const pools = yield* poolsOf(whole(areas), reaches, known)

  /** The water a point takes: its lake's or sea's, its river polygon's, or the nearest reach holding water there. */
  const hitAt = (x: number, y: number): Hit | undefined => {
    const pool = pools.find(
      ({ box, rings }) =>
        x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && holds(rings, x, y),
    )
    if (pool?.level !== undefined) return { reach: undefined, t: 0, pool }
    if (pool !== undefined && pool.reaches.length > 0) return { ...pool.nearest(x, y), pool }
    let nearest: Reach | undefined,
      nearestD2 = Number.MAX_VALUE,
      nearestT = 0
    for (const r of bucketItems(near, Math.floor(x / CELL), Math.floor(y / CELL))) {
      const { d2, t } = segDist2(x, y, r.ax, r.ay, r.bx, r.by)
      if (d2 <= r.reach * r.reach && d2 < nearestD2) [nearest, nearestD2, nearestT] = [r, d2, t]
    }
    return nearest === undefined ? undefined : { reach: nearest, t: nearestT, pool: undefined }
  }

  return {
    pools,
    at: (x, y, floor, q) => {
      const hit = hitAt(x, y)
      return hit === undefined ? undefined : waterOf(x, y, hit, floor, q)
    },
    under: (x, y, floor, q) => {
      const hit = hitAt(x, y)
      if (hit === undefined) return undefined
      const z = floor()
      return z === undefined ? undefined : waterOf(x, y, hit, z, q)
    },
  }
}

/**
 * The river polygons the tiles in memory have worked out, by index. Every tile one lies in holds it
 * and its waterways whole, so each would work out the same: which tiles are here moves the work,
 * never an answer.
 */
const riversHere = (): ReadonlyMap<number, Pool> => {
  const rivers = new Map<number, Pool>()
  for (const key of residentTiles())
    for (const pool of placed.made(residentTile(key)!)?.pools ?? [])
      if (pool.level === undefined) rivers.set(pool.id, pool)
  return rivers
}

/** Each place's water, built on its first use from the water and the areas it holds, its river polygons a tile's here where one has them. */
const placed = derivedInSteps((place: Place) =>
  waterSteps(place.vectors.water, place.vectors.areas, placeRegion(place), riversHere()),
)

/**
 * Host only: works out the water of tile `key` a step at a time, pausing after each, so the lookups
 * that read it find it made; nothing for a tile not in memory.
 */
export const readyWater = function* (key: string): Generator<void, void> {
  const tile = residentTile(key)
  if (tile !== undefined) yield* placed.steps(tile)
}

/**
 * The water at (x, y) over a floor at `floor` m a.s.l. (the ground a body stands on, or a car's
 * underbody) at `q` m³/s per km² of catchment (`specificDischarge`): a lake's or the sea's, a river
 * polygon's, or the nearest reach's that holds water there (at a confluence, the one the point is
 * on); undefined where none does (dry ground, or a deck or bank above the surface).
 */
export const waterAt = (x: number, y: number, floor: number, q: number): WaterHere | undefined =>
  placed.of(placeAt(x, y)).at(x, y, floor, q)

/**
 * The water a vehicle at (x, y) stands in, its wheels' ground at `floor` m a.s.l., at `q` m³/s per km² (`waterAt`); undefined for
 * one in a road tunnel, nearer its bore's floor than the ground over it: the stream there runs on the hill, not in the bore.
 */
export const waterOver = (
  x: number,
  y: number,
  floor: number,
  q: number,
): WaterHere | undefined => {
  const here = waterAt(x, y, floor, q)
  if (here === undefined) return undefined
  const bore = boreAt(x, y, floor)
  return bore !== undefined && Math.abs(floor - bore.floor) < Math.abs(floor - atGrade(x, y))
    ? undefined
    : here
}

/** The water areas a lookup at (x, y) reads (the tile holding it holds every one over it), still water first. */
export const poolsAt = (x: number, y: number): ReadonlyArray<Pool> => placed.of(placeAt(x, y)).pools

/**
 * The lakes, the sea pieces and the river polygons of the tiles over the box, each once, in the
 * whole map's order (still water first, each kind by index), each with its surface
 * (`Pool.surface`, the same from any tile that holds it, as such a tile holds its waterways whole):
 * what the render draws in a chunk.
 */
export const poolsIn = (
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): ReadonlyArray<Pool> => {
  const byId = new Map<number, Pool>()
  eachTile(minX, minY, maxX, maxY, (tile) => {
    for (const pool of placed.of(tile).pools) if (!byId.has(pool.id)) byId.set(pool.id, pool)
  })
  const still = (p: Pool) => (p.level === undefined ? 1 : 0)
  return [...byId.values()].sort((p, q) => still(p) - still(q) || p.id - q.id)
}

/** A body this near a bridge deck's edge is on the bridge, m: someone knocked past its railing too, as far as the deck holds them. */
const ON_BRIDGE = 1

/**
 * What a body at (x, y) stands on, m a.s.l., in the water or not (`waterUnder`): the ground at the
 * terrain's level for one in it (no `feet`); for one with its feet at `feet`, a bridge's deck within
 * ON_BRIDGE of it on its level (within ONE_LEVEL), else that ground on its level, else nothing the
 * water reaches (undefined: a road tunnel's floor under a river, the lower of two decks).
 */
const floorOf = (x: number, y: number, feet: number | undefined): number | undefined => {
  const grade = atGrade(x, y)
  if (feet === undefined) return grade
  const deck = deckNear(x, y, ON_BRIDGE)
  if (deck !== undefined && Math.abs(deck - feet) < ONE_LEVEL) return deck
  return Math.abs(grade - feet) < ONE_LEVEL ? grade : undefined
}

/**
 * The water a body at (x, y) stands in at `q` m³/s per km². One already in the water (no `feet`)
 * stands on the ground at the terrain's level, under any bridge. One not in it yet, its feet at
 * `feet` m a.s.l. (its `Footing`), stands on the level it is on: on a bridge's deck there, within
 * ON_BRIDGE of it, the bridge keeps it dry; on the bank under the deck it walks into the river.
 */
export const waterUnder = (x: number, y: number, q: number, feet?: number): WaterHere | undefined =>
  placed.of(placeAt(x, y)).under(x, y, () => floorOf(x, y, feet), q)

/**
 * Moves a person or animal of radius `r` at `at`, whose ground stands at `z` (m a.s.l.), by `step`
 * at `q` m³/s per km²: one keeping out of the water by choice (`careful`) and still dry takes no
 * step into it, the water's edge where the level stands now, past the shore walls too (a rising
 * river, a stream's gravel bed); one already in the water, or taking no care (fleeing), goes where
 * it is going. Both keep to the walk walls they meet on their level, so one that comes out on a
 * river's bed walks off it.
 */
export const walkDry = (
  at: { readonly x: number; readonly y: number },
  step: { readonly x: number; readonly y: number },
  r: number,
  careful: boolean,
  wet: boolean,
  q: number,
  z: number,
  breaches?: ReadonlyArray<Breach>,
) =>
  careful && !wet && waterUnder(at.x + step.x, at.y + step.y, q, z) !== undefined
    ? walkBy(at, { x: 0, y: 0 }, r, z, breaches)
    : walkBy(at, step, r, z, breaches)
