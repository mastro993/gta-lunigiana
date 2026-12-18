import assert from "node:assert/strict"
import { test } from "node:test"

import { gridGround } from "../build-ground.ts"
import {
  clearRun,
  deckGround,
  loweredReport,
  END_RUN,
  jointsOf,
  railSlab,
  roadSlab,
  sections,
  type Slab,
  slabNodes,
} from "../deck-ground.ts"
import { decimetre, type DmGrid } from "../terrain.ts"
import { deckShortfalls, meshOf } from "./decks.ts"

/** A 4 m grid of 41 × 21 nodes from (0, 0), its node (i, j) at `z(x, y)`, in decimetres as the build holds it. */
const grid = (z: (x: number, y: number) => number): DmGrid => {
  const cols = 41,
    rows = 21
  return {
    cell: 4,
    cols,
    rows,
    x0: 0,
    y0: 0,
    ax: 0,
    ay: 0,
    dm: Int16Array.from({ length: cols * rows }, (_, n) =>
      decimetre(z((n % cols) * 4, Math.floor(n / cols) * 4), n % cols, Math.floor(n / cols)),
    ),
  }
}
const node = (g: DmGrid, i: number, j: number) => j * g.cols + i
/** Node n's height on `g`, m. */
const zAt = (g: DmGrid, n: number) => g.dm[n]! / 10
/** Where the ground reaches into `slabs`, one bridge's pieces, on `g`'s mesh (decks.ts). */
const short = (g: DmGrid, ...slabs: ReadonlyArray<Slab>) =>
  deckShortfalls(
    slabs.map((slab, k) => [`piece ${k}`, slab] as const),
    meshOf({ heightmap: { ...g, data: Array.from(g.dm) } }),
  )
/** The stretch between `slab`'s end runs on `g`'s mesh, both its ends outer ones. */
const runOf = (g: DmGrid, slab: Slab) =>
  clearRun(sections(slab, gridGround(g).terrainZ), [true, true])
/** A tertiary road's deck 6.5 m wide along y 40 from x 22 to x 138 (mid-cell, clear of the nodes), its profile `za` to `zb`. */
const tertiary = (za: number, zb: number) =>
  roadSlab(
    { cls: "tertiary", w: 6.5 },
    { pts: [22, 40, 80, 40, 138, 40], z: [za, (za + zb) / 2, zb] },
  )

test("deckGround lowers a hump between a deck's end runs to the slab's underside, and no other node", () => {
  // A valley 10 m under a level deck, its approaches at the deck's level behind its ends (x 20 and
  // x 140), and a hump 0.36 m under the deck's top at x 80, across the slab and a cell either side.
  const g = grid((x, y) => (x <= 20 || x >= 140 ? 10 : x === 80 && y >= 32 && y <= 48 ? 9.8 : 0))
  const deck = tertiary(10, 10)
  assert.equal(short(g, deck).length, 1)
  // The approaches behind the ends are the roads' cores: they keep their level.
  const approach = (n: number) => n % g.cols <= 5 || n % g.cols >= 35
  const moved = deckGround(g, [deck], approach)
  // Under the slab (y 36.35–43.65) the top is 10.16 m: 0.9 m under it, floored to 0.1 m.
  assert.deepEqual(
    [8, 9, 10, 11, 12].map((j) => zAt(g, node(g, 20, j))),
    [9.8, 9.2, 9.2, 9.2, 9.8],
  )
  assert.deepEqual(
    [5, 35].map((i) => zAt(g, node(g, i, 10))),
    [10, 10],
  )
  const { nodes, deepest } = loweredReport(moved)
  assert.equal(nodes, 3)
  assert.ok(Math.abs(deepest - 0.6) < 1e-9, `${deepest}`)
  assert.deepEqual(short(g, deck), [])
  // The deck stands clear of the valley from its ends, where it leaves its approaches in the air.
  assert.deepEqual(runOf(g, deck), [0, 116])
})

