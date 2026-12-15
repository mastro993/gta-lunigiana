import assert from "node:assert/strict"
import { test } from "node:test"

import { worksFarm } from "../farm-edges.ts"
import { graph, MAP } from "../map/index.ts"
import { setTileSource, tileFromDisk } from "../map/source.ts"
import { dropTile } from "../map/tiles.ts"
import { isFarmEdge, trafficIndex } from "../route.ts"
import { FIVIZZANO } from "./spots.ts"

test("farm edges: the answer is the rule's, the same on every ask; an edge that carries no traffic is none", () => {
  // a copy, since `around` reuses its array
  const near = [...trafficIndex.around(FIVIZZANO.x, FIVIZZANO.y, [0, 300])]
  assert.ok(near.length > 50, `${near.length} traffic edges`)
  let farm = 0
  for (const edge of near) {
    const worked = isFarmEdge(edge)
    assert.equal(worked, worksFarm(edge), `edge ${edge}`)
    assert.equal(isFarmEdge(edge), worked, "the same on the second ask")
    if (worked) farm++
  }
  assert.ok(farm > 0 && farm < near.length, `${farm} of ${near.length} are farm edges`)
  const traffic = new Set(graph.trafficEdges),
    other = Array.from({ length: graph.edgeCount }, (_, e) => e).find((e) => !traffic.has(e))
  assert.ok(other !== undefined)
  assert.equal(isFarmEdge(other), false)
})

test("farm edges: a read where the land cover's tiles are not in memory throws and keeps nothing", () => {
  // a farm edge no ask has answered yet in this process
  const fresh = [...trafficIndex.around(FIVIZZANO.x, FIVIZZANO.y, [1500, 2000])].find(worksFarm)
  assert.ok(fresh !== undefined, "a farm edge further out")
  setTileSource(undefined)
  for (const { i, j } of MAP.tiles) dropTile(`${i}_${j}`)
  try {
    assert.throws(() => isFarmEdge(fresh), /not loaded/)
  } finally {
    setTileSource(tileFromDisk)
  }
  assert.equal(isFarmEdge(fresh), true, "a failed read left no answer behind")
})
