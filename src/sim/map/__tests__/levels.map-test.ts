// Every crossing of two ways on two levels on every built region (Lunigiana, Cesena and the test
// regions): a road, path or rail bridge over a road, a path, steps or the rail, and a road, a path or
// the rail over a tunnel. Within reach of the crossing the two stand more than the level rule's 2 m
// apart (`onOneLevel`, src/sim/one-level.ts), with a margin, so the rule tells what is on the deck
// from what runs under it: which car a person gets into (`vehicleInReach`), what a driver brakes for
// (`TrafficAI`), what a vehicle hits and who steps apart from whom (`Contacts`), what people and
// animals run from (`Perceive`, `Animals`), and what a train meets. The rule is code, so a new map
// can break it only through its data: a deck too low over what it crosses. Where both are the rail,
// nothing meets across them and they are left out. A way at grade is read where the game stands on
// it, never under the terrain's mesh (`roadZ` in ground-model.ts). The test region's build (the L) lives in
// test-maps/ (`pnpm maps`): without it its check is skipped, but in CI, which builds it, a missing
// build fails.
import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { latticeGround } from "../../../tools/build-ground.ts"
import { segDist2 } from "../../../tools/geometry.ts"
import { APPROACH_GRADE } from "../../../tools/path-approaches.ts"
import { RELAX } from "../../../tools/profile-fit.ts"
import { PATH_PASS } from "../../../tools/profiles.ts"
import { passesOver } from "../../../tools/road-levels.ts"
import { ENTER_GAP } from "../../tuning.ts"
import { VEHICLE_MODELS, VEHICLES } from "../../vehicles.ts"
import { ONE_LEVEL } from "../kinds.ts"
import { boxOf, crossings } from "./overpass-checks.ts"
import { REGIONS } from "./regions.ts"

/**
 * How far from a crossing (m, in plan) two things on its two ways can meet: a person within
 * ENTER_GAP of the widest vehicle's side (the bus's 1.275 m half-width) gets into it (3.275 m),
 * and a driver judges a vehicle ahead by the ground its way comes to where that vehicle reaches
 * into its path, up to its half-diagonal from its middle (the bus's 5.53 m). Two bodies touching
 * are judged where they touch, each under its own axis or middle there: two buses' half-widths
 * apart at most (2.55 m); what a person or an animal runs from, where it stands. A train's car is
 * judged by the rail head under its middle: the line climbs 2.83% at most, so within 0.28 m of the
 * rail head where the car reaches the path, half an ATR 220's 19.5 m end car along.
 */
const REACH = Math.max(
  ENTER_GAP + Math.max(...VEHICLE_MODELS.map((m) => VEHICLES[m].width)) / 2,
  ...VEHICLE_MODELS.map((m) => Ops.hypot(VEHICLES[m].length, VEHICLES[m].width) / 2),
)
/**
 * Past ONE_LEVEL, m: the spread of the surfaces over their profiles (a path's 0.06 m to a motorway's
 * 0.24, `ROAD_LIFT`), the profiles' 0.1 m rounding, and a wheel's ground under a truck rolled 25°
 * (its 1.7 m centre of mass × (1 − cos 25°), 0.16 m), 0.44 m in all.
 */
const MARGIN = 0.5
/** Profile samples along a way near a crossing, m apart. */
const STEP = 0.5

/** A road, or a rail piece as `rail`: who uses it, its levels and its line. */
interface Way {
  readonly id: number
  readonly cls: string
  readonly bridge?: boolean
  readonly tunnel?: boolean
  readonly layer?: number
  /** A road's carriageway width, m. */
  readonly w?: number
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
}
const rail = (w: Way) => w.cls === "rail"

/** The terrain's mesh at (x, y), m, as the game draws it; none, where a check reads profiles alone. */
type Terrain = (x: number, y: number) => number

/** Whether `w` lies on the ground: a road at grade, which the game never stands under the terrain's mesh. */
const onGround = (w: Way) => !rail(w) && w.bridge !== true && w.tunnel !== true

/**
 * Points of `w` every STEP m within REACH of (x, y): x, y and z, its profile's, but a way at grade's
 * never under the terrain's mesh (`terrain`), where the game stands on it: under the A15's deck at
 * Santo Stefano di Magra the steps 374756566's profile dipped 4.00 m under it and the ground the
 * game reads 2.35 m, until they took the grid node 2.3 m off their line from the A15 (issue #245).
 */
