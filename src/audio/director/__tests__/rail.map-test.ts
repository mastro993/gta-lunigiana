import assert from "node:assert/strict"
import { test } from "node:test"

import { LINES, linesNear, pointAt, speedAt } from "../../../sim/rail/lines.ts"
import { axesAt } from "../../../sim/view.ts"
import { panOf } from "../../acoustics.ts"
import { curveAt } from "../../places/track.ts"
import { heardTrain } from "../../rail.ts"
import { bogieOffsets } from "../../synth/rail.ts"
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

test("a bogie squealing in the open at a tunnel's mouth is heard where it is, though the middle of its car is still in the tunnel", () => {
  // On the Pontremolese a 269 m curve runs out of a tunnel into the open.
  const line = LINES[1]!,
    tunnel = line.tunnels.find(
      (t) => curveAt(line.index, t.to - 2) < 300 && curveAt(line.index, t.to + 10) < 300,
    )!
  // Leaving it, the second bogie 3 m out: the car behind it, its nearest, has its middle 5 m inside.
  const bogies = bogieOffsets("atr220"),
    s = tunnel.to + 3,
    t = heardTrain(
      1,
      "atr220",
      {
        line: line.index,
        s: s + bogies[1]!,
        prev: s + bogies[1]!,
        v: 15,
        facing: 1,
        power: 0,
        brake: 0,
      },
      false,
    )!,
    bogie = pointAt(line, s),
    ears = { x: bogie.x + Math.sin(bogie.angle) * 15, y: bogie.y - Math.cos(bogie.angle) * 15 }
  assert.ok(
    t.cars[1]!.tunnel && !bogie.tunnel,
    "the car's middle in the tunnel, the bogie out of it",
  )
  residentAround([ears], 300)
  const director = rig()
  director.hear(world(ears, { trains: [t] }))
  const squeal = director.held().get("curveSqueal:1")
  // Regression: it went by the car's middle, sought a portal the bogie had not reached, and dropped out.
  assert.ok(squeal !== undefined, "squealing")
  assert.ok(
    Math.abs(squeal.at.pan - panOf(bogie.x - ears.x, bogie.y - ears.y, axesAt(0).right)) < 1e-9,
    `${squeal.at.pan}`,
  )
})
