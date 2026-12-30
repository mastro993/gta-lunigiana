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
