import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { passageFalls } from "./passage-floors.ts"

// Map check (pnpm test:map) on every building passage of Lunigiana; passage-floors-cesena.map-test.ts and
// passage-floors-l.map-test.ts load the other regions.
test("passage floors: on Lunigiana someone walking off a building passage's floor never falls a level", () => {
  const falls = passageFalls(wholeMap().roads.map((r, index) => ({ ...r, index })))
  assert.deepEqual(falls, [], `${falls.length} passages let a walker fall:\n${falls.join("\n")}`)
})
