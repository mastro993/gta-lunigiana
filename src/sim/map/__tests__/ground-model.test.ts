import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { Ops } from "@typeonce/ritmo-math"

import { type GroundRoad, groundBuckets } from "../ground-buckets.ts"
import { FLAT_GROUND } from "../ground-model.ts"
import { BORE_KERB, BORE_PAD, ROAD_LIFT, ROAD_PAD } from "../kinds.ts"
import { LIFT, road, scene } from "./ground-scenes.ts"

// The ground model's rules on hand-made scenes, with no map loaded: ground.test.ts and
// ground-slice-N.map-test.ts check that the game's tiled data answers as the whole map's does.

/** A deck 6 m wide along y = 0 from x = −50 to 50, its top at `top` m a.s.l., over ground at 100 m. */
const deckAt = (top: number) =>
  road({ from: [-50, 0], to: [50, 0], z: [top - LIFT, top - LIFT], bridge: true })

test("the terrain is the drawn mesh: each cell split along its south-west to north-east diagonal, not blended across it", () => {
  // One cell from (0, 0) to (4, 4) with only its south-east node raised a metre.
  const { terrainZ } = scene({ terrain: (x, y) => (x === 4 && y === 0 ? 101 : 100) })
  assert.equal(terrainZ(3, 1), 100.5, "south-east of the diagonal: the triangle holding that node")
  assert.equal(
    terrainZ(1, 3),
    100,
    "north-west of it: a triangle without it (bilinear gives 100.0625)",
  )
})

test("a deck within ON_DECK of the last level holds an actor over nearer ground, as on a ramp climbing over a gully; farther off the ground nearest wins", () => {
  const top = 100.6 - LIFT + LIFT,
    { groundZ, atGrade } = scene({ roads: [deckAt(100.6)] })
  assert.equal(groundZ(0, 0, 100.25), top, "the ground 0.25 m off, the deck 0.35 m off: the deck")
  assert.equal(groundZ(0, 0, 99.95), 100, "the deck 0.65 m off: the ground")
  assert.equal(groundZ(0, 0), top, "with no level to go by, the highest")
  assert.equal(atGrade(0, 0), 100, "at grade: the deck 0.6 m over the terrain is another level")
  // A deck's end lying within ON_DECK of the terrain is the ground at grade there.
  assert.equal(scene({ roads: [deckAt(100.3)] }).atGrade(0, 0), 100.3 - LIFT + LIFT)
})

test("someone on foot is on a deck out to its walkers' verge, past its carriageway, and past its ends only a wheel's reach along it", () => {
  const top = 104 - LIFT + LIFT,
    { groundZ, footZ } = scene({ roads: [deckAt(104)] })
  // The carriageway reaches 3.3 m off the line, the verge 4.3 m.
  assert.equal(groundZ(0, 4), 100, "a wheel 4 m off the line is off the deck")
  assert.equal(groundZ(0, 4, top, true), top, "on foot, on the deck's level")
  assert.equal(footZ(0, 4), top, "on foot with no level to go by: on the deck")
  assert.equal(footZ(52, 0), top, "2 m past its end: within a wheel's reach")
  assert.equal(footZ(54, 0), 100, "4 m past it: on the ground, not over the next span")
})

test("a tunnel's floor is where people walk through it, never a deck, and the terrain over it is the highest ground", () => {
  const floor = 90 - LIFT + LIFT,
    tunnel = road({ from: [-50, 0], to: [50, 0], z: [90 - LIFT, 90 - LIFT], tunnel: true })
  const { groundZ, footZ, deckNear, facingAt } = scene({ roads: [tunnel] })
  assert.equal(footZ(0, 0), floor)
  assert.equal(groundZ(0, 0), 100)
  assert.equal(groundZ(0, 0, 90.2), floor)
  assert.deepEqual(facingAt(0, 0, floor), FLAT_GROUND)
  assert.equal(deckNear(0, 0, 1), undefined, "a tunnel's floor under the hill is no deck")
  assert.equal(scene({ roads: [deckAt(104)] }).deckNear(0, 4, 1), 104 - LIFT + LIFT)
})

// Regression (#265): a tunnel's floor reached ROAD_PAD past its carriageway, so a car with its side
// in the kerbs, inside the walls the renderer draws BORE_KERB past it, stood on the hill over it.
test("a wheel in a road tunnel stands on its floor out to BORE_PAD past its bore's walls, and on the hill beyond; under a building passage, ROAD_PAD past its carriageway", () => {
  const floor = 90 - LIFT + LIFT,
    tunnel = road({ from: [-50, 0], to: [50, 0], z: [90 - LIFT, 90 - LIFT], tunnel: true })
  const { groundZ } = scene({ roads: [tunnel] }),
    wall = tunnel.w / 2 + BORE_KERB
  assert.equal(groundZ(0, tunnel.w / 2 + 0.5, floor), floor, "in the kerbs")
  assert.equal(groundZ(0, -wall - BORE_PAD + 0.05, floor), floor, "a body's corner past a wall")
  assert.equal(groundZ(0, wall + BORE_PAD + 0.05, floor), 100, "beyond it: the hill")
  const passage = scene({ roads: [{ ...tunnel, passage: true }] }).groundZ
  assert.equal(passage(0, tunnel.w / 2 + ROAD_PAD + 0.05, floor), 100, "past a passage's surface")
})