const near = (w: Way, x: number, y: number, terrain?: Terrain) => {
  const out: Array<readonly [number, number, number]> = []
  const ground = terrain !== undefined && onGround(w) ? terrain : undefined
  for (let k = 0; k + 1 < w.z.length; k++) {
    const ax = w.pts[2 * k]!,
      ay = w.pts[2 * k + 1]!,
      dx = w.pts[2 * k + 2]! - ax,
      dy = w.pts[2 * k + 3]! - ay,
      n = Math.max(1, Math.ceil(Ops.hypot(dx, dy) / STEP))
    for (let i = 0; i <= n; i++) {
      const px = ax + (dx * i) / n,
        py = ay + (dy * i) / n
      if (Ops.hypot(px - x, py - y) > REACH) continue
      const z = w.z[k]! + ((w.z[k + 1]! - w.z[k]!) * i) / n
      out.push([px, py, ground === undefined ? z : Math.max(z, ground(px, py))])
    }
  }
  return out
}

/**
 * The least height of `up` over `down` (`near`) between points of the two within REACH of each
 * other and of their crossing at (x, y): a deck's slope toward its end (a ramp) counts.
 */
const gapOver = (up: Way, down: Way, x: number, y: number, terrain?: Terrain) => {
  const below = near(down, x, y, terrain)
  let gap = Infinity
  for (const [ax, ay, az] of near(up, x, y, terrain))
    for (const [bx, by, bz] of below)
      if (Ops.hypot(ax - bx, ay - by) <= REACH) gap = Math.min(gap, az - bz)
  return gap
}

/**
 * The steepest a path's or steps' bridge or tunnel climbs or dips from a pinned end: the path pass's
 * grade limit as far as its fit relaxes it (PATH_PASS, RELAX).
 */
const PATH_GRADE = RELAX * PATH_PASS.grade

/** Whether `w` is a path or steps. */
const isPath = (w: { readonly cls: string }) => w.cls === "path" || w.cls === "steps"

/** Whether the path pass fits `w` over or under what it crosses: a path's or steps' bridge or tunnel. */
const fitted = (w: Way) => isPath(w) && (w.bridge === true || w.tunnel === true)

/** Each vertex's arc length along `w`, m. */
const arcOf = (w: Way) => {
  const s = [0]
  for (let k = 1; k < w.pts.length / 2; k++)
    s.push(
      s[k - 1]! +
        Ops.hypot(w.pts[2 * k]! - w.pts[2 * k - 2]!, w.pts[2 * k + 1]! - w.pts[2 * k - 1]!),
    )
  return s
}

/**
 * The bounds a fit can put on `w`'s level where it crosses (arc length `s`, built level `z`): `hi`
 * the highest and `lo` the lowest, each `off` m along it from the crossing toward the nearest level
 * pinned, where it climbs or dips at most its grade from that level. A path's or steps' bridge or
 * tunnel is pinned at its ends the path pass pins (`pinned`: at a road's level or the ground's,
 * where no path or steps at grade alone leads on, its approach) and climbs PATH_GRADE; a path or
 * steps at grade, which the pass fits from its clearance under a deck or over a bore
 * (path-approaches.ts), at each vertex it shares with another way (`fixed`: a road's junction, a
 * deck's or a bore's end, the rail, and another path's or steps' junction, which an approach may
 * have set), and climbs its class's APPROACH_GRADE. Any other way keeps its built level; one with
 * no level pinned is free.
 */
const fitBounds = (
  w: Way,
  s: number,
  z: number,
  pinned: (x: number, y: number) => boolean,
  fixed: (x: number, y: number) => boolean,
) => {
  const deck = fitted(w)
  if (!deck && !(isPath(w) && onGround(w))) return { hi: () => z, lo: () => z }
  const arc = arcOf(w),
    grade = deck ? PATH_GRADE : APPROACH_GRADE[w.cls as "path" | "steps"]
  const pins = (deck ? [0, arc.length - 1] : arc.map((_, k) => k))
    .filter((k) => (deck ? pinned : fixed)(w.pts[2 * k]!, w.pts[2 * k + 1]!))
    .map((k) => ({ s: arc[k]!, z: w.z[k]! }))
  const rise = (off: number, e: { s: number }) => Math.max(0, Math.abs(s - e.s) - off) * grade
  return {
    hi: (off: number) => Math.min(Infinity, ...pins.map((e) => e.z + rise(off, e))),
    lo: (off: number) => Math.max(-Infinity, ...pins.map((e) => e.z - rise(off, e))),
  }
}

