import assert from "node:assert/strict"
import { test } from "node:test"

import type { BuildingType } from "../../sim/map/building-types.ts"
import { type Building, heightAt, MAP } from "../../sim/map/index.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { buildingPiece } from "../buildings.ts"
import { emptySink, linear } from "../geometry.ts"
import { PALETTE } from "../palette.ts"

const shutters = [linear(PALETTE.shutterGreen), linear(PALETTE.woodBrown)],
  lit = [linear(PALETTE.windowLit), linear(PALETTE.windowAmber)]
const same = (a: ArrayLike<number>, k: number, rgb: readonly [number, number, number]) =>
  a[k] === rgb[0] && a[k + 1] === rgb[1] && a[k + 2] === rgb[2]

/** The buildings whose first corner lies within `reach` m of the spawn (by Monzone station), read from the tiles there. */
const nearSpawn = (reach: number): Array<Building> => {
  const { x, y } = MAP.spawns.player,
    found: Array<Building> = []
  buildingsIn(x - reach, y - reach, x + reach, y + reach, (_i, b) => {
    if (Math.hypot(b.outer[0]! - x, b.outer[1]! - y) <= reach) found.push(b)
  })
  return found
}

/** One building drawn into a fresh sink: its windows (shutters, 1.2 m tall, two triangles each), its glass panes (two triangles each) and the sink. */
const drawn = (b: Building) => {
  const piece = buildingPiece(b)
  const sink = emptySink()
  piece.draw(() => sink, 0, 0)
  let triangles = 0
  for (let t = 0; t < sink.solid.position.length; t += 9) {
    const p = sink.solid.position,
      height = Math.max(p[t + 1]!, p[t + 4]!, p[t + 7]!) - Math.min(p[t + 1]!, p[t + 4]!, p[t + 7]!)
    if (shutters.some((rgb) => same(sink.solid.color, t, rgb)) && Math.abs(height - 1.2) < 1e-6)
      triangles++
  }
  return { windows: triangles / 2, panes: sink.glow.position.length / 18, sink }
}

/** Types nobody lives or works in. */
const OUTBUILDINGS: ReadonlySet<BuildingType> = new Set<BuildingType>([
  "shed",
  "garage",
  "barn",
  "metato",
  "construction",
])

test("about half a home's windows stand open, a lit glass pane over the shutter; the glow layer holds nothing else", () => {
  let windows = 0,
    panes = 0
  for (const b of nearSpawn(400)) {
    if (OUTBUILDINGS.has(b.type) || b.disused === true) continue
    const one = drawn(b)
    windows += one.windows
    panes += one.panes
    for (let v = 0; v < one.sink.glow.color.length; v += 3)
      assert.ok(
        lit.some((rgb) => same(one.sink.glow.color, v, rgb)),
        "lit window colours only",
      )
  }
  assert.ok(windows > 500, `${windows} windows around the station`)
  assert.ok(
    panes / windows > 0.4 && panes / windows < 0.6,
    `${panes} panes over ${windows} windows`,
  )
})

// Regression: sheds and garages standing alone in the fields lit their windows all night like houses.
test("sheds, garages, barns and buildings out of use keep their shutters and never light a window", () => {
  const seen = new Map<string, number>()
  let windows = 0
  for (const b of nearSpawn(1500)) {
    if (!OUTBUILDINGS.has(b.type) && b.disused !== true) continue
    const one = drawn(b)
    assert.equal(one.panes, 0, `${b.type} ${b.id}: ${one.panes} lit panes`)
    windows += one.windows
    seen.set(b.type, (seen.get(b.type) ?? 0) + 1)
  }
  assert.ok(
    windows > 500 &&
      (seen.get("shed") ?? 0) > 100 &&
      (seen.get("garage") ?? 0) > 100 &&
      (seen.get("barn") ?? 0) > 0,
    `${windows} shuttered windows on ${JSON.stringify([...seen])}`,
  )
})

/** A two-storey house 12 x 10 m by the spawn: edges 0 south, 1 east, 2 north, 3 west. */
const house = (over: Partial<Building> = {}): Building => {
  const { x, y } = MAP.spawns.player
  return {
    id: 1,
    type: "villetta",
    h: 6,
    z0: heightAt(x, y),
    outer: [x, y, x + 12, y, x + 12, y + 10, x, y + 10],
    ...over,
  }
}
/** The edges of `b`, a box, that carry an opening, and those that carry a door (2.1 m tall). */
const openings = (b: Building) => {
  const { sink } = drawn(b),
    p = sink.solid.position,
    [x0, y0, x1, , , y1] = b.outer as [number, number, number, number, number, number],
    walls = new Set<number>(),
    doors = new Set<number>()
  for (let t = 0; t < p.length; t += 9) {
    if (!shutters.some((rgb) => same(sink.solid.color, t, rgb))) continue
    const x = (Math.min(p[t]!, p[t + 3]!, p[t + 6]!) + Math.max(p[t]!, p[t + 3]!, p[t + 6]!)) / 2,
      y =
        -(Math.min(p[t + 2]!, p[t + 5]!, p[t + 8]!) + Math.max(p[t + 2]!, p[t + 5]!, p[t + 8]!)) /
        2,
      height = Math.max(p[t + 1]!, p[t + 4]!, p[t + 7]!) - Math.min(p[t + 1]!, p[t + 4]!, p[t + 7]!)
    const edge = [y - y0, x - x1, y - y1, x - x0].findIndex((d) => Math.abs(d) < 0.1)
    walls.add(edge)
    if (Math.abs(height - 2.1) < 1e-6) doors.add(edge)
  }
  return { walls: [...walls].sort((a, b) => a - b), doors: [...doors] }
}

test("a wall another building stands against carries no window and no door; the door is on the front, else on the longest wall of the rest", () => {
  assert.deepEqual(openings(house()), { walls: [0, 1, 2, 3], doors: [0] })
  assert.deepEqual(openings(house({ front: 3 })), { walls: [0, 1, 2, 3], doors: [3] })
  assert.deepEqual(openings(house({ shared: [0, 1] })), { walls: [2, 3], doors: [2] })
  assert.deepEqual(openings(house({ shared: [1, 2], front: 0 })), { walls: [0, 3], doors: [0] })
  assert.deepEqual(openings(house({ shared: [0, 1, 2, 3] })), { walls: [], doors: [] })
})

// Regression: a villa is of the historic family, whose homes are stone, but nearly every one is new: 1,430 plastered houses turned to rubble.
test("a villa is plastered as a villetta is, a borgo house is stone", () => {
  const colours = (type: BuildingType) => {
    const [walls] = drawn(house({ type })).sink.pieces
    return [...walls!.getAttribute("color").array]
  }
  assert.deepEqual(colours("villa"), colours("villetta"))
  assert.notDeepEqual(colours("borgo"), colours("villetta"))
})

test("a house out of use keeps its shutters closed", () => {
  assert.ok(drawn(house()).panes > 0)
  const { windows, panes } = drawn(house({ disused: true }))
  assert.ok(windows > 0)
  assert.equal(panes, 0)
})
