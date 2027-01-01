import assert from "node:assert/strict"
import { test } from "node:test"

import { DECK_BALLAST, DECK_SLAB } from "../../sim/map/kinds.ts"
import { railSlab } from "../deck-ground.ts"
import type { RoadF } from "../features.ts"
import { r1 } from "../geometry.ts"
import { type EndGround, railDeckEnds } from "../rail-deck-ends.ts"

/** A rail deck along y 0 from x `from` to x `to`, its track at 100 m, or climbing from `z[0]` to `z[1]`. */
const deck = (from: number, to: number, z: readonly [number, number] = [100, 100]) =>
  railSlab({ pts: [from, 0, to, 0], z })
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
/** A path from (ax, ay) to (bx, by). */
const path = (ax: number, ay: number, bx: number, by: number): RoadF => ({
  id: 1,
  cls: "path",
  w: 2,
  surface: "asphalt",
  private: false,
  pts: [
    { x: ax, y: ay },
    { x: bx, y: by },
  ],
})
/** The walls' pieces as [ax, ay, bx, by], with their levels. */
const pieces = ({ walls, levels }: ReturnType<typeof railDeckEnds>) =>
  levels.map((level, k) => ({ level, line: walls.slice(4 * k, 4 * k + 4) }))
/** How far the walls stand either side of the deck's line: its slab's edge. */
const SIDE = DECK_BALLAST.width / 2 + DECK_SLAB.margin
/** The walls across the deck (along x `line[0]`), and those along its left and right sides as [from x, to x] each, joined where they meet. */
const split = (walls: ReturnType<typeof railDeckEnds>) => {
  const all = pieces(walls)
  const along = (y: number) =>
    all
      .filter(({ line }) => line[1] === y && line[3] === y)
      .map(({ line }) => [Math.min(line[0]!, line[2]!), Math.max(line[0]!, line[2]!)] as const)
      .sort((a, b) => a[0] - b[0])
      .reduce<Array<[number, number]>>((out, [a, b]) => {
        const last = out.at(-1)
        if (last?.[1] === a) last[1] = b
        else out.push([a, b])
        return out
      }, [])
  return {
    across: all.filter(({ line }) => line[0] === line[2]).map(({ line }) => line),
    left: along(r1(SIDE)),
    right: along(r1(-SIDE)),
  }
}

// Regression: the track over a rail bridge is no ground, and a walker on it stepped off the end onto the ground under the deck; one
// who came in at an angle, or round the end's tip, stepped onto it from beside it.
test("railDeckEnds: a rail deck over a gully is walled across both its ends and along both its sides, at its top's level, until the ground beside it falls a level under that", () => {
  const walls = railDeckEnds([deck(0, 20)], [], ground(95))
  const { across, left, right } = split(walls)
  assert.deepEqual(across, [
    [0, r1(SIDE), 0, r1(-SIDE)],
    [20, r1(-SIDE), 20, r1(SIDE)],
  ])
  const besides = [
    [0, 2],
    [18, 20],
  ]
  assert.deepEqual(left, besides, "along its left side where the gully's banks stand on its level")
  assert.deepEqual(right, besides, "and along its right")
  assert.ok(pieces(walls).every(({ level }) => level === 100))
  // On a gully 1.5 m deep, whoever stands in it beside the deck is on its level: it is walled all along.
  const shallow = split(railDeckEnds([deck(0, 20)], [], ground(98.5)))
  assert.deepEqual(shallow.left, [[0, 20]])
  assert.deepEqual(shallow.right, [[0, 20]])
  // A cut no wider than the slab and 0.2 m: whoever stands beside the deck, a body's radius off its edge, is on the bank, on its level.
  const cut = split(
    railDeckEnds([deck(0, 20)], [], {
      ...ground(95),
      terrainZ: (x, y) => (x > 2 && x < 18 && Math.abs(y) < SIDE + 0.2 ? 95 : 100),
    }),
  )
  assert.deepEqual(cut.left, [[0, 20]])
  assert.deepEqual(cut.right, [[0, 20]])
})

