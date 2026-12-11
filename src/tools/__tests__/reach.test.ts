import assert from "node:assert/strict"
import { test } from "node:test"

import { comuneReach, sectionReach } from "../reach.ts"
import type { Rect } from "../region.ts"

const area = (rects: ReadonlyArray<Rect> | undefined) =>
  (rects ?? []).reduce((sum, [x0, y0, x1, y1]) => sum + (x1 - x0) * (y1 - y0), 0)

test("sectionReach gives a section the ground of the parts that list it, each less every earlier part's", () => {
  const reach = sectionReach([
    { rects: [[0, 0, 10, 10]], ctr10k: ["S_111111_2010_6707_aa"] },
    // Overlaps the first on x 5..10: loses it.
    { rects: [[5, 0, 20, 10]], ctr10k: ["S_222222_2010_6707_bb", "S_333333_2010_6707_cc"] },
    // Lists the first's section too, and lies on both earlier parts: only x 20..30 is its own.
    { rects: [[0, 0, 30, 10]], ctr10k: ["S_111111_2010_6707_aa"] },
  ])
  assert.deepEqual([...reach.keys()].sort(), ["111111", "222222", "333333"])
  assert.deepEqual(reach.get("222222"), [[10, 0, 20, 10]])
  assert.deepEqual(reach.get("333333"), reach.get("222222"))
  // Two parts listing one section get both reaches: the first's 100 m² and the third's 100 m².
  assert.equal(area(reach.get("111111")), 200)
  assert.deepEqual(reach.get("111111")?.[0], [0, 0, 10, 10])
})

test("sectionReach lists no section when no part lists one", () => {
  assert.equal(sectionReach([{ rects: [[0, 0, 1, 1]], ctr10k: [] }]).size, 0)
})

test("comuneReach gives a comune's DBT the ground of the parts that list it, each less every earlier part's: Zeri's rectangle less the Cisa's corner", () => {
  const reach = comuneReach([
    // Pontremoli's: x 10..20.
    { rects: [[10, 0, 20, 10]], dbt2k: ["DBT2K_045014_PONTREMOLI_2010_2010_3003_aa"] },
    // The Cisa's, listing none: it plays the corner x 0..10, y 5..10 that Zeri's rectangle covers.
    { rects: [[0, 5, 20, 20]], dbt2k: [] },
    {
      rects: [[0, 0, 10, 10]],
      dbt2k: ["DBT2K_045017_ZERI_2010_2010_3003_bb", "DBT2K_045014_PONTREMOLI_2010_2010_3003_aa"],
    },
  ])
  assert.deepEqual([...reach.keys()].sort(), ["045014", "045017"])
  // Zeri's own ground: its rectangle less the corner the Cisa took, and less Pontremoli's.
  assert.deepEqual(reach.get("045017"), [[0, 0, 10, 5]])
  assert.deepEqual(reach.get("045014"), [
    [10, 0, 20, 10],
    [0, 0, 10, 5],
  ])
})