/**
 * The most a fit could put `up` over `down` across the check's reach of their crossing: the least,
 * over a point of one at the crossing and a point of the other REACH − STEP along it toward its
 * pinned end (two points the check pairs: a sample lies within STEP of the second), of the highest
 * `up` and the lowest `down` the fit reaches there. A path's or steps' bridge or tunnel micro-mapped
 * too short from a pinned end to reach the clearance at the path pass's grade limit falls short
 * whatever the pass does, and the check leaves it out; every crossing a fit could clear it still
 * fails.
 */
const fitReach = (
  up: Way,
  down: Way,
  c: { readonly k: number; readonly t: number; readonly m: number; readonly u: number },
  pinned: (x: number, y: number) => boolean,
  fixed: (x: number, y: number) => boolean,
) => {
  if (!fitted(up) && !fitted(down)) return Infinity
  const along = (w: Way, k: number, t: number) => {
    const arc = arcOf(w)
    return {
      s: arc[k]! + (arc[k + 1]! - arc[k]!) * t,
      z: w.z[k]! + (w.z[k + 1]! - w.z[k]!) * t,
    }
  }
  const a = along(up, c.k, c.t),
    b = along(down, c.m, c.u)
  const hi = fitBounds(up, a.s, a.z, pinned, fixed).hi,
    lo = fitBounds(down, b.s, b.z, pinned, fixed).lo,
    off = REACH - STEP
  return Math.min(hi(0) - lo(off), hi(off) - lo(0))
}

/** How far (x, y) lies from the line of `w`, m in plan. */
const offLine = (w: Pick<Way, "pts">, x: number, y: number) => {
  let d2 = Infinity
  for (let k = 0; 2 * k + 3 < w.pts.length; k++)
    d2 = Math.min(
      d2,
      segDist2(x, y, w.pts[2 * k]!, w.pts[2 * k + 1]!, w.pts[2 * k + 2]!, w.pts[2 * k + 3]!).d2,
    )
  return Math.sqrt(d2)
}

/**
 * Whether `down`, a path or steps at grade, is the sidewalk at (x, y) of a road at grade among
 * `roads` that `up`, a path's or steps' bridge, leaves from: it runs inside that road's carriageway
 * there, where the bridge is still on the road's level.
 */
const besideRoad = (
  up: Way,
  down: Way,
  x: number,
  y: number,
  roads: ReadonlyArray<Way>,
): boolean => {
  if (!isPath(up) || up.bridge !== true || !isPath(down) || !onGround(down)) return false
  const ends = [up.pts.slice(0, 2), up.pts.slice(-2)]
  return roads.some(
    (r) =>
      !isPath(r) &&
      onGround(r) &&
      ends.some(([ex, ey]) =>
        r.pts.some((v, i) => i % 2 === 0 && v === ex && r.pts[i + 1] === ey),
      ) &&
      offLine(r, x, y) <= (r.w ?? 0) / 2,
  )
}

/** How far off a deck's top the way running over it may ship, m: each profile's 0.1 m rounding. */
const ON_TOP = 0.2

/**
 * Whether `down`, a path or steps at grade, runs over `up`, a bridge over one of `water`, where they
 * cross at (x, y): on the deck's top all across it, as the water leaves no room under it. A way
 * anywhere between that and the clearance falls short.
 */
const runsOver = (
  up: Way,
  down: Way,
  x: number,
  y: number,
  water: ReadonlyArray<Pick<Way, "pts">>,
): boolean => {
  if (up.bridge !== true || up.w === undefined || !isPath(down) || !onGround(down)) return false
  const half = up.w / 2,
    top = near(up, x, y),
    across = near(down, x, y).filter(([px, py]) => offLine(up, px, py) <= half)
  return (
    water.some((w) => offLine(w, x, y) <= REACH && crossings(up.pts, w.pts).next().done !== true) &&
    across.every(([px, py, pz]) => {
      const abeam = top.reduce((a, b) =>
        Ops.hypot(b[0] - px, b[1] - py) < Ops.hypot(a[0] - px, a[1] - py) ? b : a,
      )
      return Math.abs(abeam[2] - pz) <= ON_TOP
    })
  )
}

