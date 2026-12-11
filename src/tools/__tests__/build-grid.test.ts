// The tile pass's first carving (build-grid.ts): a river line carves no breakwater raised over the
// water it runs out into.
import assert from "node:assert/strict"
import { test } from "node:test"

import { firstCarving, wetOf } from "../build-grid.ts"
import type { WaterF } from "../features.ts"
import { ringBox } from "../geometry.ts"
import { gridLattice, makeGrid, type Span } from "../terrain.ts"
import { waterProfiles } from "../water.ts"

/** The lattice's 26 × 26 nodes (4 m apart) from its node at x = 0, y = 0, on ground at 0.5 m. */
const lattice = gridLattice(),
  COLS = 26,
  SPAN: Span = {
    i0: -lattice.x0 / lattice.cell,
    j0: -lattice.y0 / lattice.cell,
    cols: COLS,
    rows: COLS,
  }
const ground = () => 0.5
/** A river along y = 50 from x 0 to 100, through a jetty from x 41 to 59 either side of it. */
const RIVER: WaterF = {
  id: 1,
  kind: "river",
  w: 4,
  bed: 3,
  depth: 2.5,
  pts: [
    { x: 0, y: 50 },
    { x: 100, y: 50 },
  ],
  from: 0,
}
const JETTY = [41, 41, 59, 41, 59, 59, 41, 59]

test("the first carving raises a breakwater over the water and carves a river line through none of its nodes", () => {
  const win = makeGrid(ground, SPAN)
  const rock = firstCarving(
    win,
    [],
    [{ rings: [JETTY], box: ringBox(JETTY), top: 1.5 }],
    [RIVER],
    waterProfiles([RIVER], ground),
  )
  let raised = 0,
    carved = 0
  win.z.forEach((z, k) => {
    const x = 4 * (k % COLS),
      y = 4 * Math.floor(k / COLS)
    if (rock[k] === 1) {
      assert.equal(z, 1.5, `(${x}, ${y}) on the jetty`)
      raised++
    } else if (y === 48 || y === 52) {
      assert.ok(z < 0, `(${x}, ${y}) in the river's bed`)
      carved++
    }
  })
  // The jetty's cells touch the nodes from x 40 to 60 and y 40 to 60; the river's bed the rest of its rows.
  assert.equal(raised, 6 * 6)
  assert.equal(carved, 2 * (COLS - 6))
})

// Regression: the Fosso della Righetta, a named stream the build sizes 4 m, crosses the Pontremolese's two tracks 3 m apart in
// a culvert under a 4 m embankment (the stream's bed 7 m under the rail head); a stream 4 m wide or more keeps its bed from the
// rail's claims, so the track hung over a V-shaped notch 7.4 m deep at (−20164, 24432). Where the at-grade track shares a
// culvert vertex with it (`culvert:`), the bed is the track's: the stream runs in the culvert under it.
test("a wide stream's bed is kept from the claims but at its culvert under at-grade track, where the rail bed holds the ground", () => {
  const stream = (id: string): WaterF => ({
    id: 2,
    kind: "stream",
    w: 4,
    bed: 3,
    depth: 1,
    pts: [
      { x: 50, y: -100 },
      { x: 50, y: 0, id },
      { x: 50, y: 100 },
    ],
    from: 0,
  })
  const culvert = wetOf([stream("culvert:water2:0")], [], 4)
  assert.equal(culvert(50, 0), false, "at the culvert")
  assert.equal(culvert(51, 6), false, "within the track's cells' corners")
  assert.equal(culvert(51, -6), false)
  assert.equal(culvert(51, 10), true, "past them the bed is the stream's")
  assert.equal(culvert(51, -30), true)
  assert.equal(culvert(60, 0), false, "off the water")
  // Any other shared vertex (a junction) leaves the bed kept.
  assert.equal(wetOf([stream("7401235721")], [], 4)(50, 0), true)
})

// Regression: the track bridge 291684961 by Zeri (8.5 m) spans the Torrente Gordana, which the build sizes 7 m (a band of
// 4.5 m either side of its line), so its south end stands inside the wet band, 2 m off the line. The band kept the
// claims off the ground its path's mouth hold and its approach hold at the deck's level, and the wheels of a car set out
// onto the deck fell 4 m down the bank. The ground past the end of a deck that spans a wide stream is the bank, not the water.
test("a wide stream's band yields past the ends of a deck spanning it, and nowhere else", () => {
  const gordana: WaterF = {
    id: 3,
    kind: "stream",
    w: 7,
    bed: 7,
    depth: 2.5,
    pts: [
      { x: -100, y: 0 },
      { x: 100, y: 0 },
    ],
    from: 0,
  }
  // A deck along x = 0 from y = -2 to y = 6.5 over it; and one along y = 3 beside it, not crossing, from x = 20 to x = 60.
  const decks = [
    {
      pts: [
        { x: 0, y: -2 },
        { x: 0, y: 6.5 },
      ],
      half: 2.5,
    },
    {
      pts: [
        { x: 20, y: 3 },
        { x: 60, y: 3 },
      ],
      half: 2.5,
    },
  ]
  const wet = wetOf([gordana], decks, 4)
  assert.equal(wet(0, -4), false, "past the end 2 m off the line, on the bank")
  assert.equal(wet(1, -5.5), false, "within a cell of the end")
  assert.equal(wet(8, -3), true, "the channel beside the end keeps its bed, past the deck's apron")
  assert.equal(wet(0, 1), true, "under the deck the bed is kept")
  assert.equal(wet(0, 4), true, "inside the band, still under the deck")
  assert.equal(wet(0, 8), false, "off the water")
  assert.equal(wet(30, -3), true, "the band beside the deck")
  assert.equal(wet(-30, 0), true, "far from it")
  assert.equal(wet(18, 3), true, "past the end of a deck running beside the stream, not across it")
  assert.equal(wet(62, 3), true)
})
