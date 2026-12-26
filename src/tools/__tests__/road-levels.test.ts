import assert from "node:assert/strict"
import { test } from "node:test"

import { footReach } from "../../sim/map/kinds.ts"
import type { Linear } from "../chains.ts"
import { CORRIDOR, walkSide } from "../deck-space.ts"
import type { RoadF } from "../features.ts"
import type { V } from "../geometry.ts"
import type { Bound } from "../profiles.ts"
import { passesOver, roadLevels, TWINS } from "../road-levels.ts"

const v = (x: number, y: number, id?: string): V => (id === undefined ? { x, y } : { x, y, id })
const road = (
  id: number,
  cls: RoadF["cls"],
  pts: ReadonlyArray<V>,
  more: Partial<RoadF> = {},
): RoadF => ({
  id,
  cls,
  w: 6,
  surface: "asphalt",
  private: false,
  pts,
  ...more,
})
// Ground flat at 100 m. A motorway bridge along y 0 over x 0–200 crosses three local roads at
// x 50, 100 and 150; a trunk tunnel along y 50 runs under a residential street at x 100; a service
// road at grade crosses a service tunnel (a car park's ramp) at x 300.
const motorway = road(1, "motorway", [v(0, 0), v(200, 0)], { bridge: true })
const under = road(2, "residential", [v(50, -30), v(50, 30)])
const tagged = road(3, "residential", [v(100, -30), v(100, 30)], { maxheight: 3.2 })
const path = road(4, "path", [v(150, -30), v(150, 30)])
const trunk = road(5, "trunk", [v(0, 50), v(200, 50)], { tunnel: true })
const street = road(6, "residential", [v(100, 20), v(100, 80)])
const square = road(7, "service", [v(300, -30), v(300, 30)])
const ramp = road(8, "service", [v(270, 0), v(330, 0)], { tunnel: true })
// A footway at grade over a car park's aisle (2.1 m clear) at x 400; a footbridge over a residential
// street at x 500; a path at grade over a path's underpass at x 600; a footbridge over a path at x 700.
const footway = road(9, "path", [v(400, -30), v(400, 30)])
const aisle = road(10, "service", [v(370, 0), v(430, 0)], { tunnel: true, maxheight: 2.1 })
const footbridge = road(11, "path", [v(470, 0), v(530, 0)], { bridge: true })
const lane = road(12, "residential", [v(500, -30), v(500, 30)])
const over = road(13, "path", [v(600, -30), v(600, 30)])
const underpass = road(14, "path", [v(570, 0), v(630, 0)], { tunnel: true })
const steps = road(15, "steps", [v(670, 0), v(730, 0)], { bridge: true })
const below = road(16, "path", [v(700, -30), v(700, 30)])
const roads = [
  motorway,
  under,
  tagged,
  path,
  trunk,
  street,
  square,
  ramp,
  footway,
  aisle,
  footbridge,
  lane,
  over,
  underpass,
  steps,
  below,
]
const make = (fitted: ReadonlyArray<RoadF>) =>
  roadLevels({
    roads,
    ground: () => 100,
    fitted: (l: Linear) => fitted.includes(l as RoadF),
    zAt: () => 110,
  })
const zs = (bounds: ReadonlyArray<{ readonly z: number; readonly kind?: string }>) => [
  ...new Set(bounds.map((b) => `${b.kind} ${b.z.toFixed(1)}`)),
]

test("passesOver: a bridge or a road over a tunnel, on a higher OSM level", () => {
  assert.equal(passesOver({ bridge: true }, {}), true)
  assert.equal(passesOver({}, { tunnel: true }), true)
  assert.equal(passesOver({ bridge: true, layer: 1 }, { bridge: true, layer: 2 }), false)
  assert.equal(passesOver({}, {}), false)
})

