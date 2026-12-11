// What `worked-out.test.ts` (round Monzone station) and `worked-out.map-test.ts` (the whole map) share: the game works a parked
// car's rest and a walk edge's residents out where it reads them, and they equal what the build baked into the map file. Both
// checks go when the file drops the tables (issue #188).
import assert from "node:assert/strict"
import { test } from "node:test"

import { Vec2 } from "@typeonce/ritmo-math"

import { midpointOf, walkIndex } from "../../edges.ts"
import { graph, MAP } from "../../map/index.ts"
import { restOn } from "../../parking.ts"
import { VEHICLE_MODELS } from "../../vehicles.ts"
import { EDGE_REACH, residentsAlong, residentsNear } from "../density.ts"

/** Asserts each parked spot of `spots` (indices into `MAP.spawns.parked`) has the rests `restOn` works out for it, bit for bit; returns how many rests it compared. */
export const assertRestsWorkedOut = (spots: Iterable<number>): number => {
  let rests = 0
  for (const k of spots) {
    const spot = MAP.spawns.parked[k]!
    for (const model of VEHICLE_MODELS) {
      const worked = restOn(model, spot)
      assert.deepEqual(worked, spot.rest[model], `spot ${k}, ${model}`)
      if (worked !== undefined) rests++
    }
  }
  return rests
}

/** Asserts each walk edge of `walk` (indices into `graph.walkEdges`) has the residents `residentsAlong` works out, bit for bit; returns how many it compared. */
export const assertResidentsWorkedOut = (walk: Iterable<number>): number => {
  let compared = 0
  for (const k of walk) {
    const worked = residentsAlong(graph.walkEdges[k]!),
      stored = MAP.derived.residents[k]!
    assert.ok(Object.is(worked, stored), `walk edge ${k}: ${worked}, baked ${stored}`)
    compared++
  }
  return compared
}

/** Registers the checks round the start of the map this process loaded: the parked rests within 300 m and the walk edges within 150 m. */
export const checksRoundStart = (): void => {
  test("the parked rests within 300 m of the start are what restOn works out on their spots", () => {
    const near = MAP.spawns.parked.flatMap((s, k) =>
      Vec2.distance(s, MAP.spawns.player) <= 300 ? [k] : [],
    )
    assert.ok(near.length > 10, `${near.length} spots`)
    assert.ok(assertRestsWorkedOut(near) > near.length, "rests compared")
  })

  test("the residents of the walk edges within 150 m of the start are what residentsAlong works out on first use", () => {
    const slot = new Map(graph.walkEdges.map((e, k) => [e, k]))
    const near = [...walkIndex.around(MAP.spawns.player.x, MAP.spawns.player.y, [0, 150])].map(
      (e) => slot.get(e)!,
    )
    assert.ok(near.length > 50, `${near.length} walk edges`)
    assert.equal(assertResidentsWorkedOut(near), near.length)
    assert.ok(
      near.some((k) => MAP.derived.residents[k]! > 0),
      "people live there",
    )
  })

  test("an edge people do not walk has no residents, and a walk edge's are its midpoint's sum in float32", () => {
    const walk = new Set(graph.walkEdges)
    const other = Array.from({ length: graph.edgeCount }, (_, e) => e).find((e) => !walk.has(e))
    assert.equal(residentsAlong(other!), 0)
    const e = walkIndex.nearest(MAP.spawns.player.x, MAP.spawns.player.y),
      mid = midpointOf(e)
    assert.ok(Object.is(residentsAlong(e), Math.fround(residentsNear(mid.x, mid.y, EDGE_REACH))))
  })
}
