import "../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { passageFalls } from "./passage-floors.ts"

// Map check (pnpm test:map) on every building passage of Cesena: this process picks it on its first line.
test("passage floors: on Cesena someone walking off a building passage's floor never falls a level", () => {
  const falls = passageFalls(wholeMap("cesena").roads.map((r, index) => ({ ...r, index })))
  assert.deepEqual(falls, [], `${falls.length} passages let a walker fall:\n${falls.join("\n")}`)
})