// Regression: Cesena's roads crossed under its bridges with 1.25 m to spare, and a service road ran 1.6 m under a slip road
// whose bridge the junction under it held down.
test("roadLevels: a road under a bridge keeps maxheight (4 m untagged) plus a 1.5 m deck; a bridge or tunnel in an earlier pass keeps it from the other's natural level", () => {
  // A path's bridge or tunnel, or a path at grade under a road's bridge, keeps a person's clearance
  // (2.5 m) from a path, a vehicle's from a road.
  assert.deepEqual(
    make([]).over.map((o) => [o.up.id, o.down.id, o.clear]),
    [
      [1, 2, 5.5],
      [1, 3, 4.7],
      [1, 4, 4],
      [6, 5, 5.5],
      [7, 8, 5.5],
      [9, 10, 3.6],
      [11, 12, 5.5],
      [13, 14, 4],
      [15, 16, 4],
    ],
  )
  // The motorway, fitted first, rises 5.5 m (4.7 m over the tagged road) and 0.3 m of slack over the
  // local roads' natural level, every 2 m across their 6 m carriageways and 2 m past them (7
  // samples a crossing, 6 m either side), but over the path at grade, which dips under it
  // (`clearances`); its own tunnel dips as far under the street's.
  assert.deepEqual(zs(make([]).bounds([{ item: motorway }])), ["min 105.8", "min 105.0"])
  assert.equal(make([]).bounds([{ item: motorway }]).length, 2 * 7)
  assert.deepEqual(zs(make([]).bounds([{ item: trunk }])), ["max 94.2"])
  // A local road fitted after it dips under the fitted deck, and the street under the trunk's...
  assert.deepEqual(zs(make([motorway]).bounds([{ item: under }])), ["max 104.5"])
  assert.deepEqual(zs(make([motorway]).bounds([{ item: tagged }])), ["max 105.3"])
  // ...but a road at grade never rises over a tunnel, and one pass fits the square and its ramp
  // in either order: fitted first, the ramp dips under the square's natural level, as under a later
  // pass's road (issue #20: fitted first and bound by nothing, the A15's slip road 1364364906 stood
  // 0.36 m over the A12's 23487716 at grade over it), and fitted after it under its level.
  assert.deepEqual(make([trunk]).bounds([{ item: street }]), [])
  assert.deepEqual(make([ramp]).bounds([{ item: square }]), [])
  assert.deepEqual(zs(make([]).bounds([{ item: ramp }])), ["max 94.2"])
  assert.deepEqual(zs(make([square]).bounds([{ item: ramp }])), ["max 104.5"])
})

// Regression: the aisles of Aulla's covered car park (1452661267, 1452913566, 1452913567: maxheight
// 2.1) ran 0.4–2.1 m under the footways over them, and its paths' bridges and underpasses ran
// straight between their ends at the terrain's level, 0.6 m under to 0.4 m over what they cross.
test("roadLevels: a road's tunnel dips under a path at grade over it; a path's bridge or tunnel, fitted after every road, keeps its clearance from the way it crosses and binds no road", () => {
  // The aisle 2.1 m plus the deck under the footway's natural level, less the slack.
  assert.deepEqual(zs(make([]).bounds([{ item: aisle }])), ["max 96.1"])
  // A footbridge 5.5 m over the fitted street; the street takes nothing from it.
  assert.deepEqual(zs(make([lane]).bounds([{ item: footbridge }])), ["min 115.5"])
  assert.deepEqual(make([]).bounds([{ item: lane }]), [])
  // A path's underpass and bridge keep a person's 2.5 m and the deck from a path at grade's natural level.
  assert.deepEqual(zs(make([]).bounds([{ item: underpass }])), ["max 95.7"])
  assert.deepEqual(zs(make([]).bounds([{ item: steps }])), ["min 104.3"])
})

