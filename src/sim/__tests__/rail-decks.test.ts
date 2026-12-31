import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { MAP } from "../map/index.ts"
import { railDeckFalls } from "./rail-decks.ts"

/** How far from the player's start the rail bridges this checks lie, m: out past the Lucido's by Monzone and the underpass east of its station. */
const NEAR = 2200

// Regression: the track over a rail bridge is no ground, so someone walking it onto a bridge stepped off its end onto the ground
// under the deck: onto the Lucido's bridge by Monzone the footing fell from the rail bed's 210.4 m to 201.2 m within 7 m, and into
// the road's cut under the underpass east of the station 5.5 m. rail-decks.map-test.ts walks every rail bridge of the map.
test("rail decks: near Monzone someone walking the track onto a rail bridge, straight, at an angle or round its end, is stopped, never stepping down under its deck", () => {
  const start = MAP.spawns.player,
    falls = railDeckFalls(
      MAP.rail,
      ({ pts }) => Ops.hypot(pts[0]! - start.x, pts[1]! - start.y) < NEAR,
    )
  assert.deepEqual(
    falls,
    [],
    `${falls.length} rail deck ends let a walker down:\n${falls.join("\n")}`,
  )
})