/** A crossing whose ways stand ONE_LEVEL + MARGIN apart or less within REACH of it: the OSM ids of the way above and below, where, and the gap. */
interface Shortfall {
  readonly up: number
  readonly down: number
  readonly line: string
}

/**
 * Every crossing on two levels among `roads` and the rail's `tracks` whose ways stand ONE_LEVEL +
 * MARGIN apart or less within REACH of it (`gapOver` on `terrain`), but those no fit of the path
 * pass could clear (`fitReach`), and those of two ways on one level: a road's sidewalk where a
 * footbridge leaves that road (`besideRoad`), and a path over a deck with one of `water` under it
 * (`runsOver`).
 */
const shortfalls = (
  roads: ReadonlyArray<Way>,
  tracks: ReadonlyArray<Omit<Way, "cls">>,
  terrain?: Terrain,
  water: ReadonlyArray<Pick<Way, "pts">> = [],
): Array<Shortfall> => {
  const ways: Array<Way> = [...roads, ...tracks.map((r) => ({ ...r, cls: "rail" }))]
  const boxes = ways.map((w) => boxOf(w.pts))
  // The vertices of the paths and steps at grade, and of the other roads at grade.
  const atGrade = (paths: boolean) =>
    new Set(
      roads
        .filter((r) => r.bridge !== true && r.tunnel !== true && isPath(r) === paths)
        .flatMap((r) => r.pts.flatMap((v, i) => (i % 2 === 0 ? [`${v},${r.pts[i + 1]}`] : []))),
    )
  const approaches = atGrade(true),
    roadsAt = atGrade(false),
    seen = new Map<string, number>()
  for (const w of ways)
    for (const key of new Set(
      w.pts.flatMap((v, i) => (i % 2 === 0 ? [`${v},${w.pts[i + 1]}`] : [])),
    ))
      seen.set(key, (seen.get(key) ?? 0) + 1)
  const pinned = (x: number, y: number) => roadsAt.has(`${x},${y}`) || !approaches.has(`${x},${y}`)
  const fixed = (x: number, y: number) => (seen.get(`${x},${y}`) ?? 0) > 1
  const out: Array<Shortfall> = []
  ways.forEach((up, i) => {
    const [ax0, ay0, ax1, ay1] = boxes[i]!
    ways.forEach((down, j) => {
      if (i === j || (rail(up) && rail(down)) || !passesOver(up, down)) return
      const [bx0, by0, bx1, by1] = boxes[j]!
      if (ax0 > bx1 || bx0 > ax1 || ay0 > by1 || by0 > ay1) return
      for (const c of crossings(up.pts, down.pts)) {
        const gap = gapOver(up, down, c.x, c.y, terrain)
        if (
          gap <= ONE_LEVEL + MARGIN &&
          fitReach(up, down, c, pinned, fixed) > ONE_LEVEL + MARGIN &&
          !besideRoad(up, down, c.x, c.y, roads) &&
          !runsOver(up, down, c.x, c.y, water)
        )
          out.push({
            up: up.id,
            down: down.id,
            line: `${up.cls} ${up.id} only ${gap.toFixed(2)} m over ${down.cls} ${down.id} at ${c.x.toFixed(0)},${c.y.toFixed(0)}`,
          })
      }
    })
  })
  return out
}

/**
 * Crossings a region's build keeps too low, by the OSM ids of the way above and the one below
 * (docs/map.md, "Known data limitations"). Each must still fall short, so a fix drops it from
 * here: Lunigiana's micro-mapped knot of approaches by Via Cospedo at Aulla, the footway 1311831119 0.4 m
 * over the footway tunnel 1311831121 it leads out of 0.7 m on, clears it by 4.0 m since a path or
 * steps at grade crossing a deck or a bore is fitted from its clearance there, before the
 * approaches (path-approaches.ts, issue #20). Cesena's car park ramp 68296970, which its square's
 * pass left at the square's level,
 * dips under it since a tunnel takes its bound from a road at grade of its own pass (issue #20).
 * Cesena's footbridges over Viale Europa, Via Riccione, the paths beside them and the Ippodromo's, and its
 * pedestrian underpass under Via Giuseppe Di Vittorio, and the coast's foot and cycle bridge over
 * the A12 at Luni and its footway under Via Palmiro Togliatti, ran straight between their ends at
 * the terrain's level until the paths' and steps' decks were fitted (PATH_PASS); Cesena's 5.5 m
 * path bridge 683510421 now stands 4.5 m over the path 22776463 under it, which ran 3.5 m under it
 * on the ground its ramps' claims held at the deck's level until the approach's crossing shipped its
 * fitted level (path-approaches.ts).
 */