// Regression: a path or steps at grade under a road's bridge kept the ground's level there, which
// the deck's approaches' cores lifted: the steps 374756566 ran 1.23 m under the A15's deck at Santo
// Stefano di Magra, and the path 205452561 2.25 m under the A12's, 6 m over its natural level.
test("roadLevels: a path or steps at grade keeps its clearance under a fitted bridge over it and over a fitted tunnel under it, across the other's carriageway", () => {
  // Under the motorway's 6 m deck at 110 m, 4 m (a person's 2.5 m and the deck) every 2 m along it
  // as far off the deck's line as its walk walls read a way under it, and a step of 2 m past that.
  const [crossing] = make([motorway]).clearances().get(path)!,
    kept = crossing!.bounds,
    walls = walkSide(motorway) + footReach(path.cls, path.w) + CORRIDOR
  assert.deepEqual(zs(kept), ["max 106.0"])
  // Under it, those within that reach.
  assert.deepEqual(
    crossing!.under,
    kept.filter((b) => Math.abs(b.y) <= walls),
  )
  const ys = kept.map((b) => b.y)
  assert.deepEqual(
    ys,
    ys.map((_, k) => 2 * k + ys[0]!),
  )
  assert.ok(ys[0]! <= -walls && ys.at(-1)! >= walls, `${ys} past ${walls}`)
  assert.ok(ys[0]! >= -walls - 4 && ys.at(-1)! <= walls + 4, `${ys} within a step past ${walls}`)
  // Over the fitted underpass, the same clearance over it; unfitted, none.
  assert.deepEqual(zs(make([underpass]).clearances().get(over)![0]!.bounds), ["min 114.0"])
  assert.equal(make([]).clearances().has(over), false)
  assert.equal(make([]).clearances().has(path), false)
  // A road at grade keeps its own pass's bounds (`bounds`), never these.
  assert.equal(make([motorway]).clearances().has(under), false)
})

// Regression: past a deck's end the nearest point of it is that end, at the ground's level where the
// deck meets it: the sidewalk 1473703399 by the SS62 at Sarzana, 5.8 m past the end of the sidewalk
// bridge 1474250671, took its 4 m under that ground and dug 4.4 m under the terrain.
test("roadLevels: a path or steps at grade keeps a clearance only abeam of the deck or the bore, never past its end", () => {
  // A footbridge's deck from (0, 0) east to (30, 0), its west end on the ground, and a path at
  // grade crossing under it 2 m in from that end, slanting north-east at 1 in 2.
  const deck = road(40, "path", [v(0, 0), v(30, 0)], { bridge: true, w: 2 })
  const slant = road(41, "path", [v(-18, -10), v(22, 10)], { w: 1.5 })
  const [crossing] = roadLevels({
    roads: [deck, slant],
    ground: () => 100,
    fitted: (l: Linear) => l === deck,
    zAt: () => 100,
  })
    .clearances()
    .get(slant)!
  assert.ok(crossing!.bounds.length > 0, "abeam of it")
  assert.ok(
    crossing!.bounds.every((b) => b.x > 0),
    `none west of its end: ${crossing!.bounds.map((b) => b.x.toFixed(1))}`,
  )
})

test("roadLevels: a path's bridge ending on a road's deck of its OSM level takes the deck's level there", () => {
  // A primary road's 10 m bridge along y 0 over x 0–100; a sidewalk drawn as its own 1.5 m bridge
  // 5.5 m beside it (their carriageways overlap by 0.25 m), from x 50 to 150, past the road's end.
  const deck = road(30, "primary", [v(0, 0), v(100, 0)], { bridge: true, w: 10 })
  const sidewalk = road(31, "path", [v(50, 5.5), v(150, 5.5)], { bridge: true, w: 1.5 })
  const { deckUnder } = roadLevels({
    roads: [deck, sidewalk],
    ground: () => 100,
    fitted: (l: Linear) => l === deck,
    zAt: () => 110,
  })
  assert.equal(deckUnder(sidewalk.pts[0]!, sidewalk), 110)
  assert.equal(deckUnder(sidewalk.pts[1]!, sidewalk), undefined, "past the deck's end")
  assert.equal(deckUnder(sidewalk.pts[0]!, { ...sidewalk, layer: 2 }), undefined, "over it")
  // Of any level, as a dead end reads it (path-pass.ts): the sidewalk 1474250671 at Sarzana, tagged
  // a level under the SS62's bridge it is drawn along, ended on the ground.
  assert.equal(deckUnder(sidewalk.pts[0]!, { ...sidewalk, layer: 2 }, true), 110)
})

