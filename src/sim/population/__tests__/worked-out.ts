// What `worked-out.test.ts` (round Monzone station) and `worked-out-cesena.test.ts` (round Cesena's start) share: the game works a
// walk edge's residents out where it reads them, and they equal what the build baked into the map file. The whole map's baked
// tables are checked by `assertBakesCurrent` (src/tools/__tests__/bakes.ts), since the bake goes through the same code (`sumAround`).
// The check goes when the file drops the table (issue #188).
import assert from "node:assert/strict"
import { test } from "node:test"

import { walkIndex } from "../../edges.ts"
import { graph, MAP } from "../../map/index.ts"
import { residentsAlong } from "../density.ts"

/** Registers the checks round the start of the map this process loaded: the walk edges within 150 m. */
export const checksRoundStart = (): void => {
  test("the residents of the walk edges within 150 m of the start are what residentsAlong works out on first use", () => {
    const slot = new Map(graph.walkEdges.map((e, k) => [e, k]))
    const near = [...walkIndex.around(MAP.spawns.player.x, MAP.spawns.player.y, [0, 150])].map(
      (e) => slot.get(e)!,
    )
    assert.ok(near.length > 50, `${near.length} walk edges`)
    for (const k of near) {
      const worked = residentsAlong(graph.walkEdges[k]!),
        stored = MAP.derived.residents[k]!
      assert.ok(Object.is(worked, stored), `walk edge ${k}: ${worked}, baked ${stored}`)
    }
    assert.ok(
      near.some((k) => MAP.derived.residents[k]! > 0),
      "people live there",
    )
  })

  test("an edge people do not walk has no residents", () => {
    const walk = new Set(graph.walkEdges)
    const other = Array.from({ length: graph.edgeCount }, (_, e) => e).find((e) => !walk.has(e))
    assert.ok(other !== undefined)
    assert.equal(residentsAlong(other), 0)
  })
}