test("deckGround leaves a bank its slab's edge grazes, lowering the ground under the slab instead", () => {
  // A deck 7.6 m wide along y 40 over a valley at 0 m, its slab reaching y 44.2, 0.2 m into the
  // cells of a bank 20 m high from y 48: under the slab the valley's nodes weigh most, so the bank
  // stays (capping every corner of the cells the slab reaches over cut it to the slab, 10.8 m).
  const g = grid((_, y) => (y >= 48 ? 20 : 0))
  const deck = roadSlab({ cls: "tertiary", w: 7.6 }, { pts: [22, 40, 138, 40], z: [10, 10] })
  assert.deepEqual(
    deckGround(g, [deck], () => false),
    [],
  )
  assert.deepEqual(short(g, deck), [])
  // A knoll at the bank's foot, under the slab's edge at x 80, 0.94 m over its underside: it comes
  // down past the underside, for the bank's weight under the edge, and the bank stays.
  const h = grid((x, y) => (y >= 48 ? 20 : y === 44 && x === 80 ? 10.2 : 0))
  assert.deepEqual(runOf(h, deck), [0, 116])
  deckGround(h, [deck], () => false)
  assert.deepEqual(short(h, deck), [])
  assert.equal(zAt(h, node(h, 20, 12)), 20)
  assert.ok(zAt(h, node(h, 20, 11)) < 9.26, `${zAt(h, node(h, 20, 11))}`)
})

test("deckGround keeps a deck's end runs, where it meets the ground, under the road, END_RUN m at most, and the ground out of its slab past them", () => {
  // The SP59's bridge by Vinca (310573976): falling 5% from its end on a hillside 0.34 m over the
  // road, the deck stands clear of the valley only 19 m along. Its end run stops END_RUN in.
  const g = grid((x) => (x <= 40 ? 12.5 : 0))
  const deck = tertiary(12, 6)
  assert.deepEqual(runOf(g, deck), [END_RUN, 116])
  assert.equal(short(g, deck).length, 1)
  deckGround(g, [deck], () => false)
  assert.deepEqual(short(g, deck), [])
  // The hillside comes down along the end run, under the road: at x 24 the profile is 11.90 m.
  assert.ok(zAt(g, node(g, 6, 10)) <= 11.9, `${zAt(g, node(g, 6, 10))}`)
  // Past it, out of the slab: at x 32 (10 m along) the top is 11.64 m, its underside 10.74 m.
  assert.ok(zAt(g, node(g, 8, 10)) <= 10.74, `${zAt(g, node(g, 8, 10))}`)
  // Behind the end, and a cell either side of the cells the slab reaches over, it stays.
  for (const [i, j] of [
    [4, 10],
    [6, 8],
    [10, 12],
  ] as const)
    assert.equal(zAt(g, node(g, i, j)), 12.5)
})

test("deckGround lowers the ground under a deck lying on it past its end runs, and a rail deck's off its ballast", () => {
  // A deck on the ground the whole way (an OSM bridge drawn over a bank: 143 m of a Cesena one), a
  // bump 0.3 m over its profile at x 80. Past END_RUN its slab's underside is 9.26 m.
  const g = grid((x, y) => (x === 80 && y === 40 ? 10.3 : 10))
  const deck = tertiary(10, 10)
  assert.deepEqual(runOf(g, deck), [END_RUN, 112])
  deckGround(g, [deck], () => false)
  assert.deepEqual(
    [9, 10, 11].map((j) => zAt(g, node(g, 20, j))),
    [9.1, 9.2, 9.2],
  )
  // Behind its ends and two rows off its line, the bank stays.
  for (const [i, j] of [
    [5, 10],
    [35, 10],
    [20, 8],
    [20, 12],
  ] as const)
    assert.equal(zAt(g, node(g, i, j)), 10)
  assert.deepEqual(short(g, deck), [])
  // A rail deck over the same bump: the ballast's top is 0.04 m over the bed.
  const h = grid((x, y) => (x === 80 && y === 40 ? 10.3 : 0))
  const rail = railSlab({ pts: [22, 40, 138, 40], z: [10, 10] })
  assert.equal(rail.half, 2)
  deckGround(h, [rail], () => false)
  assert.equal(zAt(h, node(h, 20, 10)), 9.1)
  assert.deepEqual(short(h, rail), [])
})