// Regression: Pontremoli's footbridge 697178905 runs along the 5.2 m bridge 81988655 over the Magra,
// 3.2 m off its centreline, its west end 0.2 m before the deck's start and its east end 3.5 m off it,
// a few centimetres past the sum of their half-widths (3.35 m): both ends took the ground of the
// bank, 4 to 6 m under the deck, and the footway leading on from its east end climbed 74%.
test("roadLevels: a sidewalk drawn as its own bridge ends on its road's deck where it stands within a walker's reach of it, flush with the deck's end or not", () => {
  const deck = road(32, "tertiary", [v(0, 0), v(100, 0)], { bridge: true, w: 5.2 })
  const flush = road(33, "path", [v(-0.2, 3.2), v(40, 3.5)], { bridge: true, w: 1.5 })
  const apart = road(34, "path", [v(-0.2, 5.2), v(40, 5.2)], { bridge: true, w: 1.5 })
  const { deckUnder } = roadLevels({
    roads: [deck, flush, apart],
    ground: () => 100,
    fitted: (l: Linear) => l === deck,
    zAt: () => 110,
  })
  assert.equal(deckUnder(flush.pts[0]!, flush), 110, "0.2 m before the deck's start")
  assert.equal(deckUnder(flush.pts[1]!, flush), 110, "3.5 m off the deck's line")
  assert.equal(deckUnder(apart.pts[0]!, apart), undefined, "5.2 m off it: a footbridge of its own")
})

// Regression: the SR445's loop at Gassano runs under its own bridge 13.6 m from where it leaves it;
// one chain held both, so neither was bound and the bridge stood 0.85 m over the loop.
test("roadLevels: a chain over itself is bound from one natural level, the bridge clear over the road below it", () => {
  // Ground flat at 100 m. A bridge from E to W, then a loop from W round south and back north,
  // under the bridge 14 m from W; the same loop, at grade, over a tunnel that leaves it.
  const loop = (bridge: boolean) => {
    const over = road(10, "primary", [v(80, 0, "E"), v(0, 0, "W")], bridge ? { bridge: true } : {})
    const under = road(
      11,
      "primary",
      [v(0, 0, "W"), v(-30, -30), v(0, -60), v(14, -30), v(14, 20)],
      bridge ? {} : { tunnel: true },
    )
    const levels = roadLevels({
      roads: [over, under],
      ground: () => 100,
      fitted: () => false,
      zAt: () => 110,
    })
    const bounds = levels.bounds([{ item: over }, { item: under }])
    assert.equal(bounds.length, 2 * 7, "across the other's carriageway, on each road")
    return zs(bounds)
  }
  // The road below stays at most 0.3 m over its natural level, and the bridge 5.5 m over that...
  assert.deepEqual(loop(true), ["max 100.3", "min 105.8"])
  // ...or, over its own tunnel, the road at grade keeps 0.3 m under its natural level at least,
  // the tunnel 5.5 m under that.
  assert.deepEqual(loop(false), ["max 94.2", "min 99.7"])
})

// Regression: the A15's two carriageways north of the Aulla junction (136455102, 491154922), each
// fitted alone, overlap in plan by up to 2.8 m with their decks 1.2–2.7 m apart, and each one's
// parapet stopped the cars on the other.
test("roadLevels: two oneway carriageways of one road overlapping in plan keep within TWINS of each other there, the one fitted second bound", () => {
  // Two 10 m motorway carriageways of the A15 9 m apart (their carriageways overlap by 1 m), and
  // one of the A12 another 9 m on; and the A15's second carriageway once more, sharing a node.
  const a = road(20, "motorway", [v(0, 0, "a0"), v(200, 0)], { oneway: true, ref: "A15", w: 10 })
  const b = road(21, "motorway", [v(0, 9), v(200, 9)], { oneway: true, ref: "A15", w: 10 })
  const c = road(22, "motorway", [v(0, 18), v(200, 18)], { oneway: true, ref: "A12", w: 10 })
  const joined = road(23, "motorway", [v(0, 0, "a0"), v(0, 9), v(200, 9)], {
    oneway: true,
    ref: "A15",
    w: 10,
  })
  const levels = (all: ReadonlyArray<RoadF>, fitted: ReadonlyArray<RoadF>) =>
    roadLevels({
      roads: all,
      ground: () => 100,
      fitted: (l: Linear) => fitted.includes(l as RoadF),
      zAt: () => 110,
    })
  const bound = levels([a, b, c], [a]).bounds([{ item: b }])
  assert.deepEqual(zs(bound), [
    `min ${(110 - TWINS).toFixed(1)}`,
    `max ${(110 + TWINS).toFixed(1)}`,
  ])
  assert.equal(bound.length, 2 * 101, "both bounds every 2 m along the 200 m it overlaps")
  assert.deepEqual(levels([a, b, c], []).bounds([{ item: b }]), [], "the first not fitted yet")
  assert.deepEqual(levels([a, b, c], [b]).bounds([{ item: c }]), [], "another road's")
  assert.deepEqual(levels([a, joined], [a]).bounds([{ item: joined }]), [], "a node shared")
})

