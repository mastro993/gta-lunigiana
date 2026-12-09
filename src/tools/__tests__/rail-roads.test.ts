import assert from "node:assert/strict"
import { test } from "node:test"

import { laneOffset } from "../../sim/map/kinds.ts"
import type { V } from "../geometry.ts"
import { RAIL_CLEAR } from "../rail-clear.ts"
import { clearRoadsOfTrack, type Beside } from "../rail-roads.ts"

const v = (x: number, y: number, id?: string): V => (id === undefined ? { x, y } : { x, y, id })
const none = () => false
/** A straight track along y 0, from x −100 to 300. */
const track = [[v(-100, 0), v(300, 0)]]
const road = (pts: Array<V>, extra: Partial<Beside> = {}): Beside => ({
  cls: "unclassified",
  w: 5,
  pts,
  ...extra,
})
/** The least distance (m) from the road's lane, either side of its line, to the track along y 0. */
const lane = (r: Beside, pts: ReadonlyArray<V>) =>
  Math.min(...pts.map((p) => Math.abs(p.y) - laneOffset(r)))

// Regression: the Luni road 311357972 (issue #21) runs beside the Genova–Pisa 2.3 m from it at its
// middle vertex, its lane 0.84 m from the rails: the clearance rule stopped the build there.
test("clearRoadsOfTrack pushes a road's vertices and stretches off the track until its lane is clear", () => {
  const luni = road([v(0, 8, "a"), v(50, 6, "b"), v(100, 2.3, "c"), v(150, 6, "d"), v(200, 8, "e")])
  assert.ok(lane(luni, luni.pts) < RAIL_CLEAR)
  const moved = new Map<string, V>()
  const [out] = clearRoadsOfTrack([luni], track, none, moved)
  assert.ok(lane(luni, out!) >= RAIL_CLEAR, `lane ${lane(luni, out!)} m from the track`)
  // The ends stay, so does a vertex already clear, and the moved ones are reported.
  assert.deepEqual([out![0], out!.at(-1)], [luni.pts[0], luni.pts[4]])
  assert.deepEqual([...moved.keys()], ["c"])
  assert.ok(moved.get("c")!.y > 2.3 && moved.get("c")!.y < 5)
  // Each stretch between two vertices stays clear too, to the metre.
  for (let i = 1; i < out!.length; i++)
    for (let k = 0; k <= 4; k++) {
      const y = out![i - 1]!.y + ((out![i]!.y - out![i - 1]!.y) * k) / 4
      assert.ok(Math.abs(y) - laneOffset(luni) >= RAIL_CLEAR - 1e-9, `y ${y}`)
    }
})

// Regression: Via Cerchio (8 m wide) ends on the Luni road's vertex 2.3 m from the track: the
// junction moves once for both, to the wider lane's distance, and the two roads still meet.
test("clearRoadsOfTrack moves a junction once for the roads that meet there, to the widest lane's distance", () => {
  const along = road([v(0, 8), v(100, 2.3, "j"), v(200, 8)])
  const cerchio = road([v(100, 80), v(100, 2.3, "j")], { w: 8 })
  const moved = new Map<string, V>()
  const [a, b] = clearRoadsOfTrack([along, cerchio], track, none, moved)
  const j = moved.get("j")!
  assert.deepEqual(
    a!.find((p) => p.id === "j"),
    j,
  )
  assert.deepEqual(b!.at(-1), j)
  assert.ok(Math.abs(j.y) - laneOffset(cerchio) >= RAIL_CLEAR, `lane ${Math.abs(j.y) - 2.2} m`)
  assert.ok(lane(along, a!) >= RAIL_CLEAR && lane(cerchio, b!.slice(-3)) >= RAIL_CLEAR)
})

// Regression: a wide road's lane lies up to its lane offset (a primary's 2.85 m at 10.6 m) off its
// middle, so the track must be looked for that far past RAIL_CLEAR: the index stopped at 5.3 m, and
// a primary whose middle runs 5.4 m from the track, its lane 2.55 m, was found offending but never
// pushed, so the clearance rule stopped the build.
test("clearRoadsOfTrack pushes a wide road whose middle lies past RAIL_CLEAR plus a narrow road's lane offset", () => {
  const wide = road([v(0, 5.4, "a"), v(100, 5.4, "b"), v(200, 5.4, "c")], {
    cls: "primary",
    w: 10.6,
  })
  assert.ok(lane(wide, wide.pts) < RAIL_CLEAR)
  const [out] = clearRoadsOfTrack([wide], track, none)
  // Its ends stay; every other point of it, the stretches between its vertices too, is clear.
  const inner = out!.slice(1, -1)
  assert.ok(inner.length > 3 && lane(wide, inner) >= RAIL_CLEAR, `lane ${lane(wide, inner)} m`)
})

test("clearRoadsOfTrack leaves a clear road, a bridge, a crossing road, a path, a driveway tip, a short stretch and a held vertex alone", () => {
  const clear = road([v(0, 9), v(100, 8), v(200, 9)])
  const bridge = road([v(0, 8), v(100, 2.3), v(200, 8)], { bridge: true })
  const crossing = road([v(40, 20), v(50, 2.3), v(60, -20)])
  const held = road([v(0, 8), v(100, 2.3, "s"), v(200, 8)])
  // Not for traffic, or only 22 m of it along the track, or a tip that ends near it: none is a road
  // drawn along the track, and the build passes them as they are (the Aulla driveway 2.4 m from it).
  const path = road([v(0, 8), v(100, 2.3), v(200, 8)], { cls: "path", w: 1.5 })
  const tip = road([v(50, 30), v(50, 2.5)])
  const short = road([v(0, 9), v(45, 3.5), v(55, 3.5), v(100, 9)])
  const [a, b, c, d, e, f, g] = clearRoadsOfTrack(
    [clear, bridge, crossing, held, path, tip, short],
    track,
    (id) => id === "s",
  )
  assert.deepEqual(a, clear.pts)
  assert.deepEqual(b, bridge.pts)
  assert.deepEqual(c, crossing.pts)
  assert.deepEqual(e, path.pts)
  assert.deepEqual(f, tip.pts)
  assert.deepEqual(g, short.pts)
  // The held vertex stays where it is.
  assert.ok(d!.some((p) => p.x === 100 && p.y === 2.3))
})
