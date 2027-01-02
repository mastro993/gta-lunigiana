import assert from "node:assert/strict"
import { test } from "node:test"

import { boreAt, groundZ } from "../../../sim/map/ground.ts"
import { MAP } from "../../../sim/map/index.ts"
import { PATH, SR445, tunnelAt } from "../../mouths/__tests__/tunnels.ts"
import { residentAround, vectorsAround } from "../../testing.ts"
import { boreLine, roadBore, toMouth } from "../line.ts"

// The road tunnel the earth section opens over and its line, on the SR445's 172 m tunnel by
// Groppoli (src/render/mouths/__tests__/tunnels.ts), from its east mouth, whose approach climbs to
// it 3–4 m over its last 20–30 m, and on the 87 m path at Equi Terme, bent in the hill.
const spawn = MAP.spawns.player
/** By the south mouth of the A15's tunnel at Montelungo, its line full of joints. */
const MONTELUNGO = { x: -17518, y: 30879 }
residentAround([SR445, PATH, MONTELUNGO, spawn], 300)
const [, id] = tunnelAt(SR445)
const east = MAP.derived.mouths.filter((m) => m.road === id).reduce((a, b) => (b.x > a.x ? b : a))
// Out of the hill at the east mouth.
const [ox, oy] = [Math.cos(east.angle), Math.sin(east.angle)]
/** The ground `d` m out of the east mouth along its way (in where negative). */
const out = (d: number) => {
  const x = east.x + ox * d,
    y = east.y + oy * d
  return { x, y, z: groundZ(x, y, east.z) }
}

test("a tunnel's mouth ahead up its approach is found as far as the look goes, on the way the player heads only", () => {
  const met = (d: number, heading: readonly [number, number], look: number) => {
    const { x, y, z } = out(d)
    return roadBore(x, y, z, heading, look)
  }
  for (const d of [30, 10, 2])
    assert.ok(Math.abs(met(d, [-ox, -oy], 36)!.floor - east.z) < 0.5, `${d} m out`)
  assert.equal(met(40, [-ox, -oy], 36), undefined, "past the look")
  assert.equal(met(10, [ox, oy], 36), undefined, "heading away")
  assert.ok(met(-20, [0, 0], 0) !== undefined, "in it, no heading known")
  assert.equal(roadBore(spawn.x, spawn.y, groundZ(spawn.x, spawn.y), [1, 0], 36), undefined)
})

test("a tunnel's line runs its whole length, 6 m out of each mouth, its floor the tunnel's", () => {
  const { x, y, z } = out(-20),
    { pts, from, to, half } = boreLine(boreAt(x, y, z)!, boreAt, 300),
    n = pts.length / 3
  assert.deepEqual([from, to], [1, n - 2], "its first and last stretch lie out of the mouths")
  let length = 0
  for (let k = from; k < to; k++)
    length += Math.hypot(pts[3 * k + 3]! - pts[3 * k]!, pts[3 * k + 4]! - pts[3 * k + 1]!)
  assert.ok(Math.abs(length - 172 - 4) < 4, `${length} m from mouth to mouth`)
  assert.ok(half > 3 && half < 6, `${half} m to its walls`)
  for (let k = from + 1; k < to - 1; k++) {
    const [px, py, floor] = pts.slice(3 * k, 3 * k + 3) as [number, number, number],
      bore = boreAt(px, py, floor)
    assert.ok(bore !== undefined, `point ${k} in the tunnel`)
    assert.ok(Math.abs(bore.floor - floor) < 0.3, `point ${k}: ${floor} on ${bore.floor}`)
  }
})

test("the nearer mouth lies as far as the line runs to it, round its bends: the 87 m path at Equi Terme, from either end", () => {
  const [road, pathId] = tunnelAt(PATH),
    line: Array<readonly [number, number]> = []
  for (let i = 0; i + 1 < road.pts.length; i += 2) line.push([road.pts[i]!, road.pts[i + 1]!])
  for (const mouth of MAP.derived.mouths.filter((m) => m.road === pathId)) {
    const far = ([x, y]: readonly [number, number]) => Math.hypot(x - mouth.x, y - mouth.y),
      walk = far(line[0]!) < far(line.at(-1)!) ? line : line.toReversed()
    for (const d of [5, 10, 15]) {
      // `d` m in along the line from this mouth's end.
      const len = (k: number) =>
        Math.hypot(walk[k + 1]![0] - walk[k]![0], walk[k + 1]![1] - walk[k]![1])
      let left = d,
        k = 0
      while (k + 2 < walk.length && len(k) < left) [left, k] = [left - len(k), k + 1]
      const t = left / len(k),
        at = toMouth(
          walk[k]![0] + (walk[k + 1]![0] - walk[k]![0]) * t,
          walk[k]![1] + (walk[k + 1]![1] - walk[k]![1]) * t,
          mouth.z,
          100,
        )
      assert.ok(
        at !== undefined && Math.abs(at - d) <= 1,
        `${d} m in from (${mouth.x}, ${mouth.y}): ${at}`,
      )
    }
  }
})

// Regression: the march started at the point `boreAt` gives, which past a joint of the line stays on it, then jumps up to 6 m.
test("a walk down a road tunnel goes as much deeper as it moves, past the joints of its line too", () => {
  const bored = vectorsAround([MONTELUNGO], 50).roads.items.find(
    (r) => r.tunnel === true && r.name === "Galleria Montelungo",
  )
  assert.ok(bored !== undefined)
  const { pts, z } = bored
  let last: number | undefined,
    steps = 0
  for (let k = 0; k + 1 < z.length; k++) {
    const [ax, ay] = [pts[2 * k]!, pts[2 * k + 1]!],
      [dx, dy] = [pts[2 * k + 2]! - ax, pts[2 * k + 3]! - ay],
      n = Math.ceil(Math.hypot(dx, dy))
    for (let j = 0; j < n; j++) {
      const x = ax + (dx * j) / n,
        y = ay + (dy * j) / n
      if (Math.hypot(x - MONTELUNGO.x, y - MONTELUNGO.y) > 200) continue
      const depth = toMouth(x, y, z[k]! + ((z[k + 1]! - z[k]!) * j) / n, 100)
      if (depth === undefined || depth === Number.POSITIVE_INFINITY) {
        last = undefined
        continue
      }
      // The march counts by its half metre.
      if (last !== undefined) assert.ok(Math.abs(depth - last) <= 1.51, `${last} to ${depth} m`)
      last = depth
      steps++
    }
  }
  assert.ok(steps > 60, `${steps} steps`)
})