// Regression (review of #19): the A15's Parma carriageway's bridge at Calcinara (136414830) overlaps
// its twin's (31135803) midway alone; its ends, bound through it along its slope before the fit,
// stood 5.1 m under its twin's and 5.4 m over it, and its approach sagged 8.1 m under it.
test("roadLevels: a carriageway's deck or bore overlapping its twin anywhere keeps its ends within TWINS of the twin's level abeam of them", () => {
  // A 10 m carriageway's bridge along y 0, fitted climbing 5% east; its twin's, of two pieces, from
  // (50, 12) to (150, 12) by (100, 9), overlapping it only round x 100.
  const shared = { oneway: true, ref: "A15", w: 10, bridge: true } as const
  const a = road(60, "motorway", [v(0, 0), v(200, 0)], shared)
  const b0 = road(61, "motorway", [v(50, 12, "b0"), v(100, 9, "j")], shared)
  const b1 = road(62, "motorway", [v(100, 9, "j"), v(150, 12, "b1")], shared)
  const bounds = roadLevels({
    roads: [a, b0, b1],
    ground: () => 100,
    fitted: (l: Linear) => l === a,
    zAt: (_, s) => 100 + 0.05 * s,
  }).bounds([{ item: b0 }, { item: b1 }])
  // Its ends alone, each within TWINS of the twin's level abeam of it (102.5 and 107.5 m).
  assert.deepEqual(
    bounds.map((b) => [b.x, b.y, b.kind, b.z.toFixed(2), b.on]),
    [
      [50, 12, "min", (102.5 - TWINS).toFixed(2), b0],
      [50, 12, "max", (102.5 + TWINS).toFixed(2), b0],
      [150, 12, "min", (107.5 - TWINS).toFixed(2), b1],
      [150, 12, "max", (107.5 + TWINS).toFixed(2), b1],
    ],
  )
})

// Regression (review of #19): the A15's bridge 136455101 kept 5.5 m over the track 491154920 under
// it at the crossing of their centrelines alone, and 5.23 m 5 m from it, under the deck's edge.
test("roadLevels: a way crossing another on two levels keeps the clearance across the other's carriageway, from its level there", () => {
  // Ground flat at 100 m. A 12 m motorway along y 0, fitted climbing 5% east, crossed at x 100 by
  // a residential road at 45°: the motorway a bridge over the road, or the road a bridge over it.
  const lane = (bridge: boolean) =>
    road(52, "residential", [v(70, -30), v(130, 30)], bridge ? { bridge: true } : {})
  const bounds = (deck: boolean) => {
    const motorway = road(
        50,
        "motorway",
        [v(0, 0), v(200, 0)],
        deck ? { bridge: true, w: 12 } : { w: 12 },
      ),
      other = lane(!deck)
    return roadLevels({
      roads: [motorway, other],
      ground: () => 100,
      fitted: (l: Linear) => l === motorway,
      zAt: (_, s) => 100 + 0.05 * s,
    }).bounds([{ item: other }])
  }
  // Wherever the road runs under or over the motorway's carriageway (6 m either side of its
  // centreline, 8.5 m along the road at 45°) and SPREAD (2 m) past that, it keeps 5.5 m from the
  // motorway's level abeam of it: under its deck, or over it on its own.
  const reach = (b: ReadonlyArray<Bound>) => Math.max(...b.map((p) => Math.hypot(p.x - 100, p.y)))
  for (const [deck, kind, clear] of [
    [true, "max", -5.5],
    [false, "min", 5.5],
  ] as const) {
    const b = bounds(deck)
    assert.ok(reach(b) >= 6 * Math.SQRT2 + 2, `reaches ${reach(b).toFixed(1)} m`)
    for (const p of b) {
      assert.equal(p.kind, kind)
      assert.ok(Math.abs(p.z - (100 + 0.05 * p.x + clear)) < 1e-9, `${p.z} at ${p.x}`)
    }
  }
})