// A body's corner 0.5 m past a 6 m bore's carriageway, abeam the vertex at (50, 0) but past it: 3.64 m
// from it, inside a bore's floor's reach (4.8 m).
test("past a road tunnel's mouth it has no floor; at a joint of bores, a bore running on through its end or a loop's own ends, its floor reaches BORE_PAD past its walls", () => {
  const z = 90 - LIFT,
    floor = 90,
    bore = (pts: ReadonlyArray<number>, w = 6) => ({
      pts,
      z: pts.filter((_, i) => i % 2 === 0).map(() => z),
      cls: "secondary",
      w,
      tunnel: true,
    }),
    groundOf = (...roads: ReadonlyArray<ReturnType<typeof bore>>) => scene({ roads }).groundZ
  const alone = groundOf(bore([0, 0, 50, 0]))
  assert.equal(alone(49, 3.5, floor), floor, "inside, abeam its kerb")
  assert.equal(alone(51, -3.5, floor), 100, "past its mouth: the hill")
  // On into a second way turning 45° left there: the corner's outside.
  assert.equal(
    groundOf(bore([0, 0, 50, 0]), bore([50, 0, 85, 35]))(51, -3.5, floor),
    floor,
    "a joint",
  )
  // A 3 m bore running north–south through (50, 0), its own floor 3.3 m off its line.
  assert.equal(
    groundOf(bore([0, 0, 50, 0]), bore([50, -30, 50, 0, 50, 30], 3))(54, 1, floor),
    floor,
    "a bore running on through its end",
  )
  assert.equal(
    groundOf(bore([0, 0, 40, 0, 40, 40, 0, 40, 0, 0]))(-1, -3.5, floor),
    floor,
    "a loop's ends",
  )
})

// Regression (#265): a tunnel's floor reached on past its mouth at the mouth's level, and stood 0.5 m
// over the SR445's approach climbing 13% to its east mouth: a car on the approach met it as a step.
// Regression (#265): with its first segment shorter than its floor's reach, the next segment's round
// end reached past the mouth at the floor's level, 0.5 m over an approach climbing 14% to it
// (Cesena's tunnel 161037266, its first segment 1.4 m long).
test("an approach climbing to a road tunnel's mouth keeps its own level up to the mouth, not the floor's, for a wheel and on foot, past a first segment however short", () => {
  for (const first of [50, 1]) {
    const tunnel = road({ from: [0, 0], to: [50, 0], z: [90 - LIFT, 90 - LIFT], tunnel: true })
    const { groundZ, footZ } = scene({
      terrain: (x) => (x < 4 ? 80 : 100),
      roads: [
        road({ from: [-40, 0], to: [0, 0], z: [85 - LIFT, 90 - LIFT] }),
        { ...tunnel, pts: [0, 0, first, 0, 50, 0], z: [90 - LIFT, 90 - LIFT, 90 - LIFT] },
      ],
    })
    for (const out of [1, 3]) {
      const approach = 90 - (out * 5) / 40
      assert.ok(
        Math.abs(groundZ(-out, 0, approach) - approach) < 1e-9,
        `${out} m short of the mouth, its first segment ${first} m`,
      )
      assert.ok(Math.abs(footZ(-out, 0, approach) - approach) < 1e-9, `on foot, ${first} m`)
    }
    assert.equal(groundZ(3, 0, 90), 90, `3 m in, ${first} m`)
  }
})

// Regression (#265): round the 85° bend of a 4 m path tunnel, within its floor's reach of both
// mouths (Lunigiana's 1326730181), both segments' round ends were dropped at the bend, and the
// outside of the bend had no floor; cut to its carriageway's half past each end for someone on foot,
// it had none for them (Cesena's 615269461).
test("a short road tunnel bent near both its mouths keeps its floor round the outside of its bend, for a car and someone on foot, and none past its mouths", () => {
  const a = (85 * Math.PI) / 180,
    floor = 90 + ROAD_LIFT.path,
    path = road({ cls: "path", w: 1.5, from: [0, 0], to: [2, 0], z: [90, 90], tunnel: true })
  const { groundZ, footZ } = scene({
    terrain: () => 91,
    roads: [{ ...path, pts: [0, 0, 2, 0, 2 + 2 * Ops.cos(a), 2 * Ops.sin(a)], z: [90, 90, 90] }],
  })
  assert.equal(groundZ(2.8, -0.8, floor), floor, "outside the bend, under the hill")
  // 1.66 m out on the bend's outside, inside its walls 1.75 m off, 1.12 m past both segments' ends.
  for (const [z, by] of [
    [groundZ(3.12, -1.22, floor), "a car"],
    [footZ(3.12, -1.22, floor), "on foot"],
    [footZ(3.12, -1.22), "on foot with no level to go by"],
  ] as const)
    assert.equal(z, floor, `${by} round the outside of the bend`)
  assert.equal(groundZ(-0.5, 0, floor), 91, "past its first mouth")
  assert.equal(footZ(-0.5, 0, floor), 91, "on foot past its first mouth")
  assert.equal(groundZ(2.2, 2.6, floor), 91, "past its second mouth")
})

