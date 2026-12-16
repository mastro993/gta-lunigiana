import assert from "node:assert/strict"
import { test } from "node:test"

import type { RailF } from "../features.ts"
import { type BedLine, bedLimits, bedReport, extraLevels, railBed } from "../rail-bed.ts"
import type { Grid } from "../terrain.ts"

/** A 4 m grid of 21 × 11 nodes from (0, 0), all at 10 m. */
const flat = (): Grid => ({
  cell: 4,
  cols: 21,
  rows: 11,
  x0: 0,
  y0: 0,
  ax: 0,
  ay: 0,
  z: new Float64Array(21 * 11).fill(10),
})
const node = (g: Grid, i: number, j: number) => j * g.cols + i
/** The rail bed of `lines` laid into `g`, what it moved summed up. */
const lay = (
  g: Grid,
  lines: ReadonlyArray<BedLine>,
  crossings: ReadonlyArray<readonly [number, number]>,
  keep?: (k: number) => boolean,
) => bedReport(railBed(g, bedLimits(g, lines, crossings), keep))

test("railBed lowers the corners of every cell the at-grade rail runs through, away from level crossings", () => {
  const g = flat()
  // A road beside the line left nodes 0.8 m over it (Via Riolo); one node two cells off stays.
  for (const [i, j] of [
    [3, 5],
    [4, 6],
    [10, 5],
    [10, 6],
    [6, 8],
  ] as const)
    g.z[node(g, i, j)] = 10.8
  // The rail at y 21 (inside row 5 of cells), level at 10 m; a level crossing at x 40.
  const result = lay(g, [{ pts: [0, 21, 80, 21], z: [10, 10] }], [[40, 21]])
  assert.equal(g.z[node(g, 3, 5)], 10)
  assert.equal(g.z[node(g, 4, 6)], 10)
  assert.equal(g.z[node(g, 6, 8)], 10.8, "two cells off the line")
  // Within 6 m of the crossing the road decides: the cells x 36–44 keep their corners.
  assert.equal(g.z[node(g, 10, 5)], 10.8)
  assert.equal(g.z[node(g, 10, 6)], 10.8)
  assert.equal(result.nodes, 2)
  assert.ok(Math.abs(result.deepest - 0.8) < 1e-9)
  // Terrain 1 m over a rail rising 0.1 m per cell: each corner takes the lowest rail end of the cells
  // it is a corner of, plus 0.05 m floored to the grid's 0.1 m.
  const h = flat()
  h.z.fill(13)
  lay(h, [{ pts: [0, 21, 80, 21], z: [10, 12] }], [])
  assert.deepEqual(
    [node(h, 1, 5), node(h, 19, 6), node(h, 20, 5), node(h, 10, 8)].map((n) => h.z[n]),
    [10, 11.8, 11.9, 13],
  )
})

// Regression: a corner of a cell the line clips stood outside the profile's core,
// left 7 m down in a river's carve north of the Aulella bridge.
test("railBed raises the corners under the rail to 0.5 m below it, but not a road's or a river's", () => {
  const g = flat()
  for (const [i, j] of [
    [3, 5],
    [4, 6],
    [7, 5],
  ] as const)
    g.z[node(g, i, j)] = 3
  const kept = node(g, 7, 5)
  const result = lay(g, [{ pts: [0, 21, 80, 21], z: [10, 10] }], [], (n) => n === kept)
  assert.deepEqual(
    [node(g, 3, 5), node(g, 4, 6), kept].map((n) => g.z[n]),
    [9.5, 9.5, 3],
  )
  assert.equal(result.raised, 2)
  assert.ok(Math.abs(result.fill - 6.5) < 1e-9)
})

