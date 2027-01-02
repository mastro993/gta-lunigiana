import assert from "node:assert/strict"
import { test } from "node:test"

import { ONE_LEVEL, UNDERPASS } from "../../sim/map/kinds.ts"
import { DECK } from "../chains.ts"
import type { RoadF } from "../features.ts"
import { arcLengths, type V } from "../geometry.ts"
import { makeProfiler, ROAD_PASSES } from "../profiles.ts"
import { railLevels } from "../rail-levels.ts"
import { roadLevels } from "../road-levels.ts"
import { roadLinks, roadPasses } from "../road-passes.ts"

const v = (x: number, y: number, id?: string): V => (id === undefined ? { x, y } : { x, y, id })
const road = (
  id: number,
  cls: RoadF["cls"],
  pts: ReadonlyArray<V>,
  over: Partial<RoadF> = {},
): RoadF => ({ id, cls, w: 5, surface: "asphalt", private: false, pts, ...over })

/** The least the levels check keeps a way over another by (levels.map-test.ts): ONE_LEVEL and its MARGIN. */
const APART = ONE_LEVEL + 0.5
/** What a fit keeps a road's bridge over an untagged road by, less the profiles' rounding. */
const CLEAR = UNDERPASS + DECK - 0.1

/** The levels of `roads` once every pass has fitted them on `ground`: each one's at arc length `s`, and the grade it leaves an end at. */
const fitted = (
  roads: ReadonlyArray<RoadF>,
  ground: (x: number, y: number) => number = () => 100,
) => {
  const reach = roadLinks(roads),
    profiler = makeProfiler(ground, reach.links),
    { zAt, zOf } = profiler
  roadPasses({
    roads,
    ground,
    reach,
    profiler,
    rail: railLevels({ allRail: [], roads, water: [], wp: [], ground, zAt }),
    overpasses: roadLevels({ roads, ground, fitted: (l) => zOf.has(l), zAt }),
  })
  /** The steepest a road climbs over its whole length between its vertices. */
  const climb = (r: RoadF) => {
    const s = arcLengths(r.pts),
      z = zOf.get(r)!
    return Math.max(...z.slice(1).map((q, i) => Math.abs(q - z[i]!) / (s[i + 1]! - s[i]!)))
  }
  return { zAt, climb }
}

/** The steepest grade the fit draws a road of `cls`. */
const steepest = (cls: string) => {
  const p = ROAD_PASSES.find((q) => (q.classes as ReadonlyArray<string>).includes(cls))!
  return p.grade * p.relax
}

// Regression (issue #244): the SS62's deck 301036802 at Sarzana and the service bridge 378584336, each
// a few metres from a junction a road fitted before them pinned at the ground: the link between
// climbed 72 and 83%.
test("roadPasses: a junction a road at grade sets a few metres from a later pass's deck rises until the link between them keeps its grade, the deck clear", () => {
  // The residential street along x 0 is fitted first; the service road leaves it at J, and 6 m on
  // its bridge passes over the residential street along x 26.
  const street = road(1, "residential", [v(0, -200), v(0, 0, "J"), v(0, 200)])
  const under = road(2, "residential", [v(26, -200), v(26, 200)])
  const link = road(3, "service", [v(0, 0, "J"), v(6, 0, "A")])
  const deck = road(4, "service", [v(6, 0, "A"), v(46, 0, "B")], { bridge: true })
  const on = road(5, "service", [v(46, 0, "B"), v(200, 0)])
  const { zAt, climb } = fitted([street, under, link, deck, on])
  const gap = zAt(deck, 20) - zAt(under, 200)
  assert.ok(gap > APART && gap >= CLEAR, `the deck stands ${gap.toFixed(2)} m over the street`)
  assert.ok(climb(link) <= steepest("service") + 0.02, `the link climbs ${climb(link)}`)
  assert.ok(zAt(street, 200) > 102, `the junction stands at ${zAt(street, 200)}`)
})

