import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { railDeckFalls } from "./rail-decks.ts"

/**
 * The ends a road or a platform meets on their deck's level, where the walls open for its walkers (rail-deck-ends.ts) and someone
 * walking the track goes on through with them, or comes in from the road or the platform beside it. Roads: the siding 417609659's
 * last end and 1442181055's first, beside it, among service and residential roads and a track on their level; the siding
 * 849844685's ends, where farm tracks meet it; and 417610240's first end, a service road beside it. Platforms, at stations whose
 * platforms run on beside a deck: 280926461 and 237354303, 1573964706, 90737561, 617423373 and 621942962.
 */
const OPEN = [
  "rail bridge 417609659: its last end",
  "rail bridge 1442181055: its first end",
  "rail bridge 849844685: its first end",
  "rail bridge 849844685: its last end",
  "rail bridge 417610240: its first end",
  "rail bridge 280926461: its first end",
  "rail bridge 280926461: its last end",
  "rail bridge 237354303: its last end",
  "rail bridge 1573964706: its last end",
  "rail bridge 90737561: its first end",
  "rail bridge 617423373: its last end",
  "rail bridge 621942962: its first end",
  "rail bridge 621942962: its last end",
]

// Map check (pnpm test:map) on every rail bridge's ends of Lunigiana; rail-decks-cesena.map-test.ts and rail-decks-l.map-test.ts
// load the other regions.
test("rail decks: on Lunigiana someone walking the track onto a rail bridge, straight, at an angle or round its end, is stopped, never stepping down under its deck", () => {
  const falls = railDeckFalls(wholeMap().rail).filter(
    (line) => !OPEN.some((end) => line.startsWith(end)),
  )
  assert.deepEqual(
    falls,
    [],
    `${falls.length} rail deck ends let a walker down:\n${falls.join("\n")}`,
  )
})
