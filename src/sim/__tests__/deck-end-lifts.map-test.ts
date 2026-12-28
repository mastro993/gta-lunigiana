import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { deckEndLifts } from "./under-decks.ts"

// Map check (pnpm test:map) on every road bridge's ends of Lunigiana (issue #300); deck-end-lifts-cesena.map-test.ts and
// deck-end-lifts-l.map-test.ts load the other regions.
test("deck ends: on Lunigiana a walker under a road deck heading out past its end is never lifted a metre or more onto it, nor onto the road there", () => {
  const lifts = deckEndLifts(wholeMap())
  // Known limits, onto the road alone. By 100468174 the motorway's 24 m carriageway reaches 4 m in under the road's edge,
  // and no wall stands in a carriageway on its level. By 653819480 the walker crosses the road's edge where its own
  // verge's walkers do, which the build keeps open (`waysOnto` in src/tools/end-steps.ts).
  const known = [
    "service bridge 100468174: its first end",
    "service bridge 653819480: its last end",
  ]
  assert.deepEqual(
    lifts.filter((l) => !known.some((k) => l.startsWith(k))),
    [],
    `${lifts.length} deck ends lift a walker:\n${lifts.join("\n")}`,
  )
  for (const k of known)
    assert.ok(
      lifts.some((l) => l.startsWith(k) && !l.includes("onto it")),
      `${k} lifts nobody onto its road now: drop it from the known ends`,
    )
})
