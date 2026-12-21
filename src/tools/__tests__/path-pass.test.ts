import assert from "node:assert/strict"
import { test } from "node:test"

import type { RailF, RoadF, WaterF } from "../features.ts"
import type { V } from "../geometry.ts"
import { clearancesAtGrade, pathPass, waterTopOf } from "../path-pass.ts"
import { resample } from "../profile-fit.ts"
import { type Bound, makeProfiler, RAIL_PASS } from "../profiles.ts"
import { railLevels } from "../rail-levels.ts"
import { type Clearance, roadLevels } from "../road-levels.ts"

const v = (x: number, y: number, id?: string): V => (id === undefined ? { x, y } : { x, y, id })
// A 4 m stream along y 0 whose surface falls from 20 to 19 m over x 0–100, its gravel bed 3 m
// either side of its centreline.
const stream: WaterF = {
  id: 1,
  kind: "stream",
  w: 4,
  bed: 3,
  depth: 1,
  pts: [v(0, 0), v(100, 0)],
}
const surface = resample(stream.pts, 2, (x) => 20 - x / 100)

test("waterTopOf: the highest surface of a water whose bed reaches a point, or of the water standing there", () => {
  const top = waterTopOf([stream], [surface], (x) => (x > 90 ? 25 : undefined))
  assert.ok(Math.abs(top(50, 2.5)! - 19.5) < 1e-9, "on the stream's bed")
  assert.equal(top(50, 3.5), undefined, "past its bed")
  // Within 3 m more, the highest of the surface its bed reaches: 19.52 m, 2 m upstream.
  assert.equal(top(50, 5.5, 3)!.toFixed(2), "19.52", "its bed within 3 m")
  assert.equal(top(95, 0), 25, "in a lake over it")
})

// Regression: the bank path 159053025 along the Canale Lunense, under Via Fonda's bridge
// (647881621) level with its bank, would have dipped to the canal's surface under the deck's
// clearance, and shipped its natural level there, 0.5 m over the deck. One deck's bound under the
// water dropped every deck's (1134003774 lost six for one 0.6 m under it), and a path under a
// rail bridge kept its clearance where the lines cross alone.
test("clearancesAtGrade: a path or steps at grade keeps the rail bridge's clearance across its slab, and no deck's that would take it under the water beside it", () => {
  const path: RoadF = {
    id: 2,
    cls: "path",
    w: 1.5,
    surface: "ground",
    private: false,
    pts: [v(50, -10), v(50, 30)],
  }
  const rail: RailF = { id: 3, bridge: true, pts: [v(0, 20), v(100, 20)] }
  const deck = (z: number, y: number, under = [y]): Clearance => {
    const at = (y: number): Bound => ({ x: 50, y, z, kind: "max" })
    return { bounds: [at(y - 2), at(y), at(y + 2)], under: under.map(at) }
  }
  const over: Clearance = { bounds: [{ x: 50, y: 10, z: 17, kind: "min" }], under: [] }
  const clears = (...decks: ReadonlyArray<Clearance>) =>
    clearancesAtGrade(
      new Map([[path, [...decks, over]]]),
      [{ rl: rail, rd: path, c: { x: 50, y: 20, sa: 50, sb: 30 }, clear: 5.5, tagged: false }],
      () => 30,
      waterTopOf([stream], [surface], () => undefined),
    ).get(path)!
  const kinds = (bounds: ReadonlyArray<Bound>) => [
    ...new Set(bounds.map((b) => `${b.kind} ${b.z.toFixed(1)}`)),
  ]
  // Clear of the stream's 19.5 m: the deck's, the tunnel's and the rail's, 24.5 m.
  assert.deepEqual(kinds(clears(deck(20, 2))), ["max 20.0", "min 17.0", "max 24.5"])
  // The rail's, every 2 m across its slab and the path's walkers' reach, and a step past.
  const ys = clears().flatMap((b) => (b.z === 24.5 ? [b.y] : []))
  assert.ok(ys.length >= 3 && ys[0]! < 18 && ys.at(-1)! > 22, `${ys}`)
  // Under it, no deck's: the tunnel's and the rail's alone; so too past the stream's bed, within
  // the path's core's 3.05 m of it (the coast's 326011444, 3.99 m under Via Bassagrande's bridge at
  // −1.53 m).
  assert.deepEqual(kinds(clears(deck(18, 2))), ["min 17.0", "max 24.5"])
  assert.deepEqual(kinds(clears(deck(18, 6))), ["min 17.0", "max 24.5"])
  assert.deepEqual(kinds(clears(deck(18, 6.1))), ["max 18.0", "min 17.0", "max 24.5"])
  // A wet deck drops its own, not another's; nor does a step past its reach alone over the water.
  assert.deepEqual(kinds(clears(deck(18, 2), deck(18, 12))), ["max 18.0", "min 17.0", "max 24.5"])
  assert.deepEqual(kinds(clears(deck(18, 7, [7, 9]))), ["max 18.0", "min 17.0", "max 24.5"])
})

