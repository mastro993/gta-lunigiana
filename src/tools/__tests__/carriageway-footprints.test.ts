import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout } from "node:timers/promises"

import { moveCircles } from "../../sim/collide.ts"
import { ON_DECK, ONE_LEVEL, ROAD_LIFT } from "../../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../../sim/tuning.ts"
import { gridGround } from "../build-ground.ts"
import { collect } from "../collect.ts"
import { deckGround, roadSlab } from "../deck-ground.ts"
import { deckWalls } from "../deck-walls.ts"
import type { RoadF } from "../features.ts"
import type { V } from "../geometry.ts"
import { claimOf, replayClaims } from "../grid-claims.ts"
import { type Bound, makeProfiler, ROAD_PASSES } from "../profiles.ts"
import { roadLevels } from "../road-levels.ts"
import type { Grid } from "../terrain.ts"

const v = (x: number, y: number, id?: string): V => (id === undefined ? { x, y } : { x, y, id })
const road = (
  id: number,
  cls: RoadF["cls"],
  w: number,
  pts: ReadonlyArray<V>,
  more: Partial<RoadF> = {},
): RoadF => ({ id, cls, w, surface: "asphalt", private: false, pts, ...more })

/** A 4 m grid over x ±200, y ±80, its node at (x, y) at `z(x, y)`. */
const grid = (z: (x: number, y: number) => number): Grid => {
  const cols = 101,
    rows = 41
  return {
    cell: 4,
    cols,
    rows,
    x0: -200,
    y0: -80,
    ax: -200,
    ay: -80,
    z: Float64Array.from({ length: cols * rows }, (_, n) =>
      z(-200 + 4 * (n % cols), -80 + 4 * Math.floor(n / cols)),
    ),
  }
}

/** `g`'s node at (x, y). */
const nodeAt = (g: Grid, x: number, y: number) => g.z[((y - g.y0) / 4) * g.cols + (x - g.x0) / 4]!

/** The profiles of `roads` over `ground`, pass by pass with their clearances, each road a chain of its own, and the grid their claims write. */
const built = (roads: ReadonlyArray<RoadF>, ground: (x: number, y: number) => number) => {
  const { profile, zOf, zAt, denseOf, claims } = makeProfiler(ground)
  const levels = roadLevels({ roads, ground, fitted: (l) => zOf.has(l), zAt })
  for (const { classes, ...pass } of ROAD_PASSES)
    for (const item of roads)
      if ((classes as ReadonlyArray<string>).includes(item.cls))
        profile(
          [{ item, rev: false }],
          { w: item.w, ...pass, mouths: true, reach: true, meets: true },
          levels.bounds([{ item }]),
        )
  const g = grid(ground)
  replayClaims(g, claims, new Uint8Array(g.z.length).fill(255), new Uint8Array(g.z.length))
  const lines = roads.map((r) => {
    const { pts, z } = denseOf.get(r)!
    return { pts: pts.flatMap(({ x, y }) => [x, y]), z }
  })
  return { g, lines }
}

