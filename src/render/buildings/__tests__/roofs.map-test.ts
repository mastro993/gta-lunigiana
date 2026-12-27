// The roofs over every building of the map (issue #160, docs/architecture.md "Buildings"): each covers
// its footprint and meets its walls all along them, which the hand-made shapes of roofs.test.ts do
// not show for the surveys' skewed outlines.
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../../tools/map-file.ts"
import { lookOf } from "../recipes.ts"
import { faultsOf } from "./roof-checks.ts"

// Regression: walls cut up through the front slopes of 4,653 houses of several wings, and 609 roofs had a hole.
test("no roof of the map has a hole over its footprint, and no wall stands over its roof", (t) => {
  const wrong: Array<string> = []
  let buildings = 0
  for (const b of wholeMap().buildings) {
    const { roof, eave } = lookOf(b),
      faults = faultsOf(b, roof, eave)
    buildings++
    if (faults.length > 0) wrong.push(`${b.type} ${b.id}, ${roof.form}: ${faults[0]!}`)
  }
  t.diagnostic(`${wrong.length} of ${buildings} buildings`)
  assert.deepEqual(wrong.slice(0, 20), [])
})