test("a road tunnel turning back past the line across its own mouth keeps its floor there, beside the mouth, behind it or under it on another level", () => {
  // Flat, turning back 12 m to the side of its west mouth; and climbing down, back 4 m beside it 6 m
  // lower, under a hill at 100 m.
  for (const [side, z] of [
    [12, [90, 90, 90, 90]],
    [4, [90, 88, 86, 84]],
  ] as const) {
    const tunnel = road({ from: [0, 0], to: [30, 0], z: [z[0], z[1]], tunnel: true })
    const { groundZ } = scene({
      terrain: () => 100,
      roads: [{ ...tunnel, pts: [0, 0, 30, 0, 30, side, -20, side], z }],
    })
    const floor = z[3] + ((z[2] - z[3]) * 15) / 50 + LIFT
    assert.ok(Math.abs(groundZ(-5, side, floor) - floor) < 1e-9, `${side} m beside it`)
  }
  // Flat, turning back across the line 12 m behind its west mouth, over twice its floor's reach off.
  const tunnel = road({ from: [0, 0], to: [30, 0], z: [90, 90], tunnel: true })
  const { groundZ } = scene({
    terrain: () => 100,
    roads: [{ ...tunnel, pts: [0, 0, 30, 0, 30, 20, -12, 20, -12, -20], z: [90, 90, 90, 90, 90] }],
  })
  assert.equal(groundZ(-11, 0, 90 + LIFT), 90 + LIFT, "12 m behind it")
})

// Regression (#265): the line across a mouth reached on past the floor's reach either side: across a
// 0.4 m last segment turning off a bore 3 m on (Cesena's path tunnel 1564622924) it took the floor
// of the bore beside it; and where a building passage goes on from it, its floor's round end reached
// 2.5 m on into the hill beside the passage.
test("a road tunnel's floor stops past the line across its mouth only within its floor's reach either side, and stops there where a building passage goes on, whose own way goes on", () => {
  const floor = 90 + ROAD_LIFT.path,
    path = road({ cls: "path", w: 1.5, from: [0, 0], to: [0, 3], z: [90, 90], tunnel: true })
  // Its floor's reach 2.55 m: north 3 m, then east 0.4 m to its mouth at (0.4, 3), under a hill.
  const { groundZ } = scene({
    terrain: () => 91,
    roads: [{ ...path, pts: [0, -20, 0, 3, 0.4, 3], z: [90, 90, 90] }],
  })
  assert.equal(groundZ(0.7, 0.3, floor), floor, "beside its last segment, 2.7 m off its way in")
  assert.equal(groundZ(1, 3, floor), 91, "out of its mouth")
  // On from its end, a building passage on its level, 1.05 m to its surface's edge.
  const passage = {
    ...road({ cls: "path", w: 1.5, from: [0.4, 3], to: [10, 3], z: [90, 90], tunnel: true }),
    passage: true,
  }
  const on = scene({
    terrain: () => 91,
    roads: [{ ...path, pts: [0, -20, 0, 3, 0.4, 3], z: [90, 90, 90] }, passage],
  }).groundZ
  assert.equal(on(1, 4.5, floor), 91, "beside the passage, past its own reach")
  assert.equal(on(1, 3.8, floor), floor, "on the passage")
})

// Regression (#265): along its end segment alone, the line across a mouth stood off its portal's
// face, which faces out along the line over MOUTH_CHORD m: past a 0.9 m first segment turning 37°, a
// car 0.24 m inside the portal stood 2 m under the floor (Cesena's path tunnel 305071288).
test("a road tunnel's floor reaches past its end segment's line to its portal's face, square to its way in over MOUTH_CHORD m", () => {
  const a = (37 * Math.PI) / 180,
    floor = 90 + ROAD_LIFT.path,
    path = road({ cls: "path", w: 1.5, from: [0, 0], to: [0.9, 0], z: [90, 90], tunnel: true })
  const { groundZ } = scene({
    terrain: () => 91,
    roads: [
      { ...path, pts: [0, 0, 0.9, 0, 0.9 + 20 * Ops.cos(a), 20 * Ops.sin(a)], z: [90, 90, 90] },
    ],
  })
  assert.equal(groundZ(-0.3, 1, floor), floor, "inside the portal's face, behind its end segment's")
  assert.equal(groundZ(-1, -0.5, floor), 91, "outside it")
})

// Regression (#265): square to its way in over MOUTH_CHORD m alone, where no portal faces that way,
// the line across a mouth cut the floor inside the drawn bore: past a 2.1 m segment and a 0.41 m end
// turning 90° (Cesena's path tunnel 1564622925, 85°), the hill stood round the outside of its bend.
test("a road tunnel's floor stops only past both lines across its mouth, square to its way in over MOUTH_CHORD m and to its end segment", () => {
  const floor = 90 + ROAD_LIFT.path,
    path = road({ cls: "path", w: 1.5, from: [0, 2.1], to: [0, 0], z: [90, 90], tunnel: true })
  const { groundZ, footZ } = scene({
    terrain: () => 92,
    roads: [{ ...path, pts: [0, 2.1, 0, 0, 0.41, 0], z: [90, 90, 90] }],
  })
  assert.equal(groundZ(-0.8, -0.8, floor), floor, "a car round the outside of its bend")
  assert.equal(footZ(-0.8, -0.8, floor), floor, "someone on foot there")
  assert.equal(groundZ(1.2, -0.3, floor), 92, "past both")
})

