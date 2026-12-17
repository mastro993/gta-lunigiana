import assert from "node:assert/strict"
import { test } from "node:test"

import { gridGround } from "../build-ground.ts"
import type { V } from "../geometry.ts"
import { replayClaims } from "../grid-claims.ts"
import { makeProfiler } from "../profiles.ts"
import type { Grid } from "../terrain.ts"

const v = (x: number, y: number): V => ({ x, y })
/** A 4 m grid over x −20…620, y −20…20, its nodes at the heights of `ground`. */
const grid = (ground: (x: number, y: number) => number): Grid => {
  const cols = 161,
    rows = 11
  return {
    cell: 4,
    cols,
    rows,
    x0: -20,
    y0: -20,
    ax: -20,
    ay: -20,
    z: Float64Array.from({ length: cols * rows }, (_, n) =>
      ground(-20 + 4 * (n % cols), -20 + 4 * Math.floor(n / cols)),
    ),
  }
}

/** The most (m) the terrain mesh stands over the road's level inside its carriageway, 5 m wide along y `y0`, between x 100 and 500. */
const liftOver = (
  ground: (x: number, y: number) => number,
  y0: number,
  clear: boolean,
  w = 5,
): number => {
  const { profile, claims } = makeProfiler(ground)
  profile([{ item: { pts: [v(0, y0), v(600, y0)] }, rev: false }], {
    w,
    rank: 1,
    grade: 0.025,
    half: 20,
    tol: 0.03,
    ...(clear ? { clear: true as const } : {}),
  })
  const g = grid(ground)
  replayClaims(g, claims, new Uint8Array(g.z.length).fill(255), new Uint8Array(g.z.length))
  const terrain = gridGround(g).terrainZ
  let worst = -Infinity
  for (let x = 100; x <= 500; x += 1)
    for (let o = -w / 2; o <= w / 2; o += 0.25)
      worst = Math.max(worst, terrain(x, y0 + o) - ground(x, y0))
  return worst
}

// Regression (issue #211): a road's core reaches half a cell past its carriageway, so on a bank the
// outer node of the cell its uphill edge crosses lay in the blend, over the road, and the mesh
// carried its height onto the carriageway: Via Canossa's 5 m road stood 0.18–0.41 m under the
// terrain a metre or two off its centreline, enough to overturn a tractor.
test("a road that keeps the terrain clear has none over its profile inside its carriageway, on a bank rising from its edge", () => {
  // A 45° bank rising north of a 5 m road along y −1.4: the node row at y 4 stands 5.4 m out, past
  // the 4.8 m core, and the carriageway's north edge (y 1.1) crosses the cell below it.
  const bank = (_x: number, y: number) => 100 + y
  assert.ok(liftOver(bank, -1.4, false) > 0.1, "the core alone leaves the terrain over the road")
  assert.ok(
    liftOver(bank, -1.4, true) <= 0.1,
    "the nodes of the cell the edge crosses join the core",
  )
})

/** The grid after the claims of a road along y −1.4 over a 45° bank, with `clear` and with every node `protected` or not. */
const replayed = (clear: boolean, protectAll: boolean): Grid => {
  const ground = (_x: number, y: number) => 100 + y
  const { profile, claims } = makeProfiler(ground)
  profile([{ item: { pts: [v(0, -1.4), v(600, -1.4)] }, rev: false }], {
    w: 5,
    rank: 1,
    grade: 0.025,
    half: 20,
    tol: 0.03,
    ...(clear ? { clear: true as const } : {}),
  })
  const g = grid(ground)
  replayClaims(
    g,
    claims,
    new Uint8Array(g.z.length).fill(255),
    new Uint8Array(g.z.length).fill(protectAll ? 1 : 0),
  )
  return g
}

test("the cap only lowers, and leaves the nodes a wide stream protects", () => {
  const plain = replayed(false, false),
    capped = replayed(true, false)
  let lowered = 0
  for (let n = 0; n < plain.z.length; n++) {
    assert.ok(capped.z[n]! <= plain.z[n]! + 1e-9, `node ${n} was raised`)
    if (capped.z[n]! < plain.z[n]! - 1e-9) lowered++
  }
  assert.ok(lowered > 0, "the cap lowered nothing")
  assert.deepEqual(replayed(true, true).z, replayed(false, true).z)
})