// Regression (review of #19): a path's tunnel over a road's took no clearance from it, nor one bore
// over another of its own pass fitted before it: only a bridge rose over a fitted way below.
test("roadLevels: a tunnel over a fitted way's tunnel rises its clearance over it", () => {
  // Ground flat at 100 m: a bore along y 0 at layer −2, fitted at 90 m, crossed at x 50 by one at
  // layer −1.
  const bores = (upper: RoadF["cls"], lower: RoadF["cls"]) => {
    const low = road(40, lower, [v(0, 0), v(100, 0)], { tunnel: true, layer: -2 })
    const high = road(41, upper, [v(50, -50), v(50, 50)], { tunnel: true, layer: -1 })
    const levels = roadLevels({
      roads: [low, high],
      ground: () => 100,
      fitted: (l: Linear) => l === low,
      zAt: () => 90,
    })
    return zs(levels.bounds([{ item: high }]))
  }
  // A road's bore under it keeps a vehicle's 4 m, a path's a person's 2.5 m, and the deck.
  assert.deepEqual(bores("path", "residential"), ["min 95.5"])
  assert.deepEqual(bores("path", "path"), ["min 94.0"])
  assert.deepEqual(bores("residential", "residential"), ["min 95.5"])
})

// Regression (#21): once the coast made the A12's carriageways the longest chains of the motorway
// pass, they were fitted before the A15's, and its junctions, pinned, kept it from dipping under their
// deck 84164887 by more than 4.4 m: 5.28 m under it, over the 5.5 m a motorway bridge keeps.
test("roadLevels: the chain under a bridge of a chain fitted before it, short of its clearance, is found, and the bridges then rise over it from its natural level", () => {
  // Two carriageways' bridges along y ±10 over a motorway along x 100, all of one pass.
  const east = road(50, "motorway", [v(0, -10), v(200, -10)], { bridge: true, w: 10 })
  const west = road(51, "motorway", [v(0, 10), v(200, 10)], { bridge: true, w: 10 })
  const under = road(52, "motorway", [v(100, -100), v(100, 100)], { w: 10 })
  const chains = [[{ item: east }], [{ item: west }], [{ item: under }]]
  const levels = (gap: number, fitted: ReadonlyArray<RoadF>) =>
    roadLevels({
      roads: [east, west, under],
      ground: () => 100,
      fitted: (l: Linear) => fitted.includes(l as RoadF),
      zAt: (l: Linear) => (l === under ? 100 : 100 + gap),
    })
  const order = (rank: ReadonlyArray<number>) => (c: (typeof chains)[number]) =>
    rank[chains.indexOf(c)]!
  // The bridges fitted first and 0.2 m short of the 5.5 m: the road under them is found.
  const all = [east, west, under]
  assert.deepEqual(levels(5.3, all).unmet(chains, order([0, 1, 2])), [chains[2]])
  // Clear of it, or the road fitted before them: none.
  assert.deepEqual(levels(5.45, all).unmet(chains, order([0, 1, 2])), [])
  assert.deepEqual(levels(5.3, all).unmet(chains, order([1, 2, 0])), [])
  // A bridge fitted before a road of its pass is bound by nothing; once it rises over that road, from
  // its natural level and 0.3 m of slack, both carriageways' bridges do.
  const refit = levels(5.3, [])
  assert.deepEqual(refit.bounds([{ item: east }]), [])
  refit.rise(chains[2]!)
  for (const deck of [east, west]) {
    const zs = refit.bounds([{ item: deck }]).map((b) => b.z)
    assert.ok(zs.length > 0 && zs.every((z) => Math.abs(z - (100 + 0.3 + 5.5)) < 1e-9), `${zs}`)
  }
})

