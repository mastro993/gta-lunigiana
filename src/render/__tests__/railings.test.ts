import assert from "node:assert/strict"
import { test } from "node:test"

import type { Road } from "../../sim/map/index.ts"
import { vectorsAround } from "../testing.ts"
import {
  crossings,
  deckDrawn,
  deckWhole,
  driveWalls,
  railedBridges,
  railingsIn,
  told,
  unrailed,
} from "./railing-checks.ts"

// The bridges at a few places; railings.map-test.ts and railings-cesena.map-test.ts read every bridge of the maps.

/** The roads round (x, y) and the bridges with a vertex within `near` m of it. */
const at = (x: number, y: number, near = 60) => {
  const { roads } = vectorsAround([{ x, y }], 200)
  return {
    roads,
    walls: driveWalls([x - 200, y - 200, x + 200, y + 200]),
    bridges: railedBridges(roads).filter((r) =>
      r.z.some((_, k) => Math.hypot(r.pts[2 * k]! - x, r.pts[2 * k + 1]! - y) < near),
    ),
  }
}

/** How much railing bridge `road` has, m, drawn and whole. */
const railed = (road: Road): readonly [number, number] => {
  const length = (deck: typeof deckDrawn) =>
    railingsIn(deck(road)).reduce((sum, r) => sum + Math.hypot(r.bx - r.ax, r.by - r.ay), 0)
  return [length(deckDrawn), length(deckWhole)]
}

// Regression (#483): the railing ran on across half of the road that joins at the bridge's end.
for (const [name, x, y] of [
  ["Via Val di Stola", -16109.1, 15542.1],
  ["the junction at a primary road's bridge", -1153.8, 7082.4],
] as const)
  test(`railings, ${name}: the one on the joining road's side opens over its carriageway, and the rest stands`, () => {
    const { roads, walls, bridges } = at(x, y)
    assert.equal(bridges.length, 1)
    const today = crossings(roads, bridges, deckWhole)
    assert.ok(Math.max(...today.map((c) => c.length)) > 2, "a whole railing stands on the road")
    assert.deepEqual(crossings(roads, bridges).map(told), [])
    assert.deepEqual(unrailed(roads, walls, bridges), [])
    const [drawn, whole] = railed(bridges[0]!)
    assert.ok(whole - drawn < 6, `${(whole - drawn).toFixed(1)} m of railing gone`)
  })

// The second: the A15's railings by Sarzana opened for 12 m over service tracks that join its decks, but pass 1.5 to 1.8 m
// under the railings.
for (const [name, x, y] of [
  ["a viaduct over roads by Monzone", -2674, 4584],
  ["the A15's decks just over two service tracks", -19515, -4982],
] as const)
  test(`railings, ${name}: closed over every road that passes under them`, () => {
    const { roads, walls, bridges } = at(x, y)
    assert.ok(bridges.length > 0)
    assert.deepEqual(unrailed(roads, walls, bridges), [])
    for (const bridge of bridges) {
      const [drawn, whole] = railed(bridge)
      assert.ok(
        whole - drawn < 1,
        `bridge ${bridge.id}: ${(whole - drawn).toFixed(1)} m of railing gone`,
      )
    }
  })

// Regression: half a metre of railing stood on the outside of a joining road's bend, which its ribbon fills.
test("railings, a road that bends as it joins the bridge at (-11975, 4785): none stands on the outside of its bend", () => {
  const { roads, bridges } = at(-11974.6, 4784.9)
  assert.ok(bridges.length > 0)
  assert.deepEqual(
    crossings(roads, bridges)
      .filter((c) => !c.alongside)
      .map(told),
    [],
  )
})

test("railings, the A15's two decks side by side: each keeps the one between them, and no other stands on a carriageway", () => {
  const { roads, bridges } = at(-14322, 7518),
    left = crossings(roads, bridges)
  assert.equal(bridges.length, 2)
  assert.deepEqual(left.filter((c) => !c.alongside).map(told), [])
  for (const bridge of bridges)
    assert.ok(
      left.some((c) => c.bridge === bridge && c.road.bridge === true && c.length > 20),
      `bridge ${bridge.id} keeps its railing beside the other's carriageway`,
    )
})

test("railings by Monzone station: a bridge whose railings reach no road's carriageway keeps them whole, each segment's in one piece", () => {
  const { roads } = vectorsAround([{ x: -493.8, y: 436.9 }], 2000),
    bridges = railedBridges(roads),
    crossed = new Set(crossings(roads, bridges, deckWhole).map((c) => c.bridge))
  let same = 0
  for (const bridge of bridges.filter((r) => !crossed.has(r))) {
    const [drawn, whole] = railed(bridge)
    // The crossings are read every 0.25 m, so a road's corner may still clip less than that.
    assert.ok(whole - drawn < 0.25, `bridge ${bridge.id}: ${(whole - drawn).toFixed(2)} m gone`)
    if (drawn < whole) continue
    assert.deepEqual(deckDrawn(bridge), deckWhole(bridge))
    same++
  }
  assert.ok(same > 10, `${same} of ${bridges.length} bridges as they were`)
})
