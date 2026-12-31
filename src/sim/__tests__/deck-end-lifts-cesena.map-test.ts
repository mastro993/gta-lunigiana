import "../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { deckEndLifts } from "./under-decks.ts"

// Map check (pnpm test:map) on every road bridge's ends of Cesena (issue #300): this process picks it on its first line.
test("deck ends: on Cesena a walker under a road deck heading out past its end is never lifted a metre or more onto it, nor onto the road there", () => {
  const lifts = deckEndLifts(wholeMap("cesena"))
  assert.deepEqual(lifts, [], `${lifts.length} deck ends lift a walker:\n${lifts.join("\n")}`)
})

// 53601607 under a sidewalk OSM leaves without a `bridge` tag, 1121048854 across its verge at a slant and 69810798 along its verge
// (issue #300).
test("deck ends: on Cesena nobody is lifted on any of many more walks out from under the bridges that did", () => {
  assert.deepEqual(deckEndLifts(wholeMap("cesena"), [53601607, 1121048854, 69810798]), [])
})