// Regression (issue #245): Sarzana's road 491595994, 9.8 m wide, runs beside the A15's 11.4 m viaduct
// 156568131, 6.35 m off its line: outside its half-width, it took no bound, and ran at its level.
test("roadLevels: a road running along under a bridge's edge, its nearer lane's middle under it, keeps the clearance as one crossing it does", () => {
  const deck = road(60, "motorway", [v(0, 0, "a"), v(100, 0, "b")], { bridge: true, w: 12 })
  /** A road at grade 8 m wide along y `y`, from x 20 to x 80. */
  const lane = (y: number, more: Partial<RoadF> = {}) =>
    road(61, "residential", [v(20, y), v(80, y)], { w: 8, ...more })
  const bounds = (up: RoadF, down: RoadF, first: RoadF, more: ReadonlyArray<RoadF> = []) =>
    roadLevels({
      roads: [up, down, ...more],
      ground: () => 100,
      fitted: (l: Linear) => l === first,
      zAt: () => 110,
    }).bounds([{ item: first === up ? down : up }])
  // The deck's half-width and a quarter of the road's, 8 m, is as far as it is under the deck.
  const under = bounds(deck, lane(7.9), deck)
  assert.deepEqual(zs(under), ["max 104.5"])
  assert.deepEqual(
    [Math.min(...under.map((b) => b.x)), Math.max(...under.map((b) => b.x))],
    [20, 80],
  )
  assert.deepEqual(bounds(deck, lane(8.1), deck), [])
  // A bridge fitted after the road climbs over it; one fitted before it takes nothing from it.
  const low = lane(7)
  assert.deepEqual(zs(bounds(deck, low, low)), ["min 115.5"])
  assert.deepEqual(
    roadLevels({ roads: [deck, low], ground: () => 100, fitted: () => false, zAt: () => 0 }).bounds(
      [{ item: deck }],
    ),
    [],
  )
  // None on a road that meets the deck at a node, nor on one beside the deck's end alone, where it
  // still meets the ground, unless the bridge goes on from there.
  const ramp = road(62, "residential", [v(100, 0, "b"), v(80, 7), v(20, 7)], { w: 8 })
  assert.deepEqual(bounds(deck, ramp, deck), [])
  const atEnd = road(63, "residential", [v(97, 7), v(97, 60)], { w: 8 })
  assert.deepEqual(bounds(deck, atEnd, deck), [])
  const next = road(64, "motorway", [v(100, 0, "b"), v(200, 0, "c")], { bridge: true, w: 12 })
  assert.deepEqual(zs(bounds(deck, atEnd, deck, [next])), ["max 104.5"])
  // Nor on the other carriageway of the deck's road, at grade beside its viaduct.
  const viaduct = { ...deck, oneway: true as const, ref: "A15" }
  const beside = (ref: string) => bounds(viaduct, lane(7, { oneway: true, ref }), viaduct)
  assert.deepEqual(beside("A15"), [])
  assert.deepEqual(zs(beside("SP1")), ["max 104.5"])
  // Nor where it leads onto another bridge level with the deck, a footbridge beside a road's: it is
  // on their level there, unless the deck passes over that bridge too.
  const onto = road(65, "track", [v(20, 40), v(40, 7), v(60, 7, "f")], { w: 8 })
  const foot = (layer: number) =>
    road(66, "path", [v(60, 7, "f"), v(80, 7)], { bridge: true, layer, w: 1.5 })
  const over = { ...deck, layer: 2 }
  assert.deepEqual(bounds(over, onto, over, [foot(2)]), [])
  // As well where they meet between the footbridge's ends.
  const through = road(67, "path", [v(50, 7), v(60, 7, "f"), v(80, 7)], {
    bridge: true,
    layer: 2,
    w: 1.5,
  })
  assert.deepEqual(bounds(over, onto, over, [through]), [])
  assert.deepEqual(zs(bounds(over, onto, over, [foot(1)])), ["max 104.5"])
  // One that crosses under the deck and then runs on along its edge keeps the clearance there too,
  // which its crossing's bounds end short of; one that crosses it and leaves takes no more.
  const xs = (down: RoadF) => {
    const [least, most] = [Math.min, Math.max].map((f) =>
      f(...bounds(deck, down, deck).map((b) => b.x)),
    )
    return [Math.round(least!), Math.round(most!)]
  }
  const along = road(68, "residential", [v(30, -40), v(40, 7), v(80, 7)], { w: 8 })
  assert.equal(xs(along)[1], 80)
  const across = road(69, "residential", [v(40, -40), v(40, 40)], { w: 8 })
  assert.equal(bounds(deck, across, deck).filter((b) => b.pulls === false).length, 0)
  // Nor on a path beside it, which follows its own rule.
  assert.deepEqual(bounds(deck, { ...lane(7), cls: "path" }, deck), [])
})