// Regression (#265): in the 5 m in from the SR445's east mouth the hill lay 0.2–1 m over the floor, and
// a car's wheel thrown 0.55 m up there climbed it and rolled the car over.
test("an actor in a road tunnel's bore, inside its walls and within ONE_LEVEL over its floor, stands on its floor; outside the walls, higher, on a road at grade or at the terrain's level (atGrade), not", () => {
  // A 6 m bore, its walls 4 m off its line, under a hill 1 m over its floor, and from x 20 under a
  // residential street 5 m wide crossing it at grade 3 m over its floor.
  const terrain = (x: number) => (x < 20 ? 91 : 93),
    tunnel = road({ from: [0, 0], to: [50, 0], z: [90 - LIFT, 90 - LIFT], tunnel: true })
  const street = road({ cls: "residential", w: 5, from: [30, -20], to: [30, 20], z: [93, 93] })
  const { groundZ, footZ, atGrade } = scene({ terrain, roads: [tunnel, street] })
  assert.equal(groundZ(10, 0, 90.6), 90, "a wheel thrown 0.6 m up under the hill")
  assert.equal(groundZ(10, 3.9, 91.9), 90, "1.9 m up, by the wall")
  assert.equal(groundZ(10, 4.4, 90.6), 91, "outside the wall")
  assert.equal(atGrade(10, 0), 91, "at the terrain's level")
  // In a gully 1.5 m under the floor, where OSM draws the tunnel on out of its hill, the bore's
  // floor overhead holds no one.
  const gully = scene({ terrain: (x) => (x < 20 ? 91 : 88.5), roads: [tunnel] }).groundZ
  assert.equal(gully(30, 0, 88.5), 88.5, "in a gully under the floor")
  // On foot in a path's bore, 1.5 m off its line: past its walkers' verge (1.05 m), inside its walls
  // (1.75 m).
  const floor = 90 + ROAD_LIFT.path,
    path = road({ cls: "path", w: 1.5, from: [0, 0], to: [50, 0], z: [90, 90], tunnel: true })
  assert.equal(
    scene({ terrain, roads: [path] }).footZ(10, 1.5, floor),
    floor,
    "a walker in a path's bore",
  )
  assert.equal(groundZ(33, 0, 93), 93, "a wheel on the street's verge, 3 m over the floor")
  assert.equal(footZ(33, 0, 93), 93, "a walker there")
  const low = scene({
    terrain,
    roads: [tunnel, road({ from: [10, -20], to: [10, 20], z: [91, 91] })],
  }).groundZ
  assert.equal(low(10, 0, 90.6), 91 + LIFT, "on a road at grade over it")
})

test("boreAt: inside a road tunnel's walls and short of its mouth, on the level within ONE_LEVEL of the one asked, its floor and grade, the nearest point of its line and the way it runs; nothing past its walls or its mouth, on another level or off every tunnel", () => {
  // A 6 m bore, its walls 4 m off its line, its floor at 90 m under a hill at 100 m from its mouth
  // at x 0, and a bridge's deck crossing over it at 99 m.
  const tunnel = road({ from: [0, 0], to: [50, 0], z: [90 - LIFT, 90 - LIFT], tunnel: true }),
    deck = road({ from: [20, -30], to: [20, 30], z: [99 - LIFT, 99 - LIFT], bridge: true })
  const { boreAt } = scene({ terrain: (x) => (x < 0 ? 90 : 100), roads: [tunnel, deck] })
  const floor = (x: number, y: number, near: number) => boreAt(x, y, near)?.floor
  assert.equal(floor(10, 0, 90), 90, "on its line")
  assert.equal(floor(10, 3.9, 91.5), 90, "by its wall, 1.5 m up")
  assert.equal(floor(10, 4.1, 90), undefined, "past its wall")
  assert.equal(floor(-1, 0, 90), undefined, "past its mouth")
  assert.equal(floor(10, 0, 92.1), undefined, "more than ONE_LEVEL over its floor")
  assert.equal(floor(20, 0, 99), undefined, "on the deck over it")
  assert.equal(floor(20, 0, 90), 90, "under the deck")
  assert.equal(floor(60, 0, 90), undefined, "off every tunnel")
  // A bore climbing 5 m over its 50 m from (0, 0) to (30, 40), read 2 m left of its middle.
  const climbing = road({ from: [0, 0], to: [30, 40], z: [90 - LIFT, 95 - LIFT], tunnel: true }),
    at = scene({ terrain: () => 120, roads: [climbing] }).boreAt(13.4, 21.2, 92.5)
  assert.ok(at !== undefined)
  for (const [key, want] of Object.entries({
    floor: 92.5,
    grade: 0.1,
    x: 15,
    y: 20,
    ux: 0.6,
    uy: 0.8,
  }))
    assert.ok(
      Math.abs(at[key as keyof typeof at] - want) < 1e-9,
      `${key}: ${at[key as keyof typeof at]}`,
    )
})