const KNOWN: Readonly<Record<string, ReadonlyArray<readonly [number, number]>>> = {
  // A micro-mapped knot of paths (1442543982 over 1442544012 and 1442547826) in the expanded
  // region, and an unclassified road and a path
  // crossing at grade, and, within the bus's 5.53 m reach, the tertiary 28972899 over the railway
  // 183061409 and the path 841400855 over the path 840414820.
  cesena: [
    [1442543982, 1442544012],
    [1442543982, 1442547826],
    [1543258762, 1543258759],
    [28972899, 183061409],
    [841400855, 840414820],
  ],
  // The crossings no rule of the passes clears (docs/map.md, Known data limitations). One only the
  // bus's reach finds (its 5.53 m half-diagonal, past the truck's 3.99), still over ONE_LEVEL,
  // within MARGIN only (issue #174, a known limit): the SS63's bridge 48966619, a bus's road, 2.26 m
  // over the SP25dir (883152665). And the track 140773011 at grade 2.35 m
  // over the railway's shallow bore 140772193 at (−11811, 5263), over ONE_LEVEL within MARGIN only:
  // its profile was fitted under the terrain, which stood over it there and held it 2.5 m up until
  // the terrain was brought under the carriageways (issue #211).
  lunigiana: [
    [48966619, 883152665],
    [140773011, 140772193],
  ],
}

for (const [region, read, skip] of REGIONS)
  test(
    `levels: on ${region}, every way over another stands more than ${ONE_LEVEL + MARGIN} m over it within ${REACH.toFixed(2)} m of where they cross`,
    {
      skip,
    },
    () => {
      const map = read()
      assert.ok(
        map.roads.some((r) => r.bridge === true),
        "no bridge to check",
      )
      const hm = map.heightmap,
        found = shortfalls(
          map.roads,
          map.rail,
          latticeGround(hm, (n) => hm.data[n]!).terrainZ,
          map.water,
        ),
        known = KNOWN[region] ?? []
      const isKnown = (s: Shortfall) => known.some(([up, down]) => s.up === up && s.down === down)
      assert.deepEqual(
        found.filter((s) => !isKnown(s)).map((s) => s.line),
        [],
      )
      for (const [up, down] of known)
        assert.ok(
          found.some((s) => s.up === up && s.down === down),
          `${up} over ${down} keeps its levels apart now: drop it from KNOWN`,
        )
    },
  )

test("levels: a path's or steps' bridge or tunnel too short from a pinned end to reach the clearance at the path pass's grade is left out; a crossing a fit could clear still fails", () => {
  // A footway tunnel 30 m long, all at 100 m, its west end meeting `west` (a service road at grade,
  // which pins it, a footway at grade, its approach, which leaves it to the fit, or nothing, where
  // the pass pins it at the ground) and its east end a service road, under a footway at grade
  // crossing it `at` m from its west end, between two service roads 3 m either side of the tunnel
  // that pin it (`pin`), or free.
  const ways = (at: number, west?: string, cls = "path", pin = true): Array<Way> => [
    ...(west === undefined ? [] : [{ id: 1, cls: west, pts: [-10, 0, 0, 0], z: [100, 100] }]),
    { id: 2, cls, tunnel: true, layer: -1, pts: [0, 0, 30, 0], z: [100, 100] },
    { id: 3, cls: "service", pts: [30, 0, 40, 0], z: [100, 100] },
    { id: 4, cls: "path", pts: [at, -3, at, 3], z: [100, 100] },
    ...(pin
      ? [
          { id: 5, cls: "service", pts: [at - 10, -3, at, -3], z: [100, 100] },
          { id: 6, cls: "service", pts: [at, 3, at + 10, 3], z: [100, 100] },
        ]
      : []),
  ]
  const found = (w: Array<Way>) => shortfalls(w, []).map((s) => [s.up, s.down])
  // 2 m in from a pinned end, it dips 0.6 m at most at the crossing, and not at all REACH back
  // toward it; the footway over it, pinned 3 m off, rises 0.9 m at most.
  assert.deepEqual(found(ways(2, "service")), [])
  assert.deepEqual(found(ways(2)), [])
  // 15 m in, it could dip 3.45 m 11.5 m in and 4.5 m at the crossing: the fit's to make.
  assert.deepEqual(found(ways(15, "service")), [[4, 2]])
  // A west end a footway at grade leads on from is free, its approach taking the rest: from its east
  // end it could dip 8.4 m.
  assert.deepEqual(found(ways(2, "path")), [[4, 2]])
  // A service road's tunnel is the road passes' to fit, never left out.
  assert.deepEqual(found(ways(2, "service", "service")), [[4, 2]])
  // A footway at grade pinned nowhere near rises over the bore from its clearance there
  // (path-approaches.ts), so it is the fit's to clear.
  assert.deepEqual(found(ways(2, "service", "path", false)), [[4, 2]])
})