// Regression (#127): Cesena's Sottopasso del Mare (23605012), between two ends of Via del Mare
// at grade, and the Sottopasso Ravennate (69738415), from a vertex of Subborgo Federico Comandini,
// each run under the rail. Each end where a road at grade had set its level was held at the
// rail's clearance under the track, 5.4–5.8 m under that road at the node they share, and its mouth
// buried.
test("pathPass: a path's tunnel meets each road at grade it ends at on that road's level, and dips under the rail between", () => {
  const ground = () => 100
  const road = (id: number, a: V, b: V): RoadF => ({
    id,
    cls: "unclassified",
    w: 5,
    surface: "asphalt",
    private: false,
    pts: [a, b],
  })
  const west = road(1, v(-60, 0, "w"), v(0, 0, "a")),
    east = road(3, v(100, 0, "b"), v(160, 0, "e"))
  const tunnel: RoadF = {
    id: 2,
    cls: "path",
    w: 1.5,
    surface: "asphalt",
    private: false,
    tunnel: true,
    pts: [v(0, 0, "a"), v(100, 0, "b")],
  }
  // The track at grade across it 30 m from its west end.
  const rail: RailF = { id: 9, pts: [v(30, -100), v(30, 100)] }
  const roads = [west, tunnel, east]
  const profiler = makeProfiler(ground)
  profiler.profile([{ item: rail, rev: false }], { w: 4, ...RAIL_PASS })
  for (const r of [west, east])
    profiler.profile([{ item: r, rev: false }], { w: 5, rank: 3, grade: 0.15, half: 20 })
  const { railRoad, roadBounds } = railLevels({
    allRail: [rail],
    roads,
    water: [],
    wp: [],
    ground,
    zAt: profiler.zAt,
  })
  pathPass({
    roads,
    ground,
    bridgeEnds: new Set(),
    profiler,
    zAt: profiler.zAt,
    rail: { railRoad, roadBounds },
    overpasses: roadLevels({
      roads,
      ground,
      fitted: (l) => profiler.zOf.has(l),
      zAt: profiler.zAt,
    }),
    levelAt: () => undefined,
    waterTop: () => undefined,
  })
  const [za, zb] = profiler.zOf.get(tunnel)!
  assert.deepEqual([za, zb], [100, 100], "level with the roads at its ends")
  // Its clearance under the track, 5.5 m, at its sample nearest the crossing (every 4 m), within the
  // track's 2 m half-width of it.
  const { pts, z } = profiler.denseOf.get(tunnel)!,
    low = z.indexOf(Math.min(...z))
  assert.ok(z[low]! <= 100 - 5.5 + 1e-6, `its floor ${z[low]!.toFixed(2)} m under the track`)
  assert.ok(Math.abs(pts[low]!.x - 30) <= 2, `its lowest at x ${pts[low]!.x.toFixed(1)}`)
})
