import "../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { railDeckFalls } from "./rail-decks.ts"

/** The end a road meets on its deck's level, where the walls open for its walkers (rail-deck-ends.ts): 141777255's last end, where two tertiary roads, paths and a track meet it. */
const OPEN = ["rail bridge 141777255: its last end"]

// Map check (pnpm test:map) on every rail bridge's ends of Cesena: this process picks it on its first line.
test("rail decks: on Cesena someone walking the track onto a rail bridge, straight, at an angle or round its end, is stopped, never stepping down under its deck", () => {
  const falls = railDeckFalls(wholeMap("cesena").rail).filter(
    (line) => !OPEN.some((end) => line.startsWith(end)),
  )
  assert.deepEqual(
    falls,
    [],
    `${falls.length} rail deck ends let a walker down:\n${falls.join("\n")}`,
  )
})
