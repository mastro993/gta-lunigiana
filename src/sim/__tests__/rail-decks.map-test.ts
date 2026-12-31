import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { railDeckFalls } from "./rail-decks.ts"

/**
 * The ends a road meets on their deck's level, where the wall opens for its walkers (rail-deck-ends.ts) and someone walking the
 * track goes on through with them: the siding 417609659's last end, among service and residential roads and a track on its level,
 * and the siding 849844685's first end, where three farm tracks meet it.
 */
const OPEN = ["rail bridge 417609659: its last end", "rail bridge 849844685: its first end"]

// Map check (pnpm test:map) on every rail bridge's ends of Lunigiana; rail-decks-cesena.map-test.ts and rail-decks-l.map-test.ts
// load the other regions.
test("rail decks: on Lunigiana someone walking the track onto a rail bridge is stopped at its end, never stepping down under its deck", () => {
  const falls = railDeckFalls(wholeMap().rail).filter(
    (line) => !OPEN.some((end) => line.startsWith(end)),
  )
  assert.deepEqual(
    falls,
    [],
    `${falls.length} rail deck ends let a walker down:\n${falls.join("\n")}`,
  )
})