test("deckGround lowers the ground at a joint between two pieces of a deck as under the deck whole", () => {
  // The first test's hump under x 80, where OSM splits the deck into two ways: the joint is
  // mid-bridge, no end run, though each piece's slab first lies in the ground there.
  const ground = (x: number, y: number) =>
    x <= 20 || x >= 140 ? 10 : x === 80 && y >= 32 && y <= 48 ? 9.8 : 0
  const whole = grid(ground),
    split = grid(ground)
  const pieces = [
    roadSlab({ cls: "tertiary", w: 6.5 }, { pts: [22, 40, 80, 40], z: [10, 10] }),
    roadSlab({ cls: "tertiary", w: 6.5 }, { pts: [80, 40, 138, 40], z: [10, 10] }),
  ]
  assert.deepEqual(jointsOf(pieces), [
    [[], [1]],
    [[0], []],
  ])
  assert.equal(short(split, ...pieces).length, 2)
  const approach = (n: number) => n % whole.cols <= 5 || n % whole.cols >= 35
  deckGround(whole, [tertiary(10, 10)], approach)
  deckGround(split, pieces, approach)
  assert.deepEqual(split.dm, whole.dm)
  assert.deepEqual(short(split, ...pieces), [])
  // A deck meeting the joint 0.5 m or more off its level is no piece of it.
  assert.deepEqual(jointsOf([pieces[0]!, { ...pieces[1]!, lift: pieces[1]!.lift + 0.5 }]), [
    [[], []],
    [[], []],
  ])
})

// Regression: at Santo Stefano di Magra two yard tracks leave a switch side by side, each on its own deck over the road tunnel
// 99395994, the track at grade behind it; read as joined there, neither kept an end run, and the ground at the switch fell
// 1.5 m under the loop 377677815 leaving it at grade.
test("deckGround keeps the end runs of two decks leaving one point the same way: side by side, no joint", () => {
  // A switch at (22, 40), its two legs on decks over a valley from x 24 to x 90, the track at grade behind it (x < 22).
  const ground = (x: number) => (x > 24 && x < 90 ? 0 : 10)
  const legs = [
    railSlab({ pts: [22, 40, 100, 40], z: [10, 10] }),
    railSlab({ pts: [22, 40, 60, 44, 100, 46], z: [10, 10, 10] }),
  ]
  assert.deepEqual(jointsOf(legs), [
    [[], []],
    [[], []],
  ])
  // A deck on from the switch the other way makes it a joint of all three.
  const on = railSlab({ pts: [2, 40, 22, 40], z: [10, 10] })
  assert.deepEqual(jointsOf([...legs, on]), [
    [[2], []],
    [[2], []],
    [[], [0, 1]],
  ])
  const g = grid(ground)
  deckGround(g, legs, (n) => n % g.cols <= 5)
  // 2 m in from the switch, under both decks: the end run keeps the approach's level, which the at-grade track's last cell
  // reads.
  assert.equal(zAt(g, node(g, 6, 10)), 10)
  assert.equal(gridGround(g).terrainZ(22, 40), 10)
  assert.deepEqual(short(g, ...legs), [])
})

test("slabNodes lists the corners of the cells a slab reaches over, flagging those abeam of its deck", () => {
  const g = grid(() => 0)
  const nodes = new Map(slabNodes(g, [tertiary(10, 10)]))
  // Rows 9–11 (y 36–44) round a slab reaching y 36.35–43.65; columns 5–35 (x 20–140).
  assert.equal(nodes.size, 3 * 31)
  assert.equal(nodes.get(node(g, 20, 10)), true)
  assert.equal(nodes.get(node(g, 20, 9)), true, "y 36: beside the slab, between the deck's ends")
  assert.equal(nodes.get(node(g, 5, 10)), false, "x 20: behind the deck's end")
  assert.equal(nodes.get(node(g, 35, 9)), false, "x 140: past its far end")
  assert.equal(nodes.get(node(g, 20, 8)), undefined)
})

// Regression (#20): the tertiary bridge 23277539 bends 14° at (−15613.6, −6220.8), and the node
// (−15620, −6220) on the outside of the bend lay abeam of neither of its segments, so it counted as
// behind the deck's end: the SP331's core beside the deck kept it 1.7 m over the deck, and the ground
// stood 0.87 m under its top, in its slab.
test("slabNodes flags a node on the outside of a deck's bend abeam of it, between the lines across its two segments", () => {
  const g = grid(() => 0)
  // The bridge's three vertices about its bend, moved by (15640, 6252).
  const bent = roadSlab(
    { cls: "tertiary", w: 6.5 },
    { pts: [28.2, 12.2, 26.4, 31.2, 27.8, 40.9], z: [10, 10, 10] },
  )
  const nodes = new Map(slabNodes(g, [bent]))
  // (20, 32): past the first segment's end, before the second's start, 6.5 m off the bend's vertex.
  assert.equal(nodes.get(node(g, 5, 8)), true, "outside the bend")
  assert.equal(nodes.get(node(g, 7, 2)), false, "behind the deck's first end")
})
