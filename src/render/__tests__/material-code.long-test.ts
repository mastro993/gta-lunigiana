import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import { Worker } from "node:worker_threads"

import { CODE } from "../material-code.ts"
import type { Drawn, Scope } from "./code-scope.ts"

/** What the builders draw within 150 m of Equi Terme's square: a village of old houses, its walls, roads, railway and river. */
const draw = async (repaint: boolean): Promise<Drawn> => {
  const workerData: Scope = { spot: { x: 1804, y: 721 }, reach: 150, repaint }
  const worker = new Worker(new URL("code-scope.ts", import.meta.url), { workerData })
  const [drawn] = (await once(worker, "message")) as [Drawn]
  return drawn
}

test("every vertex drawn has a material code, and keeps it when every colour of the palette changes", async () => {
  const [is, repainted] = await Promise.all([draw(false), draw(true)])
  assert.ok(is.codes.length > 50_000, `${is.codes.length} vertices drawn`)
  assert.equal(3 * is.codes.length, is.colours.length, "a code for each vertex")
  assert.notDeepEqual(repainted.colours, is.colours)
  assert.deepEqual(repainted.codes, is.codes)
  // The spot shows most of the materials, so the check reads them.
  const seen = new Set(is.codes)
  for (const name of [
    "plain",
    "clay",
    "slab",
    "stone",
    "plaster",
    "paving",
    "grass",
    "leaves",
  ] as const)
    assert.ok(seen.has(CODE[name]), `no ${name} drawn`)
})
