import assert from "node:assert/strict"
import { test } from "node:test"

import {
  anchorOf,
  byTile,
  CROWN_RADII,
  crownOf,
  heightOf,
  LANE,
  laneOffset,
  laneWidth,
  SHOULDER,
  shoulderOf,
  TILE,
  tileKey,
  tilesRound,
  treeSize,
} from "../kinds.ts"

/** An L of tiles: i −2…1 by j 0…1 less its notch, tiles (0, 1) and (1, 1). */
const L = new Set(["-2_0", "-1_0", "0_0", "1_0", "-2_1", "-1_1"])
const inL = (i: number, j: number) => L.has(tileKey(i, j))

test("tilesRound: the listed tiles of the nearest ring round an unlisted tile holding any, in key order", () => {
  const keys = (i: number, j: number) => tilesRound(i, j, inL).map(([ti, tj]) => tileKey(ti, tj))
  assert.deepEqual(keys(0, 1), ["-1_0", "0_0", "1_0", "-1_1"])
  assert.deepEqual(keys(1, 1), ["0_0", "1_0"])
  // the first two rings round (3, 3) hold none
  assert.deepEqual(keys(3, 3), ["0_0", "1_0"])
  assert.throws(() => tilesRound(0, 0, () => false), /no listed tile/)
})

test("anchorOf: the region's anchor and its column and row, the first node where the map names none", () => {
  const hm = { cell: 4, x0: -900, y0: -4100 }
  assert.deepEqual(anchorOf({ ...hm, ax: -2900, ay: -6100 }), {
    x: -2900,
    y: -6100,
    i: -500,
    j: -500,
  })
  assert.deepEqual(anchorOf({ ...hm, ax: -100, ay: 3900 }), { x: -100, y: 3900, i: 200, j: 2000 })
  assert.deepEqual(anchorOf(hm), { x: -900, y: -4100, i: 0, j: 0 })
})

test("laneOffset: a oneway 11 m motorway's lane lies inside its right lane, left of the hard shoulder", () => {
  // Two LANE-wide lanes, then the SHOULDER, from the left: lane 2 runs from 1 m left of the
  // centreline to 2.5 m right of it (right is positive).
  const w = 11,
    right = { from: w / 2 - SHOULDER - LANE, to: w / 2 - SHOULDER }
  const side = laneOffset({ cls: "motorway", w, oneway: true })
  const bus = 2.55 // the widest model's body (traffic-models.ts)
  assert.ok(side - bus / 2 >= right.from && side + bus / 2 <= right.to, `lane at ${side} m`)
  // Two-way roads keep w/4 + 0.2 (a 5 m road's 1.45 m), narrower ones 0.5 m.
  assert.equal(laneOffset({ cls: "tertiary", w: 5 }), 1.45)
  assert.equal(laneOffset({ cls: "service", w: 3.5 }), 0.5)
  // Regression: a one-lane motorway carriageway (`lanes=1`, 6.5 m) put its lane's middle 1.5 m left
  // of the centreline, so the clamped lane straddled the shoulder's line. Its shoulder narrows to
  // what the lane leaves, 1.5 m, and the lane lies in the middle.
  const single = { cls: "motorway", w: laneWidth("motorway", 1)!, oneway: true }
  assert.equal(shoulderOf(single), 1.5)
  assert.equal(laneOffset(single), 0)
  assert.equal(shoulderOf({ cls: "motorway", w: 11 }), SHOULDER)
  assert.equal(shoulderOf({ cls: "trunk", w: 7 }), 0)
  // A oneway road narrower than a lane drives on its centreline, a wider one in its right lane.
  assert.equal(laneOffset({ cls: "service", w: 3.5, oneway: true }), 0)
  assert.equal(laneOffset({ cls: "unclassified", w: 5, oneway: true }), 0.75)
})

test("laneWidth: a main road's lanes tag gives LANE per lane, plus a motorway's shoulder; other classes keep their default", () => {
  assert.equal(laneWidth("primary", 2), 7)
  assert.equal(laneWidth("motorway", 2), 10)
  assert.equal(laneWidth("tertiary", 2), undefined)
})

test("byTile orders the items by their points' tiles, south to north then west to east, each tile's by index", () => {
  // Item k at a point in the tile `at[k]`, k metres into it.
  const at = [
    [0, 0],
    [-1, 1],
    [1, 0],
    [0, 0],
    [-1, 0],
    [0, -1],
    [1, 0],
    [0, 1],
  ] as const
  const order = byTile(at.length, (k) => ({
    x: at[k]![0] * TILE + k,
    y: at[k]![1] * TILE + k,
  }))
  assert.deepEqual(Array.from(order), [5, 4, 0, 3, 2, 6, 1, 7])
})

test("a tree's size keeps its height and crown to the decimetre, the tallest canopy and the widest crown included", () => {
  for (const [height, crown] of [
    [12, 3.5],
    [0, CROWN_RADII.least],
    [127, CROWN_RADII.most],
    [23.45, 2.04],
  ] as const) {
    const size = treeSize({ height, crown })
    assert.equal(heightOf(size), Math.round(height * 10) / 10)
    assert.equal(crownOf(size), Math.round(crown * 10) / 10)
  }
  assert.throws(() => treeSize({ height: 12, crown: 13 }), /crown of 13 m does not pack/)
})