// Regression (issue #245): Sarzana's road 491595994 runs beside the A15's viaduct 156568131, its
// centreline 6.35 m off the deck's, outside its 5.7 m half-width, and its 9.8 m carriageway under the
// deck's edge: no clearance bound held it, it ran at the deck's level, and a walker and a car on it
// came up onto the deck.
test("a walker and a car on a road running along under a deck's edge stay under the deck", () => {
  // A ridge 6 m high along y 0, its foot 35 m off; a motorway's deck along it, and a road over its
  // side, beside the deck for 60 m, 7 m off its line.
  const ground = (_x: number, y: number) =>
    100 + 6 * Math.min(1, Math.max(0, (35 - Math.abs(y)) / 20))
  const deck = road(1, "motorway", 11.4, [v(-90, 0), v(90, 0)], { bridge: true, layer: 1 }),
    beside = road(2, "unclassified", 9.8, [v(-70, 70), v(-30, 7), v(30, 7), v(70, 70)])
  const roads = [deck, beside]
  const { g, lines } = built(roads, ground)
  const top = lines[0]!.z[0]! + ROAD_LIFT.motorway
  // The ground under the deck as the build finishes it, and the walls round it.
  const hm = { ...g, dm: Int16Array.from(g.z, (z) => Math.round(z * 10)) }
  deckGround(hm, [roadSlab(deck, lines[0]!)], () => false)
  g.z.set(Float64Array.from(hm.dm, (dm) => dm / 10))
  const model = gridGround(g, roads, lines),
    walls = deckWalls(model, roads, lines)
  for (const [who, kind, r, verges] of [
    ["a walker", "walk", PERSON_RADIUS, true],
    ["a car", "drive", 0.8, false],
  ] as const) {
    const { walls: flat, levels } = walls[kind],
      segs = levels.map((level, k) => ({
        ax: flat[4 * k]!,
        ay: flat[4 * k + 1]!,
        bx: flat[4 * k + 2]!,
        by: flat[4 * k + 3]!,
        level,
      }))
    // On from the road's foot to beside the deck, in the lane by it, then every way from there.
    const start = { x: -30, y: 7 - 9.8 / 4 }
    let level = model.groundZ(-70, 70)
    for (let t = 0; t <= 1; t += 0.005)
      level = model.groundZ(-70 + 40 * t, 70 + (start.y - 70) * t, level, verges)
    for (let x = -30; x <= 30; x += 4) {
      level = model.groundZ(x, start.y, level, verges)
      assert.ok(top - level >= 5, `${who} at x ${x} on ${level.toFixed(2)} m, the deck at ${top} m`)
      for (let a = 0; a < 8; a++) {
        const delta = { x: 0.1 * Math.cos((a * Math.PI) / 4), y: 0.1 * Math.sin((a * Math.PI) / 4) }
        let at = { x, y: start.y },
          z = level
        for (let s = 0; s < 120; s++) {
          at = moveCircles(
            at,
            [{ x: 0, y: 0 }],
            delta,
            r,
            segs.filter((w) => Math.abs(w.level - z) < ONE_LEVEL),
          ).position
          z = model.groundZ(at.x, at.y, z, verges)
          assert.ok(
            top - z > ON_DECK,
            `${who} from (${x}, ${start.y}) comes up to the deck at (${at.x.toFixed(1)}, ${at.y.toFixed(1)}), ${z.toFixed(2)} m`,
          )
        }
      }
    }
  }
})

// Regression (issue #245): with every one of its bounds side by side pulling the profile round it, the
// road 491595994 fell 1.7 m farther past the A15's deck, where nothing passes over it, and climbed
// back at 20%.
test("a road running along under a deck's edge dips no farther past the deck than under it", () => {
  // A bank at the deck's level, 3 m lower past its edge.
  const ground = (_x: number, y: number) => 106 - 3 * Math.min(1, Math.max(0, (y - 10) / 15))
  const deck = road(1, "motorway", 11.4, [v(-190, 0), v(190, 0)], { bridge: true, layer: 1 }),
    beside = road(2, "unclassified", 9.8, [v(-190, 7), v(30, 7), v(60, 30), v(190, 30)])
  const [d, r] = built([deck, beside], ground).lines
  const least = d!.z[0]! - 5.5
  assert.ok(
    Math.abs(Math.min(...r!.z) - least) < 0.15,
    `${Math.min(...r!.z)} m, held at ${least} m`,
  )
})

