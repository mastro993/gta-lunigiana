// The plain's canals fall to the sea (issue #21): every water of the map on the plain, the coast's
// canals, drainage ditches and rivers, keeps a surface and a bed that never rise downstream.
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../../tools/map-file.ts"
import { PLAIN } from "../kinds.ts"
import { alongLines, plainRises } from "./canals.ts"

const WHOLE = wholeMap()

test("canals: the surface and the bed of every water on the plain never rise downstream, but where a road or the rail explains it", () => {
  const plain = WHOLE.water.filter((w) => w.z.some((z) => z < PLAIN))
  assert.ok(plain.length > 100, `${plain.length} waters on the plain`)
  const faults = plainRises(plain, alongLines([...WHOLE.roads, ...WHOLE.rail], plain))
  assert.deepEqual(faults, [])
})
