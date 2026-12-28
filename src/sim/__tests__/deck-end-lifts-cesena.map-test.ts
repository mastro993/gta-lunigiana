import "../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { deckEndLifts } from "./under-decks.ts"

// Map check (pnpm test:map) on every road bridge's ends of Cesena (issue #300): this process picks it on its first line.
test("deck ends: on Cesena a walker under a road deck heading out past its end is never lifted a metre or more onto it, nor onto the road there", () => {
  const lifts = deckEndLifts(wholeMap("cesena"))
  // Known limit, onto the road alone: the walker crosses its edge where its own verge's walkers do, which the build keeps
  // open (`waysOnto` in src/tools/end-steps.ts).
  const known = "residential bridge 69810798: its last end"
  assert.deepEqual(
    lifts.filter((l) => !l.startsWith(known)),
    [],
    `${lifts.length} deck ends lift a walker:\n${lifts.join("\n")}`,
  )
  assert.ok(
    lifts.some((l) => l.startsWith(known) && !l.includes("onto it")),
    `${known} lifts nobody onto its road now: drop it from the known ends`,
  )
})
