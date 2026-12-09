import assert from "node:assert/strict"
import { test } from "node:test"

import type { RailF, RoadF, WaterF } from "../features.ts"
import type { V } from "../geometry.ts"
import type { Profile } from "../profile-fit.ts"
import { makeProfiler } from "../profiles.ts"
import { railLevels } from "../rail-levels.ts"

const v = (x: number, y: number, id?: string): V => (id === undefined ? { x, y } : { x, y, id })
const road = (id: number, pts: ReadonlyArray<V>, more: Partial<RoadF> = {}): RoadF => ({
  id,
  cls: "residential",
  w: 6,
  surface: "asphalt",
  private: false,
  pts,
  ...more,
})
const stream = (id: number, w: number, x: number): WaterF => ({
  id,
  kind: "stream",
  w,
  bed: w,
  depth: 1,
  pts: [v(x, -50), v(x, 50)],
  from: 0,
})
// The rail along y 0: at grade to x 100, a bridge over x 100–300, at grade on. Ground is flat at
// 100 m but for the 7 m deep cutting the road bridge at x 350 spans; the rail stands at 110 m
// wherever a road's bound reads it.
const atGrade: RailF = { id: 1, pts: [v(0, 0), v(50, 0, "lc"), v(100, 0, "b0")] }
const bridge: RailF = { id: 2, bridge: true, pts: [v(100, 0, "b0"), v(300, 0, "b1")] }
const beyond: RailF = { id: 3, pts: [v(300, 0, "b1"), v(400, 0)] }
const roads = [
  road(10, [v(50, -20), v(50, 0, "lc"), v(50, 20)]), // a level crossing
  road(11, [v(150, -20), v(150, 20)], { maxheight: 3.2 }), // a tagged underpass
  road(12, [v(200, -20), v(200, 20)]), // an untagged one
  road(13, [v(350, -20), v(350, 20)], { bridge: true }), // a road bridge over the track
]
// A 2 m stream, an 8 m river and a 4 m stream (the named streams' width, unmeasured).
const water = [stream(20, 2, 250), stream(21, 8, 270), stream(22, 4, 230)]
const wp: Array<Profile> = water.map(() => ({
  x: [0, 0],
  y: [-50, 50],
  s: [0, 100],
  z: Float64Array.from([99, 99]),
  vertexSample: [0, 1],
}))
const levels = railLevels({
  allRail: [atGrade, bridge, beyond],
  roads,
  water,
  wp,
  ground: (x, y) => (Math.abs(x - 350) < 10 && Math.abs(y) < 5 ? 93 : 100),
  zAt: () => 110,
})
const rail = [atGrade, bridge, beyond].map((item) => ({ item }))
const at = (x: number) => levels.railBounds(rail).filter((b) => b.x === x)

// Regression: an exact pin over a tagged underpass held the line 2.7 m low, the Equi Terme overpass left the train's roof
// 0.46 m in its deck, and level crossings pinned the rail to each road's natural level, a V of up to 5 %.
test("railLevels bounds the rail over a tagged underpass from below, under a road bridge from above, and never pins it at a level crossing", () => {
  // A maxheight sign gives the least clearance: the rail at least 3.2 + 1.5 m over the road's
  // level, the road at least that far under the rail (an exact pin held the line 2.7 m low).
  assert.deepEqual(at(150), [{ x: 150, y: 0, z: 104.7, kind: "min" }])
  assert.deepEqual(levels.roadBounds([{ item: roads[1]! }]), [
    { x: 150, y: 0, z: 105.3, kind: "max" },
  ])
  // An untagged underpass bounds only its road, 4 + 1.5 m under the rail.
  assert.deepEqual(at(200), [])
  assert.deepEqual(levels.roadBounds([{ item: roads[2]! }]), [
    { x: 200, y: 0, z: 104.5, kind: "max" },
  ])
  // Under a road bridge the train clears the deck: the rail 5.5 m under the deck's ground-level
  // line, the road 5.5 m over the rail (the Equi Terme overpass left the roof 0.46 m in the deck).
  assert.deepEqual(at(350), [{ x: 350, y: 0, z: 94.5, kind: "max" }])
  assert.deepEqual(levels.roadBounds([{ item: roads[3]! }]), [
    { x: 350, y: 0, z: 115.5, kind: "min" },
  ])
  // The level crossing pins nothing on the rail: the road meets it there (a V of up to 5% before).
  assert.deepEqual(at(50), [])
  assert.equal(levels.levels.length, 1)
  // Over the 8 m river the rail keeps 3 m; over the 2 m and the 4 m streams the line keeps its
  // level (the Canale di Campiglia's 6.7 m bridge by Gassano lifted the line 1.9 m, a 4.1 % bend).
  assert.deepEqual(at(270), [{ x: 270, y: 0, z: 102, kind: "min" }])
  assert.deepEqual(at(250), [])
  assert.deepEqual(at(230), [])
})

