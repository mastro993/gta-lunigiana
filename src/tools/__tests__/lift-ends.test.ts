import assert from "node:assert/strict"
import { test } from "node:test"

import { segDist2 } from "../../sim/collide.ts"
import type { RoadF } from "../features.ts"
import { liftEnds } from "../lift-ends.ts"

/** A 1.5 m footbridge along y 0 from the ground's bridge at x 0 to a lift at x 13, its deck at 120 m. */
const arm = (more: Partial<RoadF> = {}): RoadF => ({
  id: 1,
  cls: "path",
  w: 1.5,
  surface: "asphalt",
  private: false,
  bridge: true,
  pts: [
    { x: 0, y: 0, id: "a" },
    { x: 13, y: 0, id: "indoor:7:1" },
  ],
  ...more,
})
const over = (road: RoadF, ground: number) =>
  liftEnds(
    [road],
    () => 120,
    () => ground,
  )

// Regression (#247): the goods lifts' bridges 838329916 and 838329918 by Pontremoli, level to their
// lifts, end 23 and 17 m over the ground, and a walker went on off their ends.
test("liftEnds: a footbridge ending at a lift in the air is closed there, across it and back along its sides, at its deck's level", () => {
  const { walls, levels } = over(arm(), 100)
  assert.ok(levels.length > 0 && levels.every((z) => z === 120))
  assert.equal(walls.length, 4 * levels.length)
  /** The least distance from the walls to (x, y), m. */
  const off = (x: number, y: number) => {
    let d2 = Infinity
    for (let k = 0; k < walls.length; k += 4)
      d2 = Math.min(d2, segDist2(x, y, walls[k]!, walls[k + 1]!, walls[k + 2]!, walls[k + 3]!).d2)
    return Math.sqrt(d2)
  }
  // Whichever way a walker presses on from the end they meet it, within the deck's reach.
  for (let a = -90; a <= 90; a += 15) {
    const c = Math.cos((a * Math.PI) / 180),
      s = Math.sin((a * Math.PI) / 180)
    const met = Array.from({ length: 30 }, (_, k) => off(13 + c * k * 0.05, s * k * 0.05))
    assert.ok(Math.min(...met) < 0.05, `out at ${a}°`)
  }
  assert.ok(off(13, 0) >= 0.3, "a walker reaches the lift's door")
  assert.ok(off(9, 0) > 1, "and walks the rest of the deck")
})

test("liftEnds: no wall where the deck's end is on the ground, goes on in the open, is a bore's or a road's", () => {
  const none = (road: RoadF, ground = 100) => assert.deepEqual(over(road, ground).walls, [])
  none(arm(), 119)
  none(
    arm({
      pts: [
        { x: 0, y: 0, id: "a" },
        { x: 13, y: 0, id: "7" },
      ],
    }),
  )
  const { bridge: _, ...bore } = arm({ tunnel: true })
  none(bore)
  none(arm({ cls: "service" }))
})

// Regression (#291): a footbridge OSM splits at a lift, or that an arm joins at one, was closed in
// the middle.
test("liftEnds: no wall across a footbridge at a lift another bridge goes on from; the last one's end is closed", () => {
  const on = arm({
      id: 2,
      pts: [
        { x: 13, y: 0, id: "indoor:7:1" },
        { x: 30, y: 0, id: "b" },
      ],
    }),
    through = arm({
      id: 3,
      pts: [
        { x: 13, y: -20, id: "c" },
        { x: 13, y: 0, id: "indoor:7:1" },
        { x: 13, y: 20, id: "d" },
      ],
    })
  const walls = (...roads: ReadonlyArray<RoadF>) =>
    liftEnds(
      roads,
      () => 120,
      () => 100,
    ).walls
  assert.deepEqual(walls(arm(), on), [])
  assert.deepEqual(walls(arm(), through), [])
  // A bore or a way at grade there is no deck to go on along.
  const { bridge: _, ...ground } = on
  assert.deepEqual(walls(arm(), ground), walls(arm()))
  assert.ok(walls(arm()).length > 0)
})
