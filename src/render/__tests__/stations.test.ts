import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing } from "../../sim/collide.ts"
import type { Platform } from "../../sim/map/index.ts"
import { boardOf, lampsOf } from "../station-places.ts"
import {
  checkBoards,
  checkCanopies,
  checkNoStationNamed,
  checkPlatformLamps,
  checkTops,
  checkTrainsClear,
  checkYellowLines,
  namesStation,
  stationsNear,
} from "./station-checks.ts"

/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }
/** The stations within 4 km of Monzone station (Monzone's, Gragnola's and Equi Terme's); stations.map-test.ts checks the whole map's. */
const HERE = stationsNear(STATION, 4000)

test("platforms, by Monzone station: the top follows the rail profile, within 2 cm of the map's platform top (the rail head + 0.25 m) all along", () => {
  assert.ok(HERE.stations.length >= 3, `${HERE.stations.length} stations`)
  checkTops(HERE)
})

test("platforms, by Monzone station: a yellow line along the edges beside running track or a loop, on every platform people wait on, and on no walkway", () => {
  checkYellowLines(HERE)
})

test("stations, by Monzone station: nothing they draw stands in a train's way: clear of its half width by 0.15 m from 0.3 m over the rail head to over its roof", () => {
  checkTrainsClear(HERE)
})

test("name boards, by Monzone station: one RFI-blue board per platform people wait on, standing on it, its words in white", () => {
  checkBoards(HERE)
})

test("platform lamps, by Monzone station: poles on the platforms people wait on, every platform lit, Equi Terme's too (no street lamp within 60 m of it)", () => {
  checkPlatformLamps(HERE)
})

// Regression: which station had which canopy was a table of this map's station names in render code.
test("canopies, by Monzone station: one along a station building's track side wherever a platform runs along it (Gragnola's), none elsewhere", () => {
  checkCanopies(HERE)
})

// Regression: a table keyed by two of this map's station names decided which station drew which canopy.
test("no render code names the stations by Monzone station: each is drawn from the map's data alone", () => {
  checkNoStationNamed(HERE)
})

// Regression: `"Lunigiana/RenderClock` in render/clock.ts read as naming the coast part's station Luni, as the check matched
// the start of a word. It still finds each name a table of stations would key by: a string, a key, a phrase, a hyphenated name.
test("the check for render code naming a station matches whole names", () => {
  assert.equal(namesStation('Descriptor.Service<{}>()("Lunigiana/RenderClock")', "Luni"), false)
  assert.equal(namesStation('const near = "Sarzanello"', "Sarzana"), false)
  assert.equal(namesStation('const canopy = "Gragnola"', "Gragnola"), true)
  assert.equal(namesStation("const canopies = { Gragnola: 1 }", "Gragnola"), true)
  assert.equal(namesStation('const at = "Luni station"', "Luni"), true)
  assert.equal(namesStation('name === "Fivizzano-Gassano"', "Fivizzano-Gassano"), true)
  assert.equal(namesStation('const at = "Aulla Lunigiana"', "Aulla Lunigiana"), true)
})

type Placed = Platform & { readonly rings: ReadonlyArray<ReadonlyArray<number>> }

/** A platform `from`–`to` m east of an axis running north over 300 m, the axis' x given by `bulge` at y. */
const strip = (
  from: number,
  to: number,
  bulge: (y: number) => number,
): Placed & { name: string } => {
  const ys = [0, 50, 100, 150, 200, 250, 300]
  const axis = ys.flatMap((y) => [bulge(y), y])
  const ring = [
    ...ys.flatMap((y) => [bulge(y) + from, y]),
    ...ys.toReversed().flatMap((y) => [bulge(y) + to, y]),
  ]
  return {
    area: (to - from) * 300,
    name: "Pontremoli",
    axis,
    top: ys.map(() => 232.8),
    rings: [ring],
  }
}

// Regression: Pontremoli's 307 m platform, 5.9 m wide along a track that bows 20 m, got no board and no lamp: its side of the
// axis was where the middle of its rim lay, which for a long platform on the outside of a bend lies across the axis.
test("a long platform on the outside of a bend gets its board and lamps on the track side", () => {
  const p = strip(2, 7.7, (y) => 20 * (1 - ((y - 150) / 150) ** 2))
  const board = boardOf(p)
  assert.ok(board !== undefined, "a board")
  assert.ok(pointInRing(board.x, board.y, p.rings[0]!), "on the platform")
  const lamps = lampsOf(p)
  assert.ok(lamps.length >= 10, `${lamps.length} lamps`)
  for (const lamp of lamps) assert.ok(pointInRing(lamp.x, lamp.y, p.rings[0]!), "on the platform")
})

// Regression: Villafranca-Bagnone's west platform, a 329 m² strip 1.15 m wide on average beside the line (the 1.6 m clear of
// its track and the 0.5 m off the road leave what they leave), got no board: its stand-off from the edge, 1.2 m at least, put
// it off a strip under 3 m wide.
test("a platform 1.4 m wide gets a board and lamps in the middle of its width", () => {
  const p = strip(1.7, 3.1, () => 0)
  const board = boardOf(p)
  assert.ok(board !== undefined, "a board")
  assert.ok(pointInRing(board.x, board.y, p.rings[0]!), "on the platform")
  assert.ok(board.x > 1.7 && board.x < 3.1)
  const lamps = lampsOf(p)
  assert.ok(lamps.length >= 2, `${lamps.length} lamps`)
  for (const lamp of lamps) assert.ok(lamp.x > 1.7 && lamp.x < 3.1 && lamp.y > 0 && lamp.y < 300)
})
