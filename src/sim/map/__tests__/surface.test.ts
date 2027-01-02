import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { segDist2 } from "../../collide.ts"
import { atGrade, boreAt, roadLevel, terrainZ } from "../ground.ts"
import { BORE_KERB } from "../kinds.ts"
import { surfaceAt } from "../surface.ts"
import { roadsNear } from "./vectors-near.ts"

const FOREST = { x: 500, y: -400 },
  MEADOW = { x: -329, y: 1078 }
/** The roads of the four tiles round Monzone station (-493.8, 436.9) and the tiles' corner (0, 0). */
const ROADS = roadsNear(-493.8, 436.9, 1500)

test("surfaces: road carriageways by their OSM surface, the forest floor, a meadow", () => {
  // Midway along the longest segment of the first road of each surface, away from any junction.
  const cases = [
    ["tertiary", "asphalt", "asphalt"],
    ["path", "paving_stones", "stone"],
    ["track", "unpaved", "dirt"],
    ["track", "gravel", "gravel"],
  ] as const
  for (const [cls, surface, expected] of cases) {
    const { pts } = ROADS.find(
      (r) => r.cls === cls && r.surface === surface && r.tunnel !== true && r.bridge !== true,
    )!
    const length = (i: number) => (pts[i + 2]! - pts[i]!) ** 2 + (pts[i + 3]! - pts[i + 1]!) ** 2
    let k = 0
    for (let i = 0; i + 3 < pts.length; i += 2) if (length(i) > length(k)) k = i
    assert.equal(
      surfaceAt((pts[k]! + pts[k + 2]!) / 2, (pts[k + 1]! + pts[k + 3]!) / 2),
      expected,
      surface,
    )
  }
  assert.equal(surfaceAt(FOREST.x, FOREST.y), "leaves")
  assert.equal(surfaceAt(MEADOW.x, MEADOW.y), "grass")
})

test("surfaces by level: the hillside over a tunnel is its own cover, the deck only on the deck", () => {
  const tunnel =
    ROADS.find((r) => r.tunnel === true && r.surface === "unpaved" && r.cls === "track") ??
    ROADS.find((r) => r.tunnel === true && r.cls === "track")!
  const k = Math.floor(tunnel.z.length / 2) - 1
  const x = (tunnel.pts[2 * k]! + tunnel.pts[2 * k + 2]!) / 2,
    y = (tunnel.pts[2 * k + 1]! + tunnel.pts[2 * k + 3]!) / 2,
    floor = (tunnel.z[k]! + tunnel.z[k + 1]!) / 2
  assert.notEqual(surfaceAt(x, y, floor + 30), surfaceAt(x, y, floor), "30 m up the hillside")
  assert.equal(surfaceAt(x, y, floor), surfaceAt(x, y), "in the tunnel, as without a level")
})

/** The road in a tunnel whose line passes nearest (x, y), and the index of its segment there. */
const tunnelAt = (x: number, y: number) =>
  roadsNear(x, y, 50)
    .filter((road) => road.tunnel === true)
    .flatMap((road) =>
      Array.from({ length: road.z.length - 1 }, (_, k) => {
        const [ax, ay, bx, by] = road.pts.slice(2 * k, 2 * k + 4)
        return { road, k, d2: segDist2(x, y, ax!, ay!, bx!, by!).d2 }
      }),
    )
    .reduce((best, other) => (other.d2 < best.d2 ? other : best))

// Regression: a walk along the SR445's bore wall by Groppoli, 28 m under a wooded hill, stepped on
// leaves from 0.5 m past the carriageway (issue #360).
test("surfaces in a road tunnel's bore: its road's out to both walls, the hill's cover over it and past its walls", () => {
  const { road, k } = tunnelAt(-2330, 4420)
  const [ax, ay, bx, by] = road.pts.slice(2 * k, 2 * k + 4) as [number, number, number, number],
    length = Ops.hypot(bx - ax, by - ay),
    floor = (road.z[k]! + road.z[k + 1]!) / 2
  for (const side of [-1, 1]) {
    /** The point `off` m past the carriageway's edge, midway along the segment. */
    const past = (off: number) => {
      const d = side * (road.w / 2 + off)
      return [(ax + bx) / 2 - ((by - ay) / length) * d, (ay + by) / 2 + ((bx - ax) / length) * d]
    }
    for (const off of [-1, 0.4, 0.6, BORE_KERB - 0.05]) {
      const [x, y] = past(off) as [number, number]
      assert.notEqual(boreAt(x, y, floor), undefined, `${off} m past the edge, in the bore`)
      assert.equal(surfaceAt(x, y, floor), "asphalt", `${off} m past the edge, on the floor`)
      assert.equal(surfaceAt(x, y, terrainZ(x, y)), "leaves", `${off} m past the edge, on the hill`)
    }
    const [x, y] = past(BORE_KERB + 0.05) as [number, number]
    assert.equal(surfaceAt(x, y, floor), "leaves", "past the wall")
  }
})

// Regression: under a road over it, a tunnel's floor was that road's surface (issue #360).
test("surfaces where a way passes over a road tunnel: each its own, by the level, however low over the floor", () => {
  // Equi Terme's concrete path tunnel: 7.5 m under a stone-paved way, and 0.6 m under a dirt path by its mouth.
  for (const [x, y, height, surface] of [
    [1969.6, 911.7, 7.5, "stone"],
    [1968.55, 963.35, 0.6, "dirt"],
  ] as const) {
    const floor = roadLevel(tunnelAt(x, y).road.index, x, y)!,
      over = atGrade(x, y)
    assert.ok(Math.abs(over - floor - height) < 0.1, `${over - floor} m over the floor`)
    assert.equal(surfaceAt(x, y, floor), "asphalt", "in the tunnel, its concrete")
    assert.equal(surfaceAt(x, y, over), surface, `on the way ${height} m over it`)
  }
})
