import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { deckClimbs, deckEndsShut } from "./under-decks.ts"

// Map check (pnpm test:map) on every road bridge of Lunigiana (issue #87); under-decks-cesena.map-test.ts and
// under-decks-l.map-test.ts load the other regions.
test("under decks: on Lunigiana a walker or a car with room under a road deck never comes up onto it, and its ends still lead onto it on foot, verges included, and by car", () => {
  const map = wholeMap()
  const climbs = deckClimbs(map)
  assert.deepEqual(
    climbs,
    [],
    `${climbs.length} road decks are climbed from under:\n${climbs.join("\n")}`,
  )
  // Known limit: the path 1024278559 climbs 5.3 m in its 1.7 m onto this footbridge, and the wall at the steps round the end
  // reaches a few centimetres into its walker's way. It must still be shut, so a fix drops it from here.
  const known = "path bridge 61309500: its first end",
    shut = deckEndsShut(map),
    others = shut.filter((end) => !end.startsWith(known))
  assert.deepEqual(others, [], `${others.length} deck ends are walled off:\n${others.join("\n")}`)
  assert.equal(shut.length, 1, `${known} is open now: take it off the list`)
})