// Regression (#265): the round end of an approach at grade reached half its width into the bore, at
// the hill's level (`roadZ`), and held a wheel thrown up there on the hill.
test("an approach at grade stops at a road tunnel's mouth: a wheel thrown up 2 m in, under a hill 0.8 m over the floor, comes down on the floor", () => {
  const { groundZ } = scene({
    terrain: (x) => (x < 0 ? 85 : 90.8),
    roads: [
      road({ from: [-30, 0], to: [0, 0], z: [90 - LIFT, 90 - LIFT] }),
      road({ from: [0, 0], to: [50, 0], z: [90 - LIFT, 90 - LIFT], tunnel: true }),
    ],
  })
  assert.equal(groundZ(2, 1, 90.6), 90, "2 m in")
  assert.equal(groundZ(-2, 1, 90), 90, "on the approach, 2 m short of the mouth")
})

test("where two roads at grade cross at different profiles the ground blends them, continuous, and shows the higher ribbon on top", () => {
  const { groundZ, atGrade, drawnZ } = scene({
    terrain: () => 99,
    roads: [
      road({ from: [-30, 0], to: [30, 0], z: [100, 100] }),
      road({ from: [0, -30], to: [0, 30], z: [101, 101] }),
    ],
  })
  const mid = groundZ(0, 0)
  assert.ok(Math.abs(mid - (100.5 + LIFT)) < 1e-9, `${mid} at the crossing: the two halfway`)
  assert.ok(
    Math.abs(groundZ(10, 0) - (100 + LIFT)) < 1e-9,
    "past the other road's carriageway: its own",
  )
  assert.equal(atGrade(0, 0), mid)
  assert.equal(drawnZ(0, 0, mid), 101 + LIFT, "the higher ribbon shows over the blend")
  let step = 0
  for (let x = -10; x < 10; x += 0.01)
    step = Math.max(step, Math.abs(groundZ(x + 0.01, 1) - groundZ(x, 1)))
  assert.ok(step < 0.02, `steps of ${step} m a centimetre across the junction`)
})

test("a road at grade meeting a deck's end reaches no farther under the deck: past its end the ground there is the terrain, and a road passing under it its own; beside the deck it keeps its round end", () => {
  // An approach 6 m over the terrain along y = 0 to x = 0, a deck on from there, and a road at
  // grade 2 m wide under the deck along x = 3: both within the approach's half-width of its end.
  const approach = road({ from: [-50, 0], to: [0, 0], z: [106, 106] }),
    deck = road({ from: [0, 0], to: [50, 0], z: [106, 106], bridge: true }),
    under = road({ w: 2, from: [3, -30], to: [3, 30], z: [100, 100] })
  const { atGrade, groundZ, drawnZ } = scene({ roads: [approach, deck, under] })
  assert.equal(atGrade(-1, 2), 106 + LIFT, "on the approach behind the end")
  assert.equal(atGrade(1, 2), 100, "past the end, under the deck: the terrain")
  assert.equal(atGrade(2.5, 1), 100 + LIFT, "on the road under the deck, its own surface")
  assert.equal(groundZ(1, 0, 106), 106 + LIFT, "on the deck's level, the deck")
  assert.equal(drawnZ(1, 2, 100), 100, "no ribbon of the approach drawn past the end")
  // A road at grade ending where no deck does keeps its round end.
  assert.equal(scene({ roads: [approach] }).atGrade(1, 2), 106 + LIFT)
  // One turning 90° onto the deck at its end: past its end, under the deck the terrain, beside it
  // its round end, the outside of the bend.
  const side = road({ from: [0, -30], to: [0, 0], z: [106, 106] }),
    turn = scene({ roads: [side, deck] })
  assert.equal(turn.atGrade(2, 1), 100, "under the deck")
  assert.equal(turn.atGrade(-2, 1), 106 + LIFT, "beside the deck's end")
})

// Regression (#24): by Pontremoli's station the oneways 215519481 and 542097006 run beside the SS62
// (12 m wide, 2 m lower) onto Via Ai Cappuccini's bridge 285979342, whose west end lies 4.9 m from
// the SS62's line, inside its carriageway: the ground there blended the two, and a car's wheels came
// onto the deck 0.89 m under its top.
test("a road at grade on a curve, its last segment a metre long, reaches no farther under a deck it meets, nor does a deck's bend leave a gap", () => {
  const approach = { pts: [-12, 0, -1, 0, 0, 0.1], z: [106, 106, 106], cls: "secondary", w: 6 },
    deck = {
      pts: [0, 0.1, 1, 0.3, 2, 0.7, 12, 7],
      z: [106, 106, 106, 106],
      cls: "secondary",
      w: 6,
      bridge: true,
    },
    { atGrade } = scene({ roads: [approach, deck] })
  assert.ok(Math.abs(atGrade(-1, 1) - 106 - LIFT) < 1e-9, "on the approach")
  for (const [x, y] of [
    [0.5, -1],
    [1, 0],
    [1.5, -2],
    [2, 0.5],
  ] as const)
    assert.equal(atGrade(x, y), 100, `under the deck at ${x}, ${y}`)
})

