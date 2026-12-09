// The plain's canals fall to the sea (issue #21): every water of the map on the plain, the coast's
// canals, drainage ditches and rivers, keeps a surface and a bed that never rise downstream.
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../../tools/map-file.ts"
import { PLAIN } from "../kinds.ts"
import { alongLines, plainRises } from "./canals.ts"

const WHOLE = wholeMap()

// The surfaces are the build's (`settle` in src/tools/water.ts: monotone downstream, but for the dip
// under a road or a bridge and the way back up), the beds the terrain's under the centreline, which
// the 4 m grid holds up to 0.8 m off under a narrow channel: `bedOf` lets none stand over the one
// upstream of it, but at the culverts' and the bridges' dips.
test("canals: the surface and the bed of every water on the plain never rise downstream, but where a road or the rail explains it", () => {
  const plain = WHOLE.water.filter((w) => w.z.some((z) => z < PLAIN))
  assert.ok(plain.length > 100, `${plain.length} waters on the plain`)
  const faults = plainRises(plain, alongLines([...WHOLE.roads, ...WHOLE.rail], plain))
  assert.deepEqual(faults, [])
})