// Regression (the coast's merge with Pontremoli's part): the hold of a path's cut under a deck
// (build-grid.ts) kept the path 215212848's node at 213.5 m, 6.4 m under the rail at the end of the
// bridge 171462124, a corner of the triangle the first metres of at-grade track stand on: the track
// stood 1.5 m over the mesh. Luni's footway 677363075 under the Genova-Pisa's decks, which the hold
// is for, has its cut at the corner of the cell its track's stretch stands off the mesh of.
test("railBed raises a held node only where the mesh under the track reads it: the corners of the triangle a stretch lies in", () => {
  // The rail at 10 m: the stretch from (22.5, 21) to (23.5, 23) lies in the south-east triangle of
  // the cell x 20-24, y 20-24 (the lattice's (5, 5)), the one from (40.5, 21.5) to (41, 22.5) in the
  // north-west triangle of the cell x 40-44, y 20-24 ((10, 5)). Each cell's fourth corner is held.
  const g = flat()
  const held = [
    [6, 5], // the first cell's south-east corner, in its triangle
    [5, 6], // its north-west corner, off it
    [11, 5], // the second cell's south-east corner, off its triangle
    [10, 6], // its north-west corner, in it
  ] as const
  for (const [i, j] of held) g.z[node(g, i, j)] = 3
  const keep = (k: number, mesh: boolean) => !mesh && held.some(([i, j]) => k === node(g, i, j))
  railBed(
    g,
    bedLimits(
      g,
      [
        { pts: [22.5, 21, 23.5, 23], z: [10, 10] },
        { pts: [40.5, 21.5, 41, 22.5], z: [10, 10] },
      ],
      [],
    ),
    keep,
  )
  assert.deepEqual(
    held.map(([i, j]) => g.z[node(g, i, j)]),
    [9.5, 3, 3, 9.5],
  )
})

test("railBed moves only the nodes a line's bed may write: a run-out's, beyond the play area", () => {
  const g = flat()
  g.z.fill(11)
  // The line west of x 40 is in play and laid already; its run-out on east of it writes only past x 40.
  lay(g, [{ pts: [40, 21, 80, 21], z: [10, 10], writes: (x) => x > 40 }], [])
  assert.deepEqual(
    [node(g, 10, 5), node(g, 11, 5), node(g, 20, 6)].map((n) => g.z[n]),
    [11, 10, 10],
  )
})

test("railBed moves a window's nodes as it moves the whole grid's", () => {
  const whole = flat(),
    span = { i0: 5, j0: 3, cols: 9, rows: 6 }
  whole.z.forEach((_, n) => (whole.z[n] = 9 + ((n * 7) % 13) / 5))
  const part: Grid = {
    ...whole,
    span,
    z: Float64Array.from({ length: span.cols * span.rows }, (_, k) => {
      const i = span.i0 + (k % span.cols),
        j = span.j0 + Math.floor(k / span.cols)
      return whole.z[node(whole, i, j)]!
    }),
  }
  const lines = [{ pts: [0, 21, 80, 23], z: [10, 10.6] }]
  const moved = railBed(whole, bedLimits(whole, lines, [[60, 22]]))
  const inside = railBed(part, bedLimits(part, lines, [[60, 22]]))
  assert.ok(inside.length > 0 && inside.length < moved.length)
  assert.deepEqual(
    inside,
    moved.filter(([n]) => {
      const i = n % whole.cols,
        j = Math.floor(n / whole.cols)
      return i >= 5 && i < 14 && j >= 3 && j < 9
    }),
  )
  part.z.forEach((z, k) =>
    assert.equal(z, whole.z[node(whole, 5 + (k % 9), 3 + Math.floor(k / 9))]),
  )
})

test("extraLevels gives an extra track the nearest running track's level, and its switch vertex the line's own", () => {
  const line: RailF = {
    id: 1,
    pts: [
      { x: 0, y: 0 },
      { x: 100, y: 0, id: "sw" },
    ],
  }
  const siding: RailF = {
    id: -1,
    pts: [
      { x: 100, y: 0, id: "sw" },
      { x: 20, y: 6 },
      { x: 0, y: 8, id: "lc" },
    ],
  }
  const nodeZ = new Map([["sw", 12.05]])
  const levels = extraLevels(
    [siding],
    [{ piece: line, dense: { pts: line.pts, z: [10, 12] } }],
    nodeZ,
  )
  const { z, dense } = levels.get(siding)!
  assert.equal(z[0], 12.05, "the switch: the line's own elevation there")
  assert.ok(Math.abs(z[1]! - 10.4) < 1e-9, "beside x 20 of a line rising from 10 to 12 m")
  assert.ok(Math.abs(z[2]! - 10) < 1e-9)
  assert.equal(nodeZ.get("lc"), z[2], "a road crossing the siding is pinned to it")
  assert.deepEqual(dense.pts[0], siding.pts[0])
})
