import assert from "node:assert/strict"
import { test } from "node:test"

import { LINES } from "../../../sim/rail/lines.ts"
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
