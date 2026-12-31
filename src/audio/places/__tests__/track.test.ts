import assert from "node:assert/strict"
import { test } from "node:test"

import { LINES, pointAt } from "../../../sim/rail/lines.ts"
import { bogieOffsets } from "../../synth/rail.ts"
import { curveAt, portalsOf } from "../track.ts"
import { checkSwitches } from "./track-checks.ts"

/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }
/** Within 4 km of Monzone station: the line from Equi Terme to past Gragnola's loop; track.map-test.ts checks every line end to end. */
const holds = (x: number, y: number) => Math.hypot(x - STATION.x, y - STATION.y) <= 4000

test("the rails clack along a line by Monzone station only at its switches, where a loop or siding the line does not run on meets it: the track is long welded rail", () => {
  let lines = 0
  for (const line of LINES) {
    const s = line.s.filter((_, k) => holds(line.x[k]!, line.y[k]!))
    if (s.length === 0) continue
    lines++
    checkSwitches(line.index, Math.min(...s), Math.max(...s), holds)
  }
  assert.ok(lines > 0, "the Lucca–Aulla line")
})

test("a train in a tunnel reaches the open by its two portals, each as deep as the track from it; out of a tunnel by none", () => {
  const line = LINES[0]!,
    tunnel = line.tunnels.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a))
  const s = tunnel.from + 100,
    portals = portalsOf(line.index, s)
  assert.equal(portals.length, 2)
  assert.ok(Math.abs(portals[0]!.depth - 100) < 1e-9)
  assert.ok(Math.abs(portals[0]!.depth + portals[1]!.depth - (tunnel.to - tunnel.from)) < 1e-9)
  const mouth = pointAt(line, tunnel.from)
  assert.ok(Math.hypot(portals[0]!.x - mouth.x, portals[0]!.y - mouth.y) < 1e-9)
  assert.deepEqual(portalsOf(line.index, tunnel.from - 50), [])
})

test("a line's tight curves are read whole, over points 60 m either side: by Monzone station each reads one radius all through it, between the map's 200 m and the squeal's 300, and is longer than a train's bogies stand apart", () => {
  const line = LINES[0]!,
    bogies = bogieOffsets("atr220"),
    apart = Math.max(...bogies.slice(1).map((o, i) => o - bogies[i]!)),
    curves: Array<{ from: number; to: number; radii: Set<number> }> = []
  for (let s = 0; s <= line.length; s += 2) {
    const at = pointAt(line, s),
      r = curveAt(line.index, s)
    if (!holds(at.x, at.y) || r === Infinity) continue
    const last = curves.at(-1)
    if (last?.to === s - 2) {
      last.to = s
      last.radii.add(r)
    } else curves.push({ from: s, to: s, radii: new Set([r]) })
  }
  // Gragnola's, Monzone's two and the shallower ones round them.
  assert.ok(curves.length >= 5, `${curves.length}`)
  for (const { from, to, radii } of curves) {
    const [r, ...more] = radii
    assert.ok(
      more.length === 0 && r! >= 200 && r! < 300,
      `s ${from}–${to}: ${[...radii].join(", ")}`,
    )
    // Longer, so a train passing holds it unbroken from one bogie to the next.
    assert.ok(to - from > apart, `s ${from}–${to}`)
  }
  // Regression: one under 300 m for less than 40 m, the curve between Equi Terme and Monzone that turns steadily over more than
  // 100 m, was dropped as a vertex of the drawing.
  assert.ok(
    curves.some(({ from, to }) => to - from < 40),
    curves.map(({ from, to }) => `${from}–${to}`).join(", "),
  )
  assert.equal(curveAt(LINES.length, 0), Infinity)
})