// Regression: the check read each way's profile, which the game stands on only where it is over
// the terrain's mesh: the steps 374756566 read 4.00 m under the A15's deck at Santo Stefano di
// Magra, where someone on them stood 2.35 m under it on the mesh a slab's node held.
test("levels: a way at grade is read where the game stands on it, never under the terrain's mesh", () => {
  // A road's deck at 104 m over a footway at grade whose profile runs at 99.5 m under it, through
  // ground at 100 m: 4.5 m on the profile, 4 m on the ground; lowered to 102.1 m, 2.6 and 2.1 m.
  const ways: Array<Way> = [
    { id: 1, cls: "residential", bridge: true, layer: 1, pts: [-20, 0, 20, 0], z: [104, 104] },
    { id: 2, cls: "path", pts: [0, -20, 0, 20], z: [99.5, 99.5] },
  ]
  const lowered = ways.map((w) => (w.id === 1 ? { ...w, z: [102.1, 102.1] } : w))
  assert.deepEqual(shortfalls(lowered, []), [], "2.6 m on the profile")
  assert.deepEqual(
    shortfalls(lowered, [], () => 100).map((s) => [s.up, s.down]),
    [[1, 2]],
    "2 m on the ground",
  )
  assert.deepEqual(
    shortfalls(ways, [], () => 100),
    [],
  )
})

// Regression (#247): the footbridge 93746169 leaves Via Aurelia at a vertex of its centreline, over
// the footway 1423036800 inside its carriageway, and read as crossing it.
test("levels: a path inside a road's carriageway is its sidewalk where a footbridge leaves the road; past the carriageway the bridge clears it", () => {
  const ways = (y: number): Array<Way> => [
    { id: 1, cls: "primary", w: 9, pts: [-40, 0, 0, 0, 40, 0], z: [100, 100, 100] },
    { id: 2, cls: "path", bridge: true, w: 1.5, pts: [0, 0, 0, 60], z: [100, 100] },
    { id: 3, cls: "path", w: 1.5, pts: [-40, y, 40, y], z: [100, 100] },
  ]
  const found = (w: Array<Way>) => shortfalls(w, []).map((s) => [s.up, s.down])
  assert.deepEqual(found(ways(3.4)), [])
  assert.deepEqual(found(ways(20)), [[2, 3]])
  // Beside a road the footbridge does not leave from, it is a crossing.
  assert.deepEqual(
    found(ways(3.4).map((w) => (w.id === 1 ? { ...w, pts: [-40, 1, 0, 1, 40, 1] } : w))),
    [[2, 3]],
  )
})

// Regression (#247): the bank path 159053025 stood 1.35 m under Via Fonda's bridge 647881621, level
// with the Canale Lunense's bank, where nobody passes between the deck and the canal.
test("levels: a path runs over a deck on its top alone, and only with water under it", () => {
  const ways = (z: number): Array<Way> => [
    { id: 1, cls: "residential", bridge: true, w: 4.5, pts: [-6, 0, 6, 0], z: [100, 100] },
    { id: 2, cls: "path", w: 1.5, pts: [0, -20, 0, -4, 0, 4, 0, 20], z: [99, z, z, 99] },
  ]
  const canal = [{ pts: [1, -30, 1, 30] }]
  const found = (z: number, water: ReadonlyArray<{ pts: Array<number> }> = canal) =>
    shortfalls(ways(z), [], undefined, water).map((s) => [s.up, s.down])
  assert.deepEqual(found(100), [])
  assert.deepEqual(found(98.65), [[1, 2]], "between the deck and the water")
  assert.deepEqual(found(100, []), [[1, 2]], "no water keeps it from passing under")
})
