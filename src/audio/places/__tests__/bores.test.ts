import assert from "node:assert/strict"
import { test } from "node:test"

import { SR445, tunnelAt } from "../../../render/mouths/__tests__/tunnels.ts"
import { groundZ, terrainZ } from "../../../sim/map/ground.ts"
import { LINES, pointAt } from "../../../sim/rail/lines.ts"
import { TRAINS } from "../../../sim/rail/models.ts"
import { HELD, residentAround } from "../../testing.ts"
import { buriedAt, buriedOnLine, cutAtMouths, type Exit, mouthsNear } from "../bores.ts"

residentAround([SR445], HELD)
const [road, id] = tunnelAt(SR445)
const last = road.pts.length - 2,
  ends = [0, last].map((k) => ({ x: road.pts[k]!, y: road.pts[k + 1]! }))
const LONG = Math.hypot(ends[1]!.x - ends[0]!.x, ends[1]!.y - ends[0]!.y)

test("a point in a road tunnel reaches the open by its two mouths, each as far as the bore runs to it; over it on the hill, by none", () => {
  // A quarter along the SR445's straight tunnel.
  const x = ends[0]!.x + (ends[1]!.x - ends[0]!.x) / 4,
    y = ends[0]!.y + (ends[1]!.y - ends[0]!.y) / 4
  const buried = buriedAt({ x, y, z: groundZ(x, y, road.z[0]) + 1.6 })
  assert.ok(buried?.exits.length === 2, `road ${id}`)
  for (const [k, share] of [
    [0, 1 / 4],
    [1, 3 / 4],
  ] as const) {
    const exit: Exit | undefined = buried.exits.find(
      ({ mouth }) => Math.hypot(mouth.x - ends[k]!.x, mouth.y - ends[k]!.y) < 1,
    )
    assert.ok(exit !== undefined && Math.abs(exit.depth - share * LONG) < 0.1, `mouth ${k}`)
    // Its way out points away from the bore.
    assert.ok((x - exit.mouth.x) * exit.mouth.ux + (y - exit.mouth.y) * exit.mouth.uy < 0)
  }
  assert.equal(buriedAt({ x, y, z: terrainZ(x, y) + 1.6 }), undefined)
  // From a mouth, the same bore: that mouth where it starts, the other its whole length on.
  const near = mouthsNear(ends[0]!.x, ends[0]!.y, 50)
  assert.deepEqual(
    near.map(({ exits }) => exits.map(({ depth }) => Math.round(depth)).sort((a, b) => a - b)),
    [[0, Math.round(LONG)]],
  )
})

test("a train in a tunnel reaches the open by its two portals, each as deep as the track from it; out of a tunnel by none", () => {
  const line = LINES[0]!,
    tunnel = line.tunnels.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a))
  const buried = buriedOnLine(line.index, tunnel.from + 100)
  assert.ok(buried?.exits.length === 2)
  const [from, to] = [buried.exits[0]!, buried.exits[1]!]
  assert.ok(Math.abs(from.depth - 100) < 1e-9)
  assert.ok(Math.abs(from.depth + to.depth - (tunnel.to - tunnel.from)) < 1e-9)
  const mouth = pointAt(line, tunnel.from)
  assert.ok(Math.hypot(from.mouth.x - mouth.x, from.mouth.y - mouth.y) < 1e-9)
  assert.equal(buriedOnLine(line.index, tunnel.from - 50), undefined)
})

test("a car across a portal is cut there, its front toward the train's; one clear of it is whole", () => {
  const line = LINES[0]!,
    tunnel = line.tunnels.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a)),
    [length] = TRAINS.atr220.cars
  // Its middle 3 m short of the tunnel, coming in; and backing in from there.
  assert.deepEqual(cutAtMouths(line.index, tunnel.from - 3, length, 1), [
    { from: -length / 2, to: 3, tunnel: false },
    { from: 3, to: length / 2, tunnel: true },
  ])
  assert.deepEqual(
    cutAtMouths(line.index, tunnel.from - 3, length, -1).map(({ tunnel }) => tunnel),
    [true, false],
  )
  assert.deepEqual(cutAtMouths(line.index, tunnel.from + 100, length, 1), [
    { from: -length / 2, to: length / 2, tunnel: true },
  ])
})