test("over a road's approach to a deck's end, a road at grade that meets the approach at neither end of its last segment is another level: a caller nearer the approach's keeps to it", () => {
  // An approach 4 m wide along y = 0 climbing from 104 m to a deck's end at (0, 0) at 106 m, and a
  // road 12 m wide at 104 m along y = −4, its carriageway over the approach and the deck's end, with
  // no junction with the approach.
  const approach = road({ w: 4, from: [-30, 0], to: [0, 0], z: [104, 106] }),
    deck = road({ w: 5, from: [0, 0], to: [20, 0], z: [106, 106], bridge: true }),
    beside = road({ w: 12, from: [-40, -4], to: [40, -4], z: [104, 104] })
  const { groundZ, rolledTo } = scene({ terrain: () => 104, roads: [approach, deck, beside] })
  assert.ok(
    Math.abs(groundZ(-4, 0, 106 + LIFT) - (106 - 8 / 30 + LIFT)) < 1e-9,
    "on the approach's level, its own",
  )
  const onto = rolledTo(-12, 0, 105.2 + LIFT, 3, 0)
  assert.ok(Math.abs(onto - (106 + LIFT)) < 1e-9, `${onto}: onto the deck on its top`)
  const low = groundZ(-4, -1.5, 104 + LIFT)
  assert.ok(low < 106 + LIFT, `${low}: on the road beside, its surface still blends`)
})

// Regression: read between its two ends alone, the crest of path 1080632727's approach lay under the A12's level beside it.
test("over an approach that crests between its ends, a road beside it is another level: a caller on the crest keeps to it", () => {
  const approach = { pts: [-30, 0, -15, 0, 0, 0], z: [104, 108, 104], cls: "secondary", w: 4 },
    deck = road({ w: 4, from: [0, 0], to: [20, 0], z: [104, 104], bridge: true }),
    beside = road({ w: 12, from: [-40, -4], to: [40, -4], z: [104, 104] })
  const { groundZ } = scene({ terrain: () => 104, roads: [approach, deck, beside] })
  for (const [x, z] of [
    [-15, 108],
    [-20, 104 + 8 / 3],
    [-7.5, 106],
  ] as const)
    assert.ok(Math.abs(groundZ(x, 0, z) - z - LIFT) < 1e-9, `${x}: ${groundZ(x, 0, z)}`)
})

// Regression (#24): the SS62's approach 607889306 runs 10.4 m wide into its 5.2 m tunnel 697287834
// at (−19673, 24212), and the unclassified 81987566 crosses over the bore at grade 8 m higher, 3 m
// past the mouth: its carriageway reached over the approach's last metres, the ground there blended
// the two, and a driver's level beside the bore crept from 235.8 to 239.6 m, onto the road over it.
test("over a tunnel's approach in front of its mouth, a road at grade that meets the approach at neither end of its last segment is another level: a caller nearer the approach's keeps to it", () => {
  // A cutting along x = 0 up to the mouth at (0, 0), 8 m deep; the approach 10 m wide in it, the
  // bore 5 m wide on from the mouth, and a road at grade 8.4 m wide over it along y = 2.
  const terrain = (x: number, y: number) => (y <= 0 && Math.abs(x) <= 6 ? 100 : 108)
  const approach = road({ w: 10, from: [0, -40], to: [0, 0], z: [100, 100] }),
    bore = road({ w: 5, from: [0, 0], to: [0, 40], z: [100, 100], tunnel: true }),
    over = road({ w: 8.4, from: [-40, 2], to: [40, 2], z: [108, 108] })
  const { groundZ, atGrade } = scene({ terrain, roads: [approach, bore, over] })
  assert.equal(atGrade(2.5, -2), 100 + LIFT, "in the approach's carriageway, its own surface")
  assert.equal(groundZ(2.5, -1.5, 100 + LIFT), 100 + LIFT, "beside the bore's end, on its level")
  assert.equal(atGrade(8, 0), 108 + LIFT, "beside the cutting, on the bank: the road over it")
  const high = groundZ(2.5, -0.5, 108 + LIFT)
  assert.ok(high > 102 + LIFT, `${high}: on the road over it, its surface still blends`)
  // A road along the cutting's top, its carriageway over the approach's edge, all along its last segment.
  const top = road({ w: 8.4, from: [7.5, -40], to: [7.5, 0], z: [108, 108] })
  const along = scene({ terrain, roads: [approach, bore, top] }).atGrade
  assert.equal(along(3.5, -30), 100 + LIFT, "30 m before the mouth, on the approach's edge")
  // A road meeting the approach where its last segment starts blends with it there, a junction's.
  const bent = { ...approach, pts: [0, -40, 0, -4, 0, 0], z: [100, 100, 100] },
    side = road({ from: [0, -4], to: [40, -4], z: [101, 101] })
  const joined = scene({ terrain, roads: [bent, bore, over, side] }).atGrade(2.5, -3)
  assert.ok(joined > 100 + LIFT && joined < 101 + LIFT, `${joined} at the junction: a blend`)
})