// Regression (issue #244): the track bridge 99473194 over the A12, both its ends junctions of roads
// fitted before it, stood 2.23 m over the motorway.
test("roadPasses: a deck between two junctions roads of an earlier pass set clears the road under it, those roads climbing to it within their grade", () => {
  const motorway = road(1, "motorway", [v(30, -300), v(30, 300)], { w: 10 })
  const west = road(2, "unclassified", [v(0, -200), v(0, 0, "J"), v(0, 200)])
  const east = road(3, "unclassified", [v(60, -200), v(60, 0, "K"), v(60, 200)])
  const deck = road(4, "track", [v(0, 0, "J"), v(60, 0, "K")], { bridge: true })
  const { zAt } = fitted([motorway, west, east, deck])
  const gap = zAt(deck, 30) - zAt(motorway, 300)
  assert.ok(gap > APART && gap >= CLEAR, `the deck stands ${gap.toFixed(2)} m over the motorway`)
  for (const r of [west, east])
    for (let s = 100; s < 300; s += 8) {
      const g = Math.abs(zAt(r, s + 8) - zAt(r, s)) / 8
      assert.ok(g <= steepest("unclassified") + 1e-6, `${r.id} climbs ${g} at ${s}`)
    }
})

// Regression (issue #244): the bore 378473973 under the SS62 (238380861) began at a junction a
// residential street had set at the ground, and the bore of two pieces 99473497 and 99473496 under the
// A12 at one two tracks had set.
test("roadPasses: a bore from a junction a road of an earlier pass set keeps its clearance under the road over it, mapped as one piece or two", () => {
  const main = road(1, "primary", [v(20, -300), v(20, 300)], { w: 8 })
  const street = road(2, "residential", [v(0, -200), v(0, 0, "J"), v(0, 200)])
  const on = road(3, "service", [v(40, 0, "A"), v(200, 0)])
  const tunnel = (id: number, pts: ReadonlyArray<V>) => road(id, "service", pts, { tunnel: true })
  const whole = tunnel(4, [v(0, 0, "J"), v(40, 0, "A")])
  const halves = [
    tunnel(5, [v(0, 0, "J"), v(10, 0, "M")]),
    tunnel(6, [v(10, 0, "M"), v(40, 0, "A")]),
  ]
  for (const [bore, at] of [
    [[whole], 20],
    [halves, 10],
  ] as const) {
    const { zAt } = fitted([main, street, ...bore, on])
    const gap = zAt(main, 300) - zAt(bore.at(-1)!, at)
    assert.ok(gap > APART && gap >= CLEAR, `${gap.toFixed(2)} m over ${bore.length} pieces`)
  }
})

// Regression: OSM ends the SS330's viaduct at Albiano (1022228595) on the face of the river's bank,
// 20 m short of the roads on its top, 6.6 m higher, and its ramps climbed there at 31 and 60%.
test("roadPasses: a bridge that ends on a bank's face stands where the roads from it climb to those on its top within their grade, straight there or past a fork", () => {
  const ground = (x: number) => (x < 0 ? 33.5 : Math.min(40, 33.5 + 0.35 * x))
  // The road at the bridge's other end is fitted before it, so it is fitted before its ramps.
  const far = road(6, "primary", [v(-300, -300), v(-300, 0, "Z"), v(-300, 300)])
  const top = road(1, "primary", [v(20, -200), v(20, 0, "J"), v(20, 10, "K"), v(20, 200)])
  const deck = road(2, "secondary", [v(-300, 0, "Z"), v(0, 0, "A")], { bridge: true })
  const ramps = [
    road(3, "secondary", [v(0, 0, "A"), v(20, 0, "J")]),
    road(4, "tertiary", [v(0, 0, "A"), v(6, 2, "F")]),
    road(5, "secondary", [v(6, 2, "F"), v(20, 10, "K")]),
  ]
  const { climb } = fitted([far, top, deck, ...ramps], ground)
  for (const r of ramps)
    assert.ok(climb(r) <= steepest("secondary") + 0.02, `the ramp ${r.id} climbs ${climb(r)}`)
})

// The chain's vertex at such an end is the piece's before the deck, not the deck's own.
test("roadPasses: a bridge past its ramp in their chain rises at the bank it ends on, not at its other end", () => {
  const ground = (x: number) => (x < 0 ? 33.5 : Math.min(55, 33.5 + 1.075 * x))
  const top = road(1, "primary", [v(20, -200), v(20, 0, "J"), v(20, 200)])
  const far = road(4, "primary", [v(-60, -300), v(-60, 0, "Z"), v(-60, 300)])
  const ramp = road(2, "residential", [v(20, 0, "J"), v(0, 0, "A")])
  const deck = road(3, "residential", [v(0, 0, "A"), v(-60, 0, "Z")], { bridge: true })
  const { zAt, climb } = fitted([top, far, ramp, deck], ground)
  assert.ok(climb(ramp) <= steepest("residential") + 0.02, `the ramp climbs ${climb(ramp)}`)
  assert.ok(zAt(deck, 60) < 40, `the deck's other end stands at ${zAt(deck, 60)}`)
})

