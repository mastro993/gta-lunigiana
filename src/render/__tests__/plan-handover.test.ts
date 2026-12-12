import assert from "node:assert/strict"
import { test } from "node:test"

import { chunkTiles, providePlan, takePlan } from "../chunk-tiles.ts"

test("a plan the host made is taken by the one World that asks, which plans for itself otherwise", () => {
  const plan = chunkTiles()
  providePlan(plan)
  assert.equal(takePlan(), plan)
  const own = takePlan()
  assert.notEqual(own, plan)
  assert.deepEqual(own.terrain, plan.terrain)
})
