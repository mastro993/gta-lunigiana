import assert from "node:assert/strict"
import { test } from "node:test"

import { HALO } from "../kinds.ts"
import { LIFT, scene } from "./ground-scenes.ts"

// The ground on a road at grade leading off a deck's end or out of a tunnel, on hand-made scenes: whoever
// follows it stays on it, over the deck's or the floor's round end and under the hill the map's 4 m grid
// could not cut it into.

/** A road of the scenes: its points, its surface's level at each, m a.s.l., and its width. */
const way = (pts: ReadonlyArray<number>, tops: ReadonlyArray<number>, w = 3) => ({
  pts,
  z: tops.map((top) => top - LIFT),
  cls: "secondary",
  w,
})

/** The level of someone on foot walking from (x0, 0) on `from` to (x1, 0), every 0.1 m. */
const walk = ({ footZ }: ReturnType<typeof scene>, x0: number, from: number, x1: number) => {
  const steps = Math.round(Math.abs(x1 - x0) * 10)
  let level = from
  return Array.from({ length: steps + 1 }, (_, k) => {
    const x = x0 + ((x1 - x0) * k) / steps
    level = footZ(x, 0, level)
    return { x, level }
  })
}

test("a road climbing off a deck's end, or out of a tunnel it joins, holds whoever goes up it over the deck's and the floor's round end", () => {
  // The ground follows the climb, 40%, from x = 0.
  const climb = (x: number) => 100 + 0.4 * Math.max(0, x),
    steps = way([0, 0, 20, 0], [100, 108]),
    terrain = (x: number) => climb(x) - 1
  for (const [name, lifted] of [
    ["a deck ending there", { ...way([-30, 0, 0, 0], [100, 100]), bridge: true }],
    [
      "a tunnel running on through",
      { ...way([0, -30, 0, 0, 0, 30], [100, 100, 100]), tunnel: true },
    ],
  ] as const)
    for (const { x, level } of walk(scene({ terrain, roads: [lifted, steps] }), 0, 100, 18))
      assert.ok(
        Math.abs(level - climb(x)) < 0.05,
        `${name}: ${level} at ${x}, the road ${climb(x)}`,
      )
})

test("steps climbing out of a tunnel under a hill the map has not cut them into hold whoever comes up them, at their own level till they come out of it", () => {
  // The hill stands 4 m over the floor; the steps reach it 10 m on.
  const bore = { ...way([0, -30, 0, 0, 0, 30], [96, 96, 96]), tunnel: true },
    steps = way([0, 0, 15, 0], [96, 102])
  const ground = scene({ terrain: (x) => Math.max(100, 96 + 0.4 * x), roads: [bore, steps] })
  for (const { x, level } of walk(ground, 0, 96, 14))
    assert.ok(
      Math.abs(level - (96 + 0.4 * x)) < 0.55,
      `${level} at ${x}, the steps ${96 + 0.4 * x}`,
    )
  // Over the hill, they are the hill: nobody walking there falls into it.
  for (const { x, level } of walk(ground, 9, 100 + LIFT, 0.5))
    assert.ok(level > 99.9, `${level} at ${x}, on the hill`)
})

test("a road buried away from every deck and tunnel is the ground over it, whatever the level asked, as it is past HALO of one", () => {
  const road = way([0, 0, 60, 0], [96, 96])
  assert.equal(scene({ roads: [road] }).groundZ(5, 0, 96.1), 100 + LIFT)
  const ground = scene({ roads: [{ ...way([-30, 0, 0, 0], [96, 96]), tunnel: true }, road] })
  assert.equal(ground.groundZ(HALO - 1, 0, 96.1), 96 - LIFT + LIFT)
  assert.equal(ground.groundZ(HALO + 1, 0, 96.1), 100 + LIFT)
})
