// What `worked-out.test.ts` (round Monzone station) and `worked-out-cesena.test.ts` (round Cesena's start) share: the game works a
// walk edge's residents out where it reads them (no map file holds them): the float32 of the homes' residents within
// `EDGE_REACH` m of the edge's midpoint, and none for an edge people do not walk.
import assert from "node:assert/strict"
import { test } from "node:test"

import { midpointOf, walkIndex } from "../../edges.ts"
import { graph, MAP } from "../../map/index.ts"
import { EDGE_REACH, residentsAlong, residentsNear } from "../density.ts"

/** Registers the checks round the start of the map this process loaded: the walk edges within 150 m. */
export const checksRoundStart = (): void => {
  test("the residents of the walk edges within 150 m of the start are the float32 of the homes' residents round their midpoints, kept once asked", () => {
    const near = [...walkIndex.around(MAP.spawns.player.x, MAP.spawns.player.y, [0, 150])]
    assert.ok(near.length > 50, `${near.length} walk edges`)
    let people = 0
    for (const edge of near) {
      const m = midpointOf(edge),
        worked = residentsAlong(edge)
      assert.ok(
        Object.is(worked, Math.fround(residentsNear(m.x, m.y, EDGE_REACH))),
        `walk edge ${edge}: ${worked}`,
      )
      assert.ok(Object.is(residentsAlong(edge), worked), "the same on the second ask")
      if (worked > 0) people++
    }
    assert.ok(people > 0, "people live there")
  })

  test("an edge people do not walk has no residents", () => {
    const walk = new Set(graph.walkEdges)
    const other = Array.from({ length: graph.edgeCount }, (_, e) => e).find((e) => !walk.has(e))
    assert.ok(other !== undefined)
    assert.equal(residentsAlong(other), 0)
  })
}
