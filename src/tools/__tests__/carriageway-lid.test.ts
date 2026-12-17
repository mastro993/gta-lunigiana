import assert from "node:assert/strict"
import { test } from "node:test"

import { gridGround } from "../build-ground.ts"
import { type Carriageway, lidCarriageways } from "../carriageway-lid.ts"
import { decimetre, type DmGrid } from "../terrain.ts"

/** A 4 m grid of 41 × 41 nodes from (0, 0), its node (i, j) at `z(x, y)`, in decimetres as the build holds it. */
const grid = (z: (x: number, y: number) => number): DmGrid => {
  const cols = 41,
    rows = 41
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
const node = (g: DmGrid, x: number, y: number) => (y / 4) * g.cols + x / 4
/** The node at (x, y)'s height on `g`, m. */
const zAt = (g: DmGrid, x: number, y: number) => g.dm[node(g, x, y)]! / 10

/**
 * How far the drawn mesh stands over `road` at most inside its carriageway (w / 2 round each
 * segment, as the game reads a road, `groundZ`, less its pad), sampled every 0.1 m, against the lowest level of the
 * segments holding a point, m; and where.
 */
const worstRise = (g: DmGrid, road: Carriageway) => {
  const { terrainZ } = gridGround(g),
    half = road.w / 2
  let worst = -Infinity,
    at = ""
  const xs = road.pts.filter((_, k) => k % 2 === 0),
    ys = road.pts.filter((_, k) => k % 2 === 1)
  for (let x = Math.min(...xs) - half; x <= Math.max(...xs) + half; x += 0.1)
    for (let y = Math.min(...ys) - half; y <= Math.max(...ys) + half; y += 0.1) {
      let level = Infinity
      for (let k = 0; k + 1 < road.z.length; k++) {
        const ax = road.pts[2 * k]!,
          ay = road.pts[2 * k + 1]!,
          dx = road.pts[2 * k + 2]! - ax,
          dy = road.pts[2 * k + 3]! - ay,
          t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
        if (Math.hypot(ax + dx * t - x, ay + dy * t - y) > half) continue
        level = Math.min(level, road.z[k]! + (road.z[k + 1]! - road.z[k]!) * t)
      }
      if (level === Infinity) continue
      const rise = terrainZ(x, y) - level
      if (rise > worst) [worst, at] = [rise, `${x.toFixed(1)},${y.toFixed(1)}`]
    }
  return { rise: worst, at }
}

/** No floors: every node may come down. */
const free = () => undefined

// Regression: cored at max(w / 2 + 2.3, 3) m alone, a cell the carriageway's edge crossed kept its
// outer corner in the blend on a bank, and its triangle carried the bank onto the road: Via
// Canossa's ground stood 0.4 m over its centreline 2 m out (issue #211).
test("lidCarriageways brings a bank's triangles under a road off the grid's lines, leaving the bank past them and the downhill side", () => {
  // A 5 m road at 100 m along y 81 (between two rows of nodes), a bank rising 1 m a metre north of
  // y 83 and a slope falling south of y 79.
  const bank = (_x: number, y: number) => (y > 83 ? 100 + (y - 83) : y < 79 ? 100 - (79 - y) : 100)
  const g = grid(bank),
    road: Carriageway = { pts: [20, 81, 140, 81], z: [100, 100], w: 5 }
  assert.ok(worstRise(g, road).rise > 0.5, "the bank stands over the road before")
  const lowered = lidCarriageways(g, [road], free)
  const { rise, at } = worstRise(g, road)
  assert.ok(rise <= 0.05 + 1e-9, `${rise.toFixed(3)} m over at ${at}`)
  // The row north of the road comes down to it; the one past it, out of the carriageway's cells, stays.
  assert.equal(zAt(g, 80, 84), 100)
  assert.equal(zAt(g, 80, 88), 105)
  assert.equal(zAt(g, 80, 76), 97)
  assert.ok(
    lowered.every(([n]) => Math.floor(n / g.cols) === 21),
    "only the row at y 84 moved",
  )
})

test("lidCarriageways leaves the terrain beside a steep road at its level there: no node sinks under the road beside it", () => {
  // A 4 m road climbing 20 % east, the terrain the road's plane but for a 0.6 m lump 2 m off its edge.
  const g = grid((x, y) => 50 + 0.2 * x + (x === 80 && y === 84 ? 0.6 : 0)),
    road: Carriageway = { pts: [20, 80, 140, 80], z: [54, 78], w: 4 }
  lidCarriageways(g, [road], free)
  assert.equal(zAt(g, 80, 84), 66)
  // Past its top end the slope rises on over the end's level (the half disc there is the road's): up to it, nothing else moves.
  for (let x = 0; x <= 140; x += 4)
    for (const y of [76, 84])
      if (x !== 80 || y !== 84) assert.equal(zAt(g, x, y), Math.round((50 + 0.2 * x) * 10) / 10)
  assert.ok(worstRise(g, road).rise <= 0.05 + 1e-9)
})

test("lidCarriageways keeps a hairpin's lower arm clear of the bank its upper arm stands on, and the wedge round its bend", () => {
  // A track climbing west along y 60, turning at x 40 and climbing back east along y 70, 4 m wide,
  // on a slope rising 0.5 m a metre north.
  const g = grid((_x, y) => 70 + 0.5 * (y - 60)),
    road: Carriageway = {
      pts: [120, 60, 40, 60, 36, 65, 40, 70, 120, 70],
      z: [70, 74, 74.5, 75, 79],
      w: 4,
    }
  assert.ok(worstRise(g, road).rise > 0.9, "the slope stands over the lower arm before")
  lidCarriageways(g, [road], free)
  const { rise, at } = worstRise(g, road)
  assert.ok(rise <= 0.05 + 1e-9, `${rise.toFixed(3)} m over at ${at}`)
})

test("lidCarriageways keeps the wedge round a left bend clear: the same hairpin driven down from its upper arm", () => {
  const g = grid((_x, y) => 70 + 0.5 * (y - 60)),
    road: Carriageway = {
      pts: [120, 70, 40, 70, 36, 65, 40, 60, 120, 60],
      z: [79, 75, 74.5, 74, 70],
      w: 4,
    }
  lidCarriageways(g, [road], free)
  const { rise, at } = worstRise(g, road)
  assert.ok(rise <= 0.05 + 1e-9, `${rise.toFixed(3)} m over at ${at}`)
})

test("lidCarriageways leaves the hill past an end that is a joint, where the road goes on into a tunnel's mouth or onto a deck, and brings it down past an open end", () => {
  // A 5 m road along y 81 ending at x 80, where a hill rises 1 m a metre east.
  const hill = (x: number) => (x > 80 ? 100 + (x - 80) : 100),
    road: Carriageway = { pts: [20, 81, 80, 81], z: [100, 100], w: 5 }
  const open = grid(hill)
  lidCarriageways(open, [road], free)
  assert.ok(zAt(open, 84, 80) < 104 && zAt(open, 84, 84) < 104, "the end's half disc")
  const joined = grid(hill)
  // Up to the joint the road lies on the ground already: nothing moves.
  assert.deepEqual(lidCarriageways(joined, [{ ...road, joints: [false, true] }], free), [])
  assert.equal(zAt(joined, 84, 80), 104)
})

test("lidCarriageways keeps a node at its floor (the rail bed's) and brings its triangles' other corners to the road", () => {
  const g = grid((_x, y) => (y > 83 ? 101 : 100)),
    road: Carriageway = { pts: [20, 81, 140, 81], z: [100, 100], w: 5 },
    held = node(g, 80, 84)
  lidCarriageways(g, [road], (n) => (n === held ? 101 : undefined))
  assert.equal(zAt(g, 80, 84), 101)
  // Its neighbours on the row carry the triangles it holds up.
  assert.equal(zAt(g, 84, 84), 100)
  assert.ok(zAt(g, 80, 80) <= 100)
})

test("lidCarriageways lowers nothing where the terrain stands under every road", () => {
  const g = grid(() => 90),
    before = Int16Array.from(g.dm)
  const lowered = lidCarriageways(
    g,
    [
      { pts: [20, 81, 140, 81], z: [100, 100], w: 5 },
      { pts: [80, 20, 80, 140], z: [95, 105], w: 7 },
    ],
    free,
  )
  assert.deepEqual(lowered, [])
  assert.deepEqual(g.dm, before)
})