// Cesena's 62 m service bridge 1202071335 crosses a road 10 m from one end: moved as far as the deck
// was laid short, the junction at its other end rose 8.0 m.
test("roadPasses: a junction at the end of a deck far from the road under it rises by its share alone", () => {
  const street = road(1, "residential", [v(0, -200), v(0, 0, "J"), v(0, 200)])
  const under = road(2, "residential", [v(180, -200), v(180, 200)])
  const deck = road(3, "service", [v(0, 0, "J"), v(200, 0, "B")], { bridge: true })
  const on = road(4, "service", [v(200, 0, "B"), v(400, 0)])
  const { zAt } = fitted([street, under, deck, on])
  const up = zAt(street, 200) - 100
  assert.ok(up > 0 && up < 1.5, `the junction rises ${up.toFixed(2)} m`)
  assert.ok(zAt(deck, 180) - zAt(under, 200) > APART)
})

// Regression (issue #297): the near end asked no more than the height the deck was laid short by, and
// the far end its share of it, which together left the deck short: 1202071335 stood 4.83 m over the
// road under it, of 5.5 m. Its far end alone is a junction set before it; its own road runs on
// through the near one.
test("roadPasses: a deck crossed near one end clears the road under it, both ends pinned low or the far one alone, its far end rising by its share; crossed at its middle, neither end rises past the clearance", () => {
  /** A 62 m deck from J to K over a road `at` m from J: a street of an earlier pass sets K, and J too when `pinned`, else the deck's road runs on there. */
  const crossed = (at: number, pinned: boolean) => {
    const near = pinned
      ? road(1, "residential", [v(0, -200), v(0, 0, "J"), v(0, 200)])
      : road(1, "service", [v(-200, 0), v(0, 0, "J")])
    const far = road(2, "residential", [v(62, -200), v(62, 0, "K"), v(62, 200)])
    const under = road(3, "residential", [v(at, -200), v(at, 200)])
    const deck = road(4, "service", [v(0, 0, "J"), v(62, 0, "K")], { bridge: true })
    const { zAt } = fitted([near, far, under, deck])
    return {
      gap: zAt(deck, at) - zAt(under, 200),
      ends: [zAt(near, 200) - 100, zAt(far, 200) - 100] as const,
    }
  }
  for (const pinned of [true, false]) {
    const { gap, ends } = crossed(10, pinned)
    assert.ok(gap >= CLEAR, `pinned ${pinned}: the deck stands ${gap.toFixed(2)} m over the road`)
    // Its share: the clearance by the ratio of the levers at the road's far edge, 16 m from J.
    const share = (UNDERPASS + DECK) * (16 / 46) + 0.1
    assert.ok(ends[1] > 0 && ends[1] <= share, `pinned ${pinned}: K rises ${ends[1]}`)
  }
  for (const up of crossed(31, true).ends)
    assert.ok(up <= UNDERPASS + DECK + 0.1, `an end rises ${up}`)
})

// Asked of every deck, the levels its clearance asks its ends raised the roads round the coast's
// bridge 160009179 over the A12, which clears it as first fitted, by up to 7.9 m.
test("roadPasses: a deck that clears as first fitted asks nothing of the junctions round it", () => {
  // An 80 m deck, whose hump clears the road under its middle from ends near the ground, 15 m from
  // the junction: too near for the road between to climb to an end at the clearance.
  const street = road(1, "residential", [v(0, -200), v(0, 0, "J"), v(0, 200)])
  const under = road(2, "residential", [v(55, -200), v(55, 200)])
  const link = road(3, "service", [v(0, 0, "J"), v(15, 0, "A")])
  const deck = road(4, "service", [v(15, 0, "A"), v(95, 0, "B")], { bridge: true })
  const on = road(5, "service", [v(95, 0, "B"), v(300, 0)])
  const { zAt } = fitted([street, under, link, deck, on])
  assert.ok(Math.abs(zAt(street, 200) - 100) < 1e-9, `the junction stands at ${zAt(street, 200)}`)
  assert.ok(zAt(deck, 40) - zAt(under, 200) >= CLEAR)
})
