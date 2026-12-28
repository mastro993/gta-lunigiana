import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { deckEndLifts } from "./under-decks.ts"

// Map check (pnpm test:map) on every road bridge's ends of Lunigiana (issue #300); deck-end-lifts-cesena.map-test.ts and
// deck-end-lifts-l.map-test.ts load the other regions.
test("deck ends: on Lunigiana a walker under a road deck heading out past its end is never lifted a metre or more onto it, nor onto the road there", () => {
  const lifts = deckEndLifts(wholeMap())
  // Known limits. At the SS1's fork by Sarzana (86257908) the surfaces of two roads at grade blend into a ramp 5 m high over
  // less than a metre. By 100468174 the motorway's carriageway reaches 4 m in under the road's edge, too far in for a wall on
  // it. By 653819480 the walker crosses the road's edge where its own verge's walkers do, which the build keeps open
  // (`waysOnto` in src/tools/end-steps.ts). 717897184 and 717897185 lie in the micro-mapped knot by Aulla
  // under-decks.map-test.ts lists.
  const known = [
    "primary bridge 86257908: its last end",
    "service bridge 100468174: its first end",
    "service bridge 653819480: its last end",
    "steps bridge 717897184: its last end",
    "path bridge 717897185: its last end",
  ]
  assert.deepEqual(
    lifts.filter((l) => !known.some((k) => l.startsWith(k))),
    [],
    `${lifts.length} deck ends lift a walker:\n${lifts.join("\n")}`,
  )
  for (const k of known)
    assert.ok(
      lifts.some((l) => l.startsWith(k)),
      `${k} lifts nobody now: drop it from the known ends`,
    )
})