// Regression: the line between the ends' ground of the SR445's 396 m viaduct north of Gragnola, down in the valley, held the
// line 12 m under its ground; a 22 m bridge by Gassano, 4.7 m over the track's ground, dipped it 0.8 m in a V.
test("railLevels never holds the rail under the ground where a road bridge crosses it: the road rises over it instead", () => {
  // A viaduct whose ends lie 10 m under the track's ground, and a bridge whose ends stand 4 m over it.
  for (const ends of [90, 104]) {
    const over = road(14, [v(350, -200), v(350, 200)], { bridge: true })
    const at = railLevels({
      allRail: [atGrade, bridge, beyond],
      roads: [over],
      water: [],
      wp: [],
      ground: (_x, y) => (Math.abs(y) > 100 ? ends : 100),
      zAt: () => 110,
    })
    assert.deepEqual(
      at.railBounds(rail).filter((b) => b.x === 350),
      [{ x: 350, y: 0, z: 100, kind: "max" }],
      `ends at ${ends} m`,
    )
    assert.deepEqual(at.roadBounds([{ item: over }]), [{ x: 350, y: 0, z: 115.5, kind: "min" }])
  }
})

// Regression: Via Termo's tunnel under Vezzano Ligure's four tracks (maxheight 3.9) read its natural level, 30.5 m, off the
// ground over its 29 m bore, which is the tracks' own bank (31.4 m), and lifted all four 4.5 m into a hump over it; the seven
// tagged tunnels under Sarzana's part's tracks, Via Termo's among them, asked the rail 2.6–6.6 m over its bank.
test("railLevels bounds no rail over a road's tagged tunnel, whose ground is the bank over its bore: the road dips under the rail", () => {
  const tunnel = road(15, [v(75, -20), v(75, 20)], { tunnel: true, maxheight: 3.9 })
  const at = railLevels({
    allRail: [atGrade, bridge, beyond],
    roads: [tunnel],
    water: [],
    wp: [],
    ground: () => 100,
    zAt: () => 110,
  })
  assert.deepEqual(
    at.railBounds(rail).filter((b) => b.x === 75),
    [],
  )
  assert.deepEqual(at.roadBounds([{ item: tunnel }]), [{ x: 75, y: 0, z: 104.6, kind: "max" }])
})

// Regression: the junction at the west end of Via Ai Cappuccini's bridge 285979342 over the
// Pontremolese by Pontremoli's station, set at 236.9 m on the ground by the oneway fitted before the
// 16.9 m bridge, 4.9 m from the rail, held the deck, straight from it, 3.42 m over the rail where its
// clearance asked 5.5 m. Held at the clearance at both its ends, every bridge's end over the rail
// rose, and Cesena's Viadotto John Fitzgerald Kennedy, which cleared it, rose 4.4 m.
test("railLevels keeps a junction fitted before a road bridge over the rail no lower than the clearance less the deck's fall to it at its class's grade", () => {
  /** The level a lane at grade fitted first sets at the west end J of a deck `length` m long over the rail `cross` m from J. */
  const westEnd = (length: number, cross: number) => {
    // The rail at grade at 96 m in a cutting 4 m deep, the ground 100 m west of it and 103 m east.
    const track: RailF = { id: 1, pts: [v(cross, -50), v(cross, 50)] }
    const lane = road(30, [v(-40, 0, "S"), v(0, 0, "J")])
    const deck = road(31, [v(0, 0, "J"), v(length, 0, "K")], { bridge: true })
    const on = road(32, [v(length, 0, "K"), v(length + 40, 0)])
    const ground = (x: number) => (Math.abs(x - cross) < 3 ? 96 : x < cross ? 100 : 103)
    const levels = railLevels({
      allRail: [track],
      roads: [lane, deck, on],
      water: [],
      wp: [],
      ground,
      zAt: () => 96,
    })
    const limits = levels.roadLimits()
    const { profile, zOf } = makeProfiler(
      ground,
      [lane, deck, on].map((piece) => ({
        piece,
        grade: 0.225,
        limits: () => limits.get(piece) ?? [],
      })),
    )
    const spec = { w: 6, rank: 3, grade: 0.15, half: 20, reach: true } as const
    profile([{ item: lane, rev: false }], spec, levels.roadBounds([{ item: lane }]))
    return zOf.get(lane)!.at(-1)!
  }
  // A residential deck may fall 15% a metre (ROAD_PASSES): 5 m from the rail, J at least 101.5 −
  // 0.75 m; 30 m from it, the deck clears with J on its ground, which it keeps.
  const short = westEnd(16, 5),
    long = westEnd(40, 30)
  assert.ok(short >= 100.75 - 1e-6, `the short deck's end at ${short.toFixed(2)} m`)
  assert.ok(Math.abs(long - 100) < 0.05, `the long deck's end at ${long.toFixed(2)} m`)
})