// Regression (issue #245): the core of a way reaches 2.3 m past its carriageway, and held there the
// cells a lower way beside it runs in: the yard's tracks by the road 1352409569's mouth at Vezzano,
// and the A15's carriageway at grade by the steps 374756566 under its deck.
test("a road leading into a tunnel's mouth takes the cells it runs in from the shoulder of a higher road's core, and none its carriageway runs in", () => {
  const ground = () => 100
  // A primary road along y −2, its edge at y 2, its core to y 4.3; a road beside it along y 5, its
  // carriageway 1 m into the primary's, falling to a mouth at x 0.
  const main = { pts: [v(-200, -2), v(200, -2)] },
    approach = { pts: [v(-180, 5), v(0, 5, "m")] },
    bore = { pts: [v(0, 5, "m"), v(160, 5)], tunnel: true as const }
  const { profile, claims, zAt } = makeProfiler(ground)
  const passOf = (cls: string) =>
    ROAD_PASSES.find((p) => (p.classes as ReadonlyArray<string>).includes(cls))!
  profile([{ item: main, rev: false }], { w: 8, ...passOf("primary") })
  const low: Bound = { x: 0, y: 5, z: 93, kind: "max" }
  profile(
    [approach, bore].map((item) => ({ item, rev: false })),
    { w: 8, ...passOf("residential"), mouths: true },
    [low],
  )
  const g = grid(ground)
  replayClaims(g, claims, new Uint8Array(g.z.length).fill(255), new Uint8Array(g.z.length))
  for (let x = -20; x <= -12; x += 4) {
    const z = zAt(approach, 180 + x)
    assert.ok(z < 100 - ONE_LEVEL, `the approach at x ${x} at ${z.toFixed(2)} m`)
    // At its level, or by the mouth the bore's floor.
    assert.ok(
      nodeAt(g, x, 4) < z + 0.15,
      `(${x}, 4) at ${nodeAt(g, x, 4).toFixed(2)} m, over the approach's ${z.toFixed(2)} m`,
    )
    assert.equal(nodeAt(g, x, 0), 100, `(${x}, 0), in the primary's carriageway`)
  }
  // Out where the approach still lies on one level with the primary, its core keeps its cells.
  assert.equal(nodeAt(g, -160, 4), 100)
  // Nor behind the mouth, over the bore: under the A14 by Cesena a node 4.4 m in fell 5.5 m.
  assert.equal(nodeAt(g, 4, 4), 100, "(4, 4), over the bore")
})

test("a sinking way leaves the ground in a second road's carriageway, whichever of two level roads holds it", () => {
  const ground = () => 100
  // Two roads side by side at 100 m, along y −3 and y 5: the node (x, 0) lies on the shoulder of the
  // one, its edge at y −1, and in the other's carriageway, its edge at y −1 too; and a lower way at
  // 94 m along y 1.
  const line = (y: number, z: number) => ({
    x: [-100, 100],
    y: [y, y],
    s: [0, 200],
    z: Float64Array.of(z, z),
    vertexSample: [0, 1],
  })
  const claim = (y: number, z: number, w: number, rank: number) =>
    claimOf(
      line(y, z),
      () => w,
      rank,
      8,
      () => false,
    )
  const west = claim(-3, 100, 4, 5),
    east = claim(5, 100, 12, 5),
    low = { ...claim(1, 94, 3, 9), sinks: Uint8Array.of(1) }
  for (const claims of [
    [west, east, low],
    [east, west, low],
  ]) {
    const g = grid(ground)
    replayClaims(g, claims, new Uint8Array(g.z.length).fill(255), new Uint8Array(g.z.length))
    assert.equal(nodeAt(g, 0, 0), 100, "in the second road's carriageway")
  }
  // With no second road it takes it.
  const g = grid(ground)
  replayClaims(g, [west, low], new Uint8Array(g.z.length).fill(255), new Uint8Array(g.z.length))
  assert.equal(nodeAt(g, 0, 0), 94, "on the shoulder alone")
})

// The build lets its terrain model go before it fills the grid (docs/map.md, The build's memory), and
// a claim's test of its nodes held the profiler and the model with it: 0.3 GB more at the peak.
test("a claim into a tunnel's mouth does not keep the ground its road was fitted to", async () => {
  const made = () => {
    const ground = () => 100
    const bore = road(1, "tertiary", 6, [v(0, 0, "a"), v(60, 0, "b")], { tunnel: true }),
      out = road(2, "tertiary", 6, [v(60, 0, "b"), v(160, 0)])
    const { profile, claims } = makeProfiler(ground)
    const tertiary = ROAD_PASSES.find(({ classes }) =>
      (classes as ReadonlyArray<string>).includes("tertiary"),
    )
    const { classes: _, ...pass } = tertiary!
    profile(
      [
        { item: bore, rev: false },
        { item: out, rev: false },
      ],
      { w: 6, ...pass, mouths: true, reach: true, meets: true },
    )
    return { claims, ground: new WeakRef(ground) }
  }
  const { claims, ground } = made()
  // One collection may come too early: V8 compiles warm functions on another thread, and the job
  // holds the ground till it ends, late on a busy machine. What the claims hold outlasts them all.
  for (let tries = 0; tries < 100; tries++) {
    await setTimeout(10)
    collect()
    if (ground.deref() === undefined) break
  }
  assert.equal(ground.deref(), undefined)
  // Read after the collections, so the claims were alive through them.
  assert.ok(claims.some((c) => c.past !== undefined))
})