test("railDeckEnds: a deck's side walls stand at its top where it climbs", () => {
  const climbing = pieces(
    railDeckEnds([deck(0, 20, [100, 102])], [], {
      ...ground(95),
      terrainZ: (x) => 99 + x / 10,
    }),
  ).filter(({ line }) => line[1] === r1(SIDE))
  assert.ok(climbing.length > 1)
  for (const { level, line } of climbing) {
    const middle = (line[0]! + line[2]!) / 2
    assert.ok(Math.abs(level - (100 + middle / 10)) <= 0.11, `${level} at x ${middle}`)
  }
})

test("railDeckEnds: no wall on a rail deck lying on the ground all along, and none between the pieces of one deck", () => {
  assert.deepEqual(railDeckEnds([deck(0, 20)], [], ground(99.8)).walls, [])
  const two = split(railDeckEnds([deck(0, 10), deck(10, 20)], [], ground(95)))
  assert.deepEqual(
    two.across.map((line) => line[0]),
    [0, 20],
    "its outer ends alone, the gully under both pieces",
  )
  // The ground under the first piece holds, but the deck goes on over the gully: walled along both pieces but over it.
  const gully = (x: number) => (x > 12 && x < 18 ? 95 : 100)
  const held = split(
    railDeckEnds([deck(0, 10), deck(10, 20)], [], { ...ground(95), terrainZ: gully }),
  )
  assert.deepEqual(
    held.across.map((line) => line[0]),
    [0, 20],
  )
  assert.deepEqual(held.left, [
    [0, 12],
    [18, 20],
  ])
})

// Regression: a culvert's short deck lay on the ground along its line, but over a ditch 1.2 m off it, where a walker on the rail bed
// sank 0.65 m through the slab.
test("railDeckEnds: a rail deck lying on the ground along its line is walled where the ground under its slab beside the line falls", () => {
  const ditch = (x: number, y: number) => (x > 1 && x < 3 && y > 1 ? 99.3 : 100)
  const culvert = split(railDeckEnds([deck(0, 4)], [], { ...ground(100), terrainZ: ditch }))
  assert.deepEqual(
    culvert.across.map((line) => line[0]),
    [0, 4],
  )
  assert.deepEqual([culvert.left, culvert.right], [[[0, 4]], [[0, 4]]])
})

test("railDeckEnds: a path crossing at the deck's end on its level opens the wall; one passing 3 m under it, or a platform off its level, does not", () => {
  const walled = (level: number) =>
    split(railDeckEnds([deck(0, 20)], [path(0, -10, 0, 10)], ground(95, [level])))
  const crossed = walled(99.6)
  assert.deepEqual(
    crossed.across,
    [[20, r1(-SIDE), 20, r1(SIDE)]],
    "the end the path crosses is open",
  )
  assert.ok(
    crossed.left[0]![0] > 1 && crossed.left[0]![1] === 2,
    "and the sides as far as its walkers reach",
  )
  assert.deepEqual(walled(97).across[0], [0, r1(SIDE), 0, r1(-SIDE)])
  assert.deepEqual(walled(97).left[0], [0, 2])
  // A platform's top beside the track at the end, from 1.7 m off its line, takes its side's part of the wall.
  const platform = (top: number) => (x: number, y: number) =>
    Math.abs(x) < 3 && y > 1.7 ? top : undefined
  const beside = split(railDeckEnds([deck(0, 20)], [], ground(95, [], platform(100.5))))
  const [end] = beside.across
  assert.ok(Math.max(end![1]!, end![3]!) <= 1.7, "open on the platform")
  assert.equal(Math.min(end![1]!, end![3]!), r1(-SIDE), "and closed across the rest")
  assert.deepEqual(beside.left, [[18, 20]], "and along it, the far end's side standing")
  assert.deepEqual(beside.right[0], [0, 2])
  const low = split(railDeckEnds([deck(0, 20)], [], ground(95, [], platform(97))))
  assert.deepEqual(low.across[0], [0, r1(SIDE), 0, r1(-SIDE)])
  assert.deepEqual(low.left[0], [0, 2])
})

test("railDeckEnds: a path along the deck beside it on its level opens the side it passes; one under it does not", () => {
  const along = (level: number) =>
    split(railDeckEnds([deck(0, 20)], [path(-5, 3.5, 25, 3.5)], ground(98.5, [level])))
  assert.deepEqual(along(100).left, [], "its walkers reach the left side all along")
  assert.deepEqual(along(100).right, [[0, 20]])
  assert.deepEqual(along(97.5).left, [[0, 20]])
})