// Regression (#247): the footbridge 93746169 leaves Via Aurelia over the footway 1423036800, 3.4 m
// off the primary's centreline inside its 9.2 m carriageway: the bridge rose 4.7 m in 5 m to clear
// it, and it dipped 1.5 m under the road.
test("roadLevels: a path inside the carriageway of the road a footbridge leaves is no crossing under it", () => {
  const aurelia = road(1, "primary", [v(-40, 0), v(0, 0, "a"), v(40, 0)], { w: 9.2 }),
    bridge = road(2, "path", [v(0, 0, "a"), v(0, 60)], { bridge: true }),
    sidewalk = road(3, "path", [v(-40, 3.4), v(40, 3.4)]),
    beyond = road(4, "path", [v(-40, 20), v(40, 20)])
  const over = (roads: ReadonlyArray<RoadF>) =>
    roadLevels({ roads, ground: () => 100, fitted: () => false, zAt: () => 100 }).over.map((o) => [
      o.up.id,
      o.down.id,
    ])
  assert.deepEqual(over([aurelia, bridge, sidewalk, beyond]), [[2, 4]])
  // Beside a road the bridge does not leave, it is a crossing, as the road is.
  const apart = { ...aurelia, pts: [v(-40, 0), v(40, 0)] }
  assert.deepEqual(over([apart, bridge, sidewalk]), [
    [2, 1],
    [2, 3],
  ])
})

// Where issue #245's rule for a road under a deck's edge meets issue #247's two for paths: a bridge
// with a road along under its edge and a path across it, and a footbridge leaving that road over its
// sidewalk.
test("roadLevels: beside one deck, the road under its edge dips and the path across it reads the deck's top, neither taking the other's level", () => {
  const deck = road(70, "residential", [v(0, 0, "a"), v(100, 0, "b")], {
      bridge: true,
      layer: 2,
      w: 12,
    }),
    lane = road(71, "residential", [v(20, 7), v(60, 7, "f"), v(80, 7)], { w: 8 }),
    bank = road(72, "path", [v(50, -30), v(50, 30)], { w: 1.5 }),
    foot = road(73, "path", [v(60, 7, "f"), v(60, 60)], { bridge: true, w: 1.5 }),
    sidewalk = road(74, "path", [v(20, 10), v(80, 10)], { w: 1.5 })
  const levels = (up: RoadF) =>
    roadLevels({
      roads: [up, lane, bank, foot, sidewalk],
      ground: () => 100,
      fitted: (l: Linear) => l === up,
      zAt: () => 100.2,
    })
  const { over, bounds, clearances } = levels(deck)
  assert.deepEqual(
    over.map((o) => [o.up.id, o.down.id, o.beside]),
    [
      [70, 72, false],
      [70, 71, true],
    ],
  )
  assert.deepEqual(new Set(zs(bounds([{ item: lane }]))), new Set(["max 94.7"]))
  // The road takes no level a path may run over: only the path's clearance has the deck's top.
  const kept = clearances()
  assert.deepEqual([...kept.keys()], [bank])
  assert.deepEqual(new Set(kept.get(bank)![0]!.deck.map((b) => b.z)), new Set([100.2]))
  assert.deepEqual(new Set(zs(kept.get(bank)![0]!.bounds)), new Set(["max 96.2"]))
  // On the footbridge's own level the road keeps its own, and the path still reads the deck.
  const level = levels({ ...deck, layer: 1 })
  assert.deepEqual(level.bounds([{ item: lane }]), [])
  assert.deepEqual([...level.clearances().keys()], [bank])
})
