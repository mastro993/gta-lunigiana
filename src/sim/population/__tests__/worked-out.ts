// What `worked-out.test.ts` (round Monzone station) and `worked-out.map-test.ts` (the whole map) share: the game works a parked
// car's rest and a walk edge's residents out where it reads them, and they equal what the build baked into the map file. Both
// checks go when the file drops the tables (issue #188).
import assert from "node:assert/strict"

import { graph, MAP } from "../../map/index.ts"
import { restOn } from "../../parking.ts"
import { VEHICLE_MODELS } from "../../vehicles.ts"
import { residentsAlong } from "../density.ts"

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
