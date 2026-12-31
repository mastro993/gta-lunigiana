import assert from "node:assert/strict"
import { test } from "node:test"

import { LINES, linesNear, pointAt, speedAt } from "../../../sim/rail/lines.ts"
import { heardTrain } from "../../rail.ts"
import { residentAround } from "../../testing.ts"
import { rig, world } from "../testing.ts"

// Map check (pnpm test:map): a site off the unit tests' stretch by Monzone (rail.test.ts).
/** A single vertex of the CTR's drawing of the Pontremolese between Pontremoli and Filattiera, turning 6.3°: no curve. */
const VERTEX = { x: -18231, y: 22219 }

test("a train passing a single vertex of the drawing between Pontremoli and Filattiera at line speed does not squeal", () => {
  const line = LINES[1]!,
    at = linesNear(VERTEX.x, VERTEX.y, 10).find((p) => p.line === line.index)!
  const p = pointAt(line, at.s),
    ears = { x: p.x + Math.sin(p.angle) * 15, y: p.y - Math.cos(p.angle) * 15 }
  residentAround([ears], 300)
  const director = rig()
  let bursts = 0,
    was = false
  // The nose from 100 m short of it until the rear bogie is 100 m past.
  for (let s = at.s - 100; s <= at.s + 150;) {
    const v = speedAt(line, s),
      motion = { line: line.index, s, prev: s, v, facing: 1, power: 0, brake: 0 } as const
    director.hear(world(ears, { trains: [heardTrain(1, "atr220", motion, false)!] }))
    const on = director.held().has("curveSqueal:1")
    if (on && !was) bursts++
    was = on
    s += v / 60
  }
  // Regression: over points 40 m either side the vertex read 272 m, and each of the four bogies squealed past it in a burst of
  // its own.
  assert.equal(bursts, 0)
})
