import assert from "node:assert/strict"
import { test } from "node:test"

import { CESENA_MIXES, cesenaBankKind, cesenaKind } from "../cesena-kinds.ts"
import type { Mix } from "../forest-kinds.ts"
import type { TreeKind } from "../tree-species.ts"

const N = 10_000
/** The share of each kind `draw` gives over N even draws. */
const sharesOver = (
  draw: (h: number) => TreeKind | undefined,
): Map<TreeKind | undefined, number> => {
  const drawn = new Map<TreeKind | undefined, number>()
  for (let k = 0; k < N; k++) {
    const kind = draw((k + 0.5) / N)
    drawn.set(kind, (drawn.get(kind) ?? 0) + 1 / N)
  }
  return drawn
}
/** Asserts that `drawn` holds `mix`'s kinds at its shares, and no other. */
const assertMix = (drawn: Map<TreeKind | undefined, number>, mix: Mix, what: string) => {
  assert.deepEqual(new Set(drawn.keys()), new Set(Object.keys(mix)), what)
  for (const [kind, share] of Object.entries(mix)) {
    const got = drawn.get(kind as TreeKind)!
    assert.ok(Math.abs(got - share) < 3 / N, `${what}: ${kind} ${got}, its mix ${share}`)
  }
}
const SOUTH = -1,
  NORTH = 1,
  STEEP = 0.3

test("CESENA_MIXES: each ground's shares sum to 1", () => {
  for (const [ground, mix] of Object.entries(CESENA_MIXES)) {
    const sum = Object.values(mix).reduce((a, b) => a + b, 0)
    assert.ok(Math.abs(sum - 1) < 1e-9, `${ground}: ${sum}`)
  }
})

test("cesenaKind: the hills' woods are oak on the sunny slopes and hop-hornbeam and oak on the shady ones, the chestnut rare and the beech none", () => {
  for (const z of [60, 150, 300, 690]) {
    const sunny = sharesOver((h) => cesenaKind("forest", z, STEEP, SOUTH, h)),
      shady = sharesOver((h) => cesenaKind("forest", z, STEEP, NORTH, h))
    assertMix(sunny, CESENA_MIXES.sunny, `sunny, ${z} m`)
    assertMix(shady, CESENA_MIXES.shady, `shady, ${z} m`)
    for (const drawn of [sunny, shady]) assert.ok(drawn.get("chestnut")! < 0.1, `${z} m`)
    assert.ok(sunny.get("oak")! > 0.5 && shady.get("hornbeam")! > 2 * sunny.get("hornbeam")!)
  }
})

test("cesenaKind: a wood on level ground under 200 m is the valley floor's, over it or on a slope the hills'", () => {
  const at = (z: number, slope: number) =>
    sharesOver((h) => cesenaKind("forest", z, slope, NORTH, h))
  assertMix(at(40, 0.01), CESENA_MIXES.floor, "the valley floor")
  assertMix(at(250, 0.01), CESENA_MIXES.shady, "a level hilltop")
  assertMix(at(40, 0.1), CESENA_MIXES.shady, "a slope by the valley floor")
})

test("cesenaKind: a conifer wood by the sea is a pinewood, on the hills a black-pine plantation, and a mixed wood 45% of its conifers", () => {
  const conifers = (z: number) => sharesOver((h) => cesenaKind("conifer", z, 0, 0, h))
  assertMix(conifers(1), CESENA_MIXES.coast, "the coast")
  assertMix(conifers(400), CESENA_MIXES.plantation, "the hills")
  const mixed = sharesOver((h) => cesenaKind("mixed", 300, STEEP, SOUTH, h)),
    { plantation, sunny } = CESENA_MIXES
  assert.ok(Math.abs(mixed.get("conifer")! - 0.45 * plantation.conifer) < 1e-3)
  assert.ok(Math.abs(mixed.get("oak")! - 0.45 * plantation.oak - 0.55 * sunny.oak) < 1e-3)
})

test("cesenaKind: a tree out of the woods is what Romagna's towns plant, limes and planes (broadleaf), pines, poplars and oaks, never a chestnut", () => {
  for (const cover of ["residential", "farmland", "meadow"] as const)
    assertMix(
      sharesOver((h) => cesenaKind(cover, 40, 0, 0, h)),
      CESENA_MIXES.open,
      cover,
    )
})

test("cesenaBankKind: over half of a bank's trees are its riparian wood's, poplars and willows first, and the rest keep their ground's kind", () => {
  const drawn = sharesOver(cesenaBankKind),
    kept = drawn.get(undefined)!
  assert.ok(Math.abs(kept - 0.42) < 1e-3, `${kept} keep their kind`)
  drawn.delete(undefined)
  for (const [kind, share] of drawn) drawn.set(kind, share / (1 - kept))
  assertMix(drawn, CESENA_MIXES.bank, "the river's own")
  assert.ok(CESENA_MIXES.bank.poplar + CESENA_MIXES.bank.willow > 0.5)
})
