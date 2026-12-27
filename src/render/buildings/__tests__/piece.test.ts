import assert from "node:assert/strict"
import { test } from "node:test"

import type { BuildingType } from "../../../sim/map/building-types.ts"
import { type Building, MAP } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { linear } from "../../geometry.ts"
import { PALETTE } from "../../palette.ts"
import { columnsOf } from "../facades.ts"
import { lookOf, topOf } from "../recipes.ts"
import { drawn, facesOf, house } from "./shapes.ts"

/** The buildings whose first corner lies within `reach` m of the spawn (by Monzone station), read from the tiles there. */
const nearSpawn = (reach: number): Array<Building> => {
  const { x, y } = MAP.spawns.player,
    found: Array<Building> = []
  buildingsIn(x - reach, y - reach, x + reach, y + reach, (_i, b) => {
    if (Math.hypot(b.outer[0]! - x, b.outer[1]! - y) <= reach) found.push(b)
  })
  return found
}

/** Types whose windows never light up: nobody lives or works in them. */
const DARK: ReadonlySet<BuildingType> = new Set<BuildingType>([
  "shed",
  "garage",
  "barn",
  "metato",
  "ruin",
  "construction",
])

/**
 * What stands on each wall of `b`, a box, by edge: the middles and bounds of the quads held 5 to 8 cm
 * out from it, those of the glow layer apart.
 */
const onWalls = (b: Building) => {
  const sink = drawn(b),
    [x0, y0, x1, , , y1] = b.outer as [number, number, number, number, number, number]
  const quads = (tris: typeof sink.solid) =>
    facesOf(tris).flatMap(({ at, up }, t) => {
      if (t % 2 === 1 || Math.abs(up) > 1e-6) return []
      const xs = [at[0]!, at[3]!, at[6]!],
        ys = [-at[2]!, -at[5]!, -at[8]!],
        hs = [at[1]!, at[4]!, at[7]!],
        off = [
          y0 - Math.max(...ys),
          Math.min(...xs) - x1,
          Math.min(...ys) - y1,
          x0 - Math.max(...xs),
        ],
        edge = off.findIndex((d) => d > 0.04 && d < 0.09)
      return edge < 0 ? [] : [{ edge, low: Math.min(...hs), high: Math.max(...hs) }]
    })
  return { solid: quads(sink.solid), glow: quads(sink.glow) }
}
const edges = (quads: ReadonlyArray<{ readonly edge: number }>) =>
  [...new Set(quads.map((q) => q.edge))].sort((a, b) => a - b)

test("a wall another building stands against carries no window and no door; the door is on the front", () => {
  const openings = (over: Partial<Building>) => {
    const { solid } = onWalls(house(over))
    return {
      walls: edges(solid),
      doors: edges(solid.filter((q) => Math.abs(q.high - q.low - 2.2) < 1e-6)),
    }
  }
  assert.deepEqual(openings({}), { walls: [0, 1, 2, 3], doors: [0] })
  assert.deepEqual(openings({ front: 3 }), { walls: [0, 1, 2, 3], doors: [3] })
  assert.deepEqual(openings({ shared: [0, 1] }), { walls: [2, 3], doors: [2] })
  assert.deepEqual(openings({ shared: [1, 2], front: 0 }), { walls: [0, 3], doors: [0] })
  assert.deepEqual(openings({ shared: [0, 1, 2, 3] }), { walls: [], doors: [] })
})

test("about half a home's windows are lit at night, warm white or amber, and the glow layer holds nothing else", () => {
  const lit = [linear(PALETTE.windowLit), linear(PALETTE.windowAmber)]
  let windows = 0,
    panes = 0
  for (const b of nearSpawn(400)) {
    if (DARK.has(b.type) || b.disused === true) continue
    const { solid, glow } = drawn(b)
    // Shuttered homes: each window is one quad of its shutters' colour, but a door may share it.
    if (b.type === "villetta" || b.type === "row-house") {
      const { shutterHex, doorHex } = lookOf(b)
      if (shutterHex !== doorHex) {
        windows += facesOf(solid, shutterHex).length / 2
        panes += glow.position.length / 18
      }
    }
    for (let v = 0; v < glow.color.length; v += 3)
      assert.ok(
        lit.some((rgb) => rgb.every((c, k) => glow.color[v + k] === c)),
        "lit window colours only",
      )
  }
  assert.ok(windows > 100, `${windows} windows`)
  assert.ok(panes / windows > 0.4 && panes / windows < 0.6, `${panes} over ${windows}`)
})

// Regression: sheds and garages standing alone in the fields lit their windows all night like houses.
test("sheds, garages, barns, ruins and buildings out of use never light a window", () => {
  const seen = new Map<string, number>()
  for (const b of nearSpawn(1500)) {
    if (!DARK.has(b.type) && b.disused !== true) continue
    assert.equal(drawn(b).glow.position.length, 0, `${b.type} ${b.id}`)
    seen.set(b.type, (seen.get(b.type) ?? 0) + 1)
  }
  for (const type of ["shed", "garage", "barn"] as const)
    assert.ok((seen.get(type) ?? 0) > 0, `no ${type} among ${JSON.stringify([...seen])}`)
})

test("a building out of use shuts its shutters, goes dark and fades", () => {
  for (const type of ["villetta", "palazzina", "school"] as const) {
    const used = house({ type }),
      left = house({ type, disused: true })
    assert.ok(onWalls(used).glow.length > 0 && onWalls(left).glow.length === 0, type)
    assert.ok(onWalls(left).solid.length > 0)
    for (const colour of ["wallHex", "roofHex", "shutterHex"] as const)
      assert.notEqual(lookOf(used)[colour], lookOf(left)[colour], `${type}'s ${colour}`)
  }
  // Its roller shutters are down: no glass shows.
  assert.equal(
    facesOf(drawn(house({ type: "palazzina", disused: true })).solid, PALETTE.windowGlass).length,
    0,
  )
})

test("an annex takes the look of its house, whatever its own id", () => {
  const { roofHex, wallHex, shutterHex } = lookOf(house({ id: 77 }))
  for (let id = 100; id < 120; id++) {
    const annex = lookOf(house({ id, annexOf: 77 }))
    assert.deepEqual(
      [annex.roofHex, annex.wallHex, annex.shutterHex],
      [roofHex, wallHex, shutterHex],
    )
  }
})

test("near the spawn each building is drawn up to its `topOf` and no higher, with its openings on its walls", () => {
  let some = 0
  for (const b of nearSpawn(600)) {
    const { solid } = drawn(b)
    let top = -Infinity
    for (let k = 1; k < solid.position.length; k += 3) top = Math.max(top, solid.position[k]!)
    assert.ok(
      Math.abs(top - topOf(b)) < 0.05,
      `${b.type} ${b.id}: drawn to ${top}, topOf ${topOf(b)}`,
    )
    for (const k of b.shared ?? []) assert.deepEqual(columnsOf(b, k, 12), [])
    some++
  }
  assert.ok(some > 200, `${some} buildings`)
})
