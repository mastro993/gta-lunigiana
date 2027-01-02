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

/** The level of someone on foot walking from (x0, y) on `from` to (x1, y), every 0.1 m. */
const walk = ({ footZ }: ReturnType<typeof scene>, x0: number, from: number, x1: number, y = 0) => {
  const steps = Math.round(Math.abs(x1 - x0) * 10)
  let level = from
  return Array.from({ length: steps + 1 }, (_, k) => {
    const x = x0 + ((x1 - x0) * k) / steps
    level = footZ(x, y, level)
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

test("whoever goes into a tunnel under a climbing hill stays on its floor, not on the round end of the road that led there", () => {
  const road = way([-20, 0, 0, 0], [100, 100], 6),
    passage = { ...way([0, 0, 20, 0], [100, 100], 6), tunnel: true, passage: true }
  const ground = scene({ terrain: (x) => 99.8 + 0.4 * Math.max(0, x), roads: [road, passage] })
  for (const { x, level } of walk(ground, -5, 100, 18))
    assert.ok(Math.abs(level - 100) < 0.05, `${level} at ${x}`)
})

test("whoever goes along a tunnel past the steps climbing off its side stays on its floor", () => {
  const bore = { ...way([-30, 0, 0, 0, 30, 0], [96, 96, 96], 4), tunnel: true },
    steps = way([0, 0, 0, 15], [96, 102.75])
  const ground = scene({ roads: [bore, steps] })
  // Across the steps' foot, nearer their middle than the tunnel's, they stand on the steps.
  for (const { x, level } of walk(ground, -20, 96, 20, 1))
    if (Math.abs(x) > 1) assert.ok(Math.abs(level - 96) < 0.05, `${level} at ${x}`)
})

test("a road crossing a tunnel at a vertex both run on through holds whoever climbs off it, either way", () => {
  const climb = (x: number) => 100 + 0.25 * Math.abs(x),
    bore = { ...way([0, -30, 0, 0, 0, 30], [100, 100, 100]), tunnel: true },
    road = way([-15, 0, 0, 0, 15, 0], [climb(15), 100, climb(15)])
  const ground = scene({ terrain: (x) => climb(x) - 1, roads: [bore, road] })
  for (const to of [14, -14])
    for (const { x, level } of walk(ground, 0, 100, to))
      assert.ok(Math.abs(level - climb(x)) < 0.05, `${level} at ${x}, the road ${climb(x)}`)
})

// Regression: Via del Pioppo's underpass (871705173) under the A15.
test("at the corner of a tunnel's mouth, where the road to it turns, nobody is on the road over them", () => {
  const ground = scene({
    terrain: () => 96 - LIFT,
    roads: [
      way([0, 0, -1, -1, -12, -6], [96, 96, 96], 6),
      { ...way([0, 0, 20, 0], [96, 96], 6), tunnel: true },
      way([-20, 4, 20, 4], [101, 101], 10),
    ],
  })
  assert.ok(Math.abs(ground.groundZ(-1, 1.3, 96) - 96) < 0.05)
})

test("a road buried away from every deck and tunnel is the ground over it, whatever the level asked, as it is past HALO of one", () => {
  const road = way([0, 0, 60, 0], [96, 96])
  assert.equal(scene({ roads: [road] }).groundZ(5, 0, 96.1), 100 + LIFT)
  const ground = scene({ roads: [{ ...way([-30, 0, 0, 0], [96, 96]), tunnel: true }, road] })
  assert.equal(ground.groundZ(HALO - 1, 0, 96.1), 96 - LIFT + LIFT)
  assert.equal(ground.groundZ(HALO + 1, 0, 96.1), 100 + LIFT)
})
