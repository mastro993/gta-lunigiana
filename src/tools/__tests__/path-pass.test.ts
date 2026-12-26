import assert from "node:assert/strict"
import { test } from "node:test"

import type { RailF, RoadF, WaterF } from "../features.ts"
import type { V } from "../geometry.ts"
import { indoorEnds } from "../indoor-ends.ts"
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
    return { bounds: [at(y - 2), at(y), at(y + 2)], under: under.map(at), deck: [] }
  }
  const over: Clearance = { bounds: [{ x: 50, y: 10, z: 17, kind: "min" }], under: [], deck: [] }
  const clears = (...decks: ReadonlyArray<Clearance>) =>
    clearancesAtGrade(
      new Map([[path, [...decks, over]]]),
      [{ rl: rail, rd: path, c: { x: 50, y: 20, sa: 50, sb: 30 }, clear: 5.5, tagged: false }],
      () => 30,
      waterTopOf([stream], [surface], () => undefined),
      () => 20,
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

// Regression (#247): that bank path (natural 19.5 m) and the deck (19.3 m) are on one level over the
// canal, and it shipped the carved bank 1.35 m under the deck, where nobody passes.
test("clearancesAtGrade: a path kept from under a deck by the water takes the deck's level where the ground stands on it, else keeps the ground", () => {
  const path: RoadF = {
    id: 2,
    cls: "path",
    w: 1.5,
    surface: "ground",
    private: false,
    pts: [v(50, -10), v(50, 30)],
  }
  const at = (y: number, z: number, kind?: "max"): Bound => ({
    x: 50,
    y,
    z,
    ...(kind === undefined ? {} : { kind }),
  })
  const clears = (z: number, ground: number) =>
    clearancesAtGrade(
      new Map([
        [
          path,
          [
            {
              bounds: [at(2, z - 4, "max")],
              under: [at(2, z - 4, "max")],
              deck: [at(0, z), at(2, z), at(4, z)],
            },
          ],
        ],
      ]),
      [],
      () => 0,
      waterTopOf([stream], [surface], () => undefined),
      () => ground,
    ).get(path)
  // The stream's surface is 19.5 m: a deck at 20.5 m on a bank at 20.8 m is run over...
  assert.deepEqual(
    clears(20.5, 20.8)?.map((b) => [b.kind, b.z]),
    [
      [undefined, 20.5],
      [undefined, 20.5],
      [undefined, 20.5],
    ],
  )
  // ...one 2 m or more over the bank is passed under on the ground, and one clear of the water dipped under.
  assert.equal(clears(20.5, 18.5), undefined)
  assert.deepEqual(
    clears(24, 24)?.map((b) => [b.kind, b.z]),
    [["max", 20]],
  )
})

/** `roads` through the path pass alone on `ground`, no rail and no water: each one's line as shipped, z undefined on the grid. */
const passed = (roads: ReadonlyArray<RoadF>, ground: (x: number, y: number) => number) => {
  const profiler = makeProfiler(ground)
  for (const r of roads)
    if (r.cls !== "path" && r.cls !== "steps")
      profiler.profile([{ item: r, rev: false }], { w: r.w, rank: 1, grade: 0.1, half: 20 })
  const { approaches } = pathPass({
    roads,
    ground,
    bridgeEnds: new Set(),
    profiler,
    zAt: profiler.zAt,
    rail: { railRoad: [], roadBounds: () => [] },
    overpasses: roadLevels({
      roads,
      ground,
      fitted: (l) => profiler.zOf.has(l),
      zAt: profiler.zAt,
    }),
    levelAt: () => undefined,
    waterTop: () => undefined,
  })
  return (r: RoadF) => approaches.lines.get(r) ?? profiler.denseOf.get(r)!
}
const way = (
  id: number,
  cls: RoadF["cls"],
  pts: ReadonlyArray<V>,
  more: Partial<RoadF> = {},
): RoadF => ({ id, cls, w: 1.5, surface: "asphalt", private: false, pts, ...more })

// Regression (#247): the footway 1419380935 leaves the lift that Vezzano Ligure's subway stub
// 1419380934 ends at, back over the subway, and set out from the stub's floor 4 m under the street.
test("pathPass: a footway leaving a lift over the bore that ends at it stays on the street", () => {
  const stair = way(1, "steps", [v(-12, 0, "s"), v(0, 0, "a")]),
    subway = way(2, "path", [v(0, 0, "a"), v(30, 0, "b")], { tunnel: true, layer: -1 }),
    out = way(3, "steps", [v(30, 0, "b"), v(42, 0, "t")]),
    stub = way(4, "path", [v(15, 0, "m"), v(15, 2.4, "lift")], { tunnel: true, layer: -1 }),
    street = way(5, "path", [v(15, 2.4, "lift"), v(15, -4, "e")])
  const crossed = { ...subway, pts: [v(0, 0, "a"), v(15, 0, "m"), v(30, 0, "b")] }
  const osm = {
    nodes: new Map([["lift", { id: "lift", lat: 0, lon: 0, tags: { highway: "elevator" } }]]),
    ways: new Map(),
    relations: new Map(),
  }
  const roads = indoorEnds(osm, [stair, crossed, out, stub, street]),
    line = passed(roads, () => 100)
  const low = Math.max(...line(roads[1]!).z.map((z) => z!), ...line(roads[3]!).z.map((z) => z!)),
    high = Math.min(...line(roads[4]!).z.map((z) => z ?? 100))
  assert.ok(high >= 100 - 1e-6, `the footway at ${high.toFixed(2)} m`)
  assert.ok(high - low > 2.5, `${(high - low).toFixed(2)} m over the bore`)
  const [floor, landing] = line(roads[3]!).z
  assert.equal(landing, floor, "the stub's landing at the lift level with the subway")
})

// Regression (#247): the goods lifts' bridges 838329916 and 838329918 fell from their hillside
// toward the ground under their open ends, 3.8 m in 12.7 m.
test("pathPass: a bridge ending at a lift runs level to it", () => {
  const bridge = way(1, "path", [v(0, 0, "a"), v(12, 0, "lift")], { bridge: true, layer: 1 }),
    path = way(2, "path", [v(-20, 0, "s"), v(0, 0, "a")])
  const osm = {
    nodes: new Map([["lift", { id: "lift", lat: 0, lon: 0, tags: { highway: "elevator" } }]]),
    ways: new Map(),
    relations: new Map(),
  }
  const roads = indoorEnds(osm, [bridge, path])
  const { z } = passed(roads, (x) => (x <= 0 ? 100 : 100 - 1.6 * x))(roads[0]!)
  assert.ok(Math.abs(z.at(-1)! - z[0]!) < 0.05, `from ${z[0]} to ${z.at(-1)} m`)
})

// Regression (#291): the arm and the footbridge it joins at a lift shared no node.
test("pathPass: an arm meets the footbridge that passes its lift at one level", () => {
  const bridge = way(1, "path", [v(-20, 0, "a"), v(0, 0, "lift"), v(20, 0, "b")], {
      bridge: true,
      layer: 1,
    }),
    arm = way(2, "path", [v(0, 0, "lift"), v(0, 12, "c")], { bridge: true, layer: 1 }),
    street = way(3, "path", [v(0, 0, "lift"), v(0, -20, "s")])
  const osm = {
    nodes: new Map([["lift", { id: "lift", lat: 0, lon: 0, tags: { highway: "elevator" } }]]),
    ways: new Map(),
    relations: new Map(),
  }
  const roads = indoorEnds(osm, [bridge, arm, street]),
    line = passed(roads, (x, y) => (Math.abs(x) >= 20 ? 100 : y >= 12 ? 98 : 90)),
    at = (r: RoadF) => {
      const { pts, z } = line(r)
      return z[pts.findIndex((p) => p.x === 0 && p.y === 0)] ?? 90
    }
  assert.ok(Math.abs(at(roads[0]!) - at(roads[1]!)) < 0.05, `${at(roads[0]!)}, ${at(roads[1]!)}`)
  assert.ok(at(roads[0]!) > 95, "neither is drawn down the shaft")
  assert.equal(at(roads[2]!), 90, "the street stays at its foot")
})

// Regression (#247): the 1.4 m bore 717088463 ends at a basement's door by Aulla, and was pinned
// there at the ground, so the landing 717088457 over it rose 2.9 m into the air to clear it.
test("pathPass: a bore ending at a door ends under the ground, and the landing over it keeps the ground at each vertex", () => {
  const down = way(1, "steps", [v(-8, 0, "s"), v(0, 0, "a")]),
    bore = way(2, "path", [v(0, 0, "a"), v(1.4, 0, "door")], { tunnel: true, layer: -1 }),
    landing = way(3, "path", [v(1.1, 0.8, "p"), v(0.6, 0.9, "q"), v(0.5, -0.6, "r")])
  const osm = {
    nodes: new Map([["door", { id: "door", lat: 0, lon: 0, tags: { entrance: "service" } }]]),
    ways: new Map(),
    relations: new Map(),
  }
  const roads = indoorEnds(osm, [down, bore, landing]),
    line = passed(roads, () => 100)
  assert.ok(Math.max(...line(roads[1]!).z.map((z) => z!)) <= 96 + 1e-6, "the bore a clearance down")
  assert.deepEqual(
    line(roads[2]!).z,
    [100, 100, 100],
    "the landing on the ground, not the grid the steps sink",
  )
})