// Regression (#20): the A15's toll plaza 520616095 (lanes=6, 24 m) starts where the two-lane
// 287552094 (10 m) ends, and its round end reached 12.3 m back round that joint, over the ramp of the
// service road 100468086 climbing beside it to its bridge over the plaza at (−18205, −1690): the
// ground there blended the ramp with the plaza 2.4 m under it, and a car on the ramp drove under its
// own bridge.
test("past a joint in line with a narrower road at grade, a road's surface reaches behind it no farther than the narrower one's: a widening starts at its joint", () => {
  // A road 10 m wide along y = 0 to x = 0, and on from there one 24 m wide, over terrain at 99 m.
  const narrow = road({ w: 10, from: [-50, 0], to: [0, 0], z: [100, 100] }),
    wide = road({ w: 24, from: [0, 0], to: [50, 0], z: [100, 100] })
  const { atGrade, drawnZ } = scene({ terrain: () => 99, roads: [narrow, wide] })
  const road100 = (z: number) => Math.abs(z - (100 + LIFT)) < 1e-9
  assert.equal(atGrade(-2, 10), 99, "behind the joint beside the narrow road: the terrain")
  assert.equal(drawnZ(-2, 10, 99), 99, "and no ribbon drawn there")
  assert.ok(road100(atGrade(2, 10)), "ahead of it, the wide road's carriageway")
  assert.ok(road100(atGrade(-2, 4)), "within the narrow road's: both")
  // Its first segment 1.7 m long, shorter than the halves' difference (7 m), the next one's round
  // end reaches no farther behind the joint either (205932305, 12 m wide, at (−14524.5, −4924.6)).
  const kinked = { ...wide, pts: [0, 0, 1.7, 0, 50, 0], z: [100, 100, 100] }
  assert.equal(scene({ terrain: () => 99, roads: [narrow, kinked] }).atGrade(-2, 10), 99, "kinked")
  // Where it keeps its round end: a third road ending there or running on through it (a junction),
  // the narrower one a bridge's deck, or a turn of 30° or more (its round end fills the corner's outside).
  const keeps = (roads: ReadonlyArray<Omit<GroundRoad, "index">>, why: string) =>
    assert.ok(road100(scene({ terrain: () => 99, roads }).atGrade(-2, 10)), why)
  keeps([narrow, wide, road({ w: 4, from: [0, 0], to: [0, -40], z: [100, 100] })], "a junction")
  keeps(
    [
      narrow,
      wide,
      {
        ...road({ w: 4, from: [-30, -40], to: [30, -40], z: [100, 100] }),
        pts: [-30, -40, 0, 0, 30, -40],
        z: [100, 100, 100],
      },
    ],
    "a road through the joint",
  )
  keeps([{ ...narrow, bridge: true }, wide], "a deck's end")
  keeps([road({ w: 10, from: [-40.96, -28.68], to: [0, 0], z: [100, 100] }), wide], "a turn of 35°")
  assert.equal(
    scene({
      terrain: () => 99,
      roads: [road({ w: 10, from: [-49.2, -8.7], to: [0, 0], z: [100, 100] }), wide],
    }).atGrade(-2, 10),
    99,
    "a turn of 10°: in line",
  )
})

// Regression (#20): the SS1's viaduct forks at (−15552, −6175) into its own deck 86257908, climbing
// 8.3%, and the flat tertiary 23277539, their carriageways overlapping for 11 m: a car's wheels and
// a walker on the SS1 kept to the flatter deck, the one nearer the level they had, 0.4–0.6 m under
// the SS1's.
test("decks within ON_DECK of the last level blend where they overlap, by how deep inside each the point is: at a fork each keeps to its own", () => {
  // Coming in along y = 0 on a deck at 100 m to x = 0, the SS1 on from there climbing 8%, 12 m
  // wide, and a deck 6.5 m wide forking off it flat, 18° off its line.
  const lift = ROAD_LIFT.primary
  const { rolledTo, groundZ } = scene({
    terrain: () => 90,
    roads: [
      road({ cls: "primary", w: 12, from: [-50, 0], to: [0, 0], z: [100, 100], bridge: true }),
      road({ cls: "primary", w: 12, from: [0, 0], to: [100, 0], z: [100, 108], bridge: true }),
      road({ cls: "primary", w: 6.5, from: [0, 0], to: [95, -31], z: [100, 100], bridge: true }),
    ],
  })
  for (const x of [2, 4, 6, 8, 10]) {
    const wheel = rolledTo(-10, 0, 100 + lift, x, 0),
      foot = rolledTo(-10, 0, 100 + lift, x, 0, (px, py, near) => groundZ(px, py, near, true))
    for (const [who, z] of [
      ["the wheel", wheel],
      ["the walker", foot],
    ] as const)
      assert.ok(
        Math.abs(z - (100 + 0.08 * x + lift)) < 0.25,
        `${who} at x ${x}: ${z.toFixed(2)} on the SS1's ${(100 + 0.08 * x + lift).toFixed(2)}`,
      )
  }
})

// A rail bridge's deck runs in under the edge of the platform beside it: whoever stood there sank to it.
test("a deck less than a level under a platform reaches no farther than its edge, with a level to go by or none; one a level down or over it stays ground", () => {
  const platforms = [
    { rings: [[-20, 1, 20, 1, 20, 5, -20, 5]], axis: [-20, 1, 20, 1], top: [104.3, 104.3] },
  ]
  const at = (deck: number) => scene({ roads: [deckAt(deck)], platforms }).groundZ
  // (0, 2) lies on both, (0, 0) on the deck alone.
  assert.equal(at(104)(0, 2, 104), 104.3)
  assert.equal(at(104)(0, 2), 104.3)
  assert.equal(at(104)(0, 0, 104), 104 - LIFT + LIFT)
  assert.equal(at(102)(0, 2, 102), 102 - LIFT + LIFT, "a platform over it")
  assert.equal(at(104.6)(0, 2, 104.6), 104.6 - LIFT + LIFT, "the deck higher")
})

