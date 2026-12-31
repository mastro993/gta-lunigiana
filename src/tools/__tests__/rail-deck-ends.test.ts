import assert from "node:assert/strict"
import { test } from "node:test"

import { DECK_BALLAST, DECK_SLAB } from "../../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../../sim/tuning.ts"
import { railSlab } from "../deck-ground.ts"
import type { RoadF } from "../features.ts"
import { r1 } from "../geometry.ts"
import { type EndGround, railDeckEnds } from "../rail-deck-ends.ts"

/** A rail deck along y 0 from x `from` to x `to`, its track at 100 m. */
const deck = (from: number, to: number) => railSlab({ pts: [from, 0, to, 0], z: [100, 100] })
/** The ground: the track's bed at 100 m but between x 2 and 18, where a gully falls to `floor`; a platform's top where `platform` says. */
const ground = (
  floor: number,
  levels: ReadonlyArray<number> = [],
  platform: EndGround["platformTop"] = () => undefined,
): EndGround => ({
  terrainZ: (x) => (x > 2 && x < 18 ? floor : 100),
  platformTop: platform,
  roadLevel: (road) => levels[road],
})
/** A path across the track along x `x`, from y −10 to 10. */
const across = (x: number): RoadF => ({
  id: 1,
  cls: "path",
  w: 2,
  surface: "asphalt",
  private: false,
  pts: [
    { x, y: -10 },
    { x, y: 10 },
  ],
})
/** The walls' pieces as [ax, ay, bx, by], with their levels. */
const pieces = ({ walls, levels }: ReturnType<typeof railDeckEnds>) =>
  levels.map((level, k) => ({ level, line: walls.slice(4 * k, 4 * k + 4) }))
/** How wide the walls are either side of the deck's line: its slab and a body's radius. */
const SIDE = DECK_BALLAST.width / 2 + DECK_SLAB.margin + PERSON_RADIUS

// Regression: the track over a rail bridge is no ground, and a walker on it stepped off the end onto the ground under the deck.
test("railDeckEnds: a rail deck over a gully is walled across both its ends at its top's level, as wide as its slab and a body's radius", () => {
  const walls = pieces(railDeckEnds([deck(0, 20)], [], ground(95)))
  assert.deepEqual(
    walls.map(({ line }) => line),
    [
      [0, r1(SIDE), 0, r1(-SIDE)],
      [20, r1(-SIDE), 20, r1(SIDE)],
    ],
  )
  assert.ok(walls.every(({ level }) => level === 100))
})

test("railDeckEnds: no wall on a rail deck lying on the ground all along, and none between the pieces of one deck", () => {
  assert.deepEqual(railDeckEnds([deck(0, 20)], [], ground(99.8)).walls, [])
  const two = pieces(railDeckEnds([deck(0, 10), deck(10, 20)], [], ground(95)))
  assert.deepEqual(
    two.map(({ line }) => line[0]),
    [0, 20],
    "its outer ends alone, the gully under both pieces",
  )
  // The ground under the first piece holds, but the deck goes on over the gully.
  const gully = (x: number) => (x > 12 && x < 18 ? 95 : 100)
  assert.deepEqual(
    pieces(railDeckEnds([deck(0, 10), deck(10, 20)], [], { ...ground(95), terrainZ: gully })).map(
      ({ line }) => line[0],
    ),
    [0, 20],
  )
})

// Regression: a culvert's short deck lay on the ground along its line, but over a ditch 1.2 m off it, where a walker on the rail bed
// sank 0.65 m through the slab.
test("railDeckEnds: a rail deck lying on the ground along its line is walled where the ground under its slab beside the line falls", () => {
  const ditch = (x: number, y: number) => (x > 1 && x < 3 && y > 1 ? 99.3 : 100)
  assert.deepEqual(
    pieces(railDeckEnds([deck(0, 4)], [], { ...ground(100), terrainZ: ditch })).map(
      ({ line }) => line[0],
    ),
    [0, 4],
  )
})

test("railDeckEnds: a path crossing at the deck's end on its level opens the wall; one passing 3 m under it, or a platform off its level, does not", () => {
  const walled = (level: number) =>
    pieces(railDeckEnds([deck(0, 20)], [across(0)], ground(95, [level]))).map(({ line }) => line)
  assert.deepEqual(
    walled(99.6),
    [[20, r1(-SIDE), 20, r1(SIDE)]],
    "the end the path crosses is open",
  )
  assert.deepEqual(walled(97)[0], [0, r1(SIDE), 0, r1(-SIDE)])
  // A platform's top beside the track at the end, from 1.7 m off its line, takes its side's part of the wall.
  const platform = (top: number) => (x: number, y: number) =>
    Math.abs(x) < 3 && y > 1.7 ? top : undefined
  const [beside] = pieces(railDeckEnds([deck(0, 20)], [], ground(95, [], platform(100.5))))
  assert.ok(Math.max(beside!.line[1]!, beside!.line[3]!) <= 1.7, "open on the platform")
  assert.equal(
    Math.min(beside!.line[1]!, beside!.line[3]!),
    r1(-SIDE),
    "and closed across the rest",
  )
  const [low] = pieces(railDeckEnds([deck(0, 20)], [], ground(95, [], platform(97))))
  assert.deepEqual(low!.line, [0, r1(SIDE), 0, r1(-SIDE)])
})