test("a platform's top along its axis is the ground on it, unless the terrain stands higher", () => {
  const platforms = [
    { rings: [[10, 10, 20, 10, 20, 20, 10, 20]], axis: [10, 15, 20, 15], top: [101, 102] },
  ]
  const { platformTop, groundZ } = scene({ platforms })
  assert.equal(platformTop(15, 15), 101.5)
  assert.equal(platformTop(25, 15), undefined)
  assert.equal(groundZ(15, 15), 101.5)
  assert.equal(scene({ terrain: () => 103, platforms }).groundZ(15, 15), 103)
})

test("a road's level is its surface at its nearest point within the halo of it, at grade never under the terrain, and none farther off", () => {
  const { roadLevel } = scene({
    roads: [
      road({ from: [-30, 0], to: [30, 0], z: [99, 99] }),
      road({ from: [-30, 50], to: [30, 50], z: [99, 99], bridge: true }),
    ],
  })
  assert.equal(roadLevel(0, 0, 10), 100 + LIFT, "at grade, over the terrain where it stands higher")
  assert.equal(roadLevel(0, 0, 31.9), 100 + LIFT)
  assert.equal(roadLevel(0, 0, 40), undefined, "40 m off: past the halo")
  assert.equal(roadLevel(1, 0, 50), 99 + LIFT, "a deck: its profile, whatever the terrain")
})

test("facingAt: the terrain triangle's unit normal where the ground is the terrain, level on a road", () => {
  // The terrain falling 10% to the north.
  const { facingAt, terrainZ } = scene({
    terrain: (_, y) => 100 - 0.1 * y,
    roads: [road({ from: [40, -30], to: [40, 30], z: [110, 110] })],
  })
  const face = facingAt(2, 1, terrainZ(2, 1)),
    length = Math.sqrt(1.01)
  assert.ok(
    face !== FLAT_GROUND &&
      Math.abs(face.north - 0.1 / length) < 1e-12 &&
      Math.abs(face.up - 1 / length) < 1e-12,
  )
  assert.deepEqual(facingAt(40, 0, 110 + LIFT), FLAT_GROUND)
})

test("rolledTo: a wheel keeps to the deck it rolls onto through a sag, where the surface nearest its ground reads the ground under the deck, and drops off the deck's side", () => {
  const { rolledTo } = scene({ roads: [deckAt(104)] })
  // An approach falling 9% east to a deck starting at x = 0 at 100 m and rising 7% from there, 8 m wide, over ground 2.6 m under it.
  const deck = (x: number) => 100 + 0.07 * x,
    sag = (x: number, y: number, near: number) =>
      x < 0
        ? 100 - 0.09 * x
        : Math.abs(y) <= 4 && Math.abs(near - deck(x)) <= Math.abs(near - deck(x) + 2.6)
          ? deck(x)
          : deck(x) - 2.6
  // From 5 m up the approach to 30 m along the deck: there the ground (99.5 m) lies nearer its start (100.45) than the deck (102.1).
  assert.equal(sag(30, 0, 100.45), deck(30) - 2.6)
  assert.equal(rolledTo(-5, 0, 100.45, 30, 0, sag), deck(30))
  // Off the deck's side the ground; back under the deck, it stays on the ground.
  assert.equal(rolledTo(10, 0, deck(10), 10, 8, sag), deck(10) - 2.6)
  assert.equal(rolledTo(10, 0, deck(10), 30, 8, sag), deck(30) - 2.6)
  assert.equal(rolledTo(10, 8, deck(10) - 2.6, 10, 0, sag), deck(10) - 2.6)
  // On the ground model's own surface: along the deck it stays on it; off its verge, down.
  assert.equal(rolledTo(-20, 0, 104, 20, 0), 104 - LIFT + LIFT)
  assert.equal(rolledTo(0, 0, 104, 0, 10), 100)
})

test("the buckets take the roads in ascending index only: another order would change the blend's bits", () => {
  const { pts, z, cls, w } = road({ from: [0, 0], to: [10, 0], z: [100, 100] })
  assert.throws(
    () => groundBuckets([1, 0].map((index) => ({ index, pts, z, cls, w }))),
    /ground: road 0 after 1/,
  )
})

test("the ground model reads no map: nothing it imports, but for types, decodes one", () => {
  const seen = new Set<string>()
  const visit = (file: string) => {
    if (seen.has(file)) return
    seen.add(file)
    const source = readFileSync(file, "utf8")
    // Each import statement up to its first `from`: a type-only one loads nothing.
    for (const [, kind, path] of source.matchAll(/^import (type )?[^]*?from "([^"]+)"/gm))
      if (kind === undefined && path!.startsWith(".")) visit(resolve(dirname(file), path!))
  }
  visit(fileURLToPath(new URL("../ground-model.ts", import.meta.url)))
  const map = resolve(fileURLToPath(new URL("..", import.meta.url)))
  for (const reads of [
    "global.ts",
    "index.ts",
    "source.ts",
    "tiles.ts",
    "vectors.ts",
    "format/baked-tables.ts",
    "format/global-file.ts",
    "format/sections.ts",
    "format/tile-file.ts",
  ])
    assert.ok(!seen.has(resolve(map, reads)), `the model imports ${reads}`)
})
