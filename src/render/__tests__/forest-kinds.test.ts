import assert from "node:assert/strict"
import { test } from "node:test"

import { FOREST_TYPES } from "../../sim/map/forest-types.ts"
import { FOREST_MIXES, kindIn } from "../forest-kinds.ts"
import type { TreeKind } from "../tree-species.ts"

/** The kind that holds the most of each type's canopy by the survey's typology (its category's species). */
const MAIN: ReadonlyArray<readonly [RegExp, TreeKind]> = [
  [/^chestnut/, "chestnut"],
  [/^hornbeam/, "hornbeam"],
  [/^alder/, "alder"],
  [/^robinia/, "robinia"],
  [/^mixed/, "broadleaf"],
  [/^holm-oak/, "holm"],
  [/oak(-|$)(?<!^(pine|chestnut|hornbeam)-oak)/, "oak"],
  [/^beech/, "beech"],
  [/^(mountain-)?pine/, "pine"],
  [/^plantation/, "conifer"],
  [/^(aspen|poplar)/, "poplar"],
  [/^willow/, "willow"],
]
/** The kind of the second tree a type's name gives, 25 to 50% of the canopy. */
const SECOND: Readonly<Record<string, TreeKind>> = {
  oak: "oak",
  beech: "beech",
  pine: "pine",
  conifer: "conifer",
  chestnut: "chestnut",
  hornbeam: "hornbeam",
  broadleaf: "broadleaf",
}

test("FOREST_MIXES: each type's shares sum to 1, its own tree holds the most of them, and the second its name gives 25 to 50%", () => {
  for (const type of FOREST_TYPES) {
    const mix = FOREST_MIXES[type],
      sum = Object.values(mix).reduce((a, b) => a + b, 0)
    assert.ok(Math.abs(sum - 1) < 1e-9, `${type}: ${sum}`)
    const main = MAIN.find(([name]) => name.test(type))![1],
      most = Math.max(...Object.values(mix))
    assert.equal(mix[main], most, `${type}: ${main}`)
    const second =
      /^(?:chestnut|turkey-oak|downy-oak|holm-oak|hornbeam|beech|pine|robinia)-(\w+)$/.exec(type)
    if (second === null) continue
    // The pine woods' "var con leccio" (PC10A, PC30A) are the only ones whose second oak is the holm oak.
    const share = mix[type === "pine-oak" ? "holm" : SECOND[second[1]!]!]!
    assert.ok(share >= 0.25 && share <= 0.5, `${type}: ${share} of ${second[1]}`)
  }
})

test("FOREST_MIXES: a holm-oak wood's oaks are holm oaks but its downy oaks' 2% of the stem volume, and a pine wood's 2% of oaks half holm oak; no other type holds a holm oak", () => {
  assert.equal(FOREST_MIXES["holm-oak"].holm, 0.52)
  assert.equal(FOREST_MIXES["holm-oak"].oak, 0.02)
  assert.equal(FOREST_MIXES.pine.holm, 0.01)
  assert.equal(FOREST_MIXES.pine.oak, 0.01)
  const holding: ReadonlySet<string> = new Set([
    "holm-oak",
    "holm-oak-hornbeam",
    "holm-oak-chestnut",
    "holm-oak-pine",
    "pine",
    "pine-oak",
    "pine-chestnut",
  ])
  for (const type of FOREST_TYPES)
    assert.equal(FOREST_MIXES[type].holm !== undefined, holding.has(type), type)
})

test("kindIn draws each type's kinds at its shares, and a kind it lacks never", () => {
  const N = 10_000
  for (const type of FOREST_TYPES) {
    const drawn = new Map<string, number>()
    for (let k = 0; k < N; k++) {
      const kind = kindIn(type, (k + 0.5) / N)
      drawn.set(kind, (drawn.get(kind) ?? 0) + 1)
    }
    assert.deepEqual([...drawn.keys()].sort(), Object.keys(FOREST_MIXES[type]).sort(), type)
    for (const [kind, share] of Object.entries(FOREST_MIXES[type]))
      assert.ok(Math.abs(drawn.get(kind)! / N - share) < 2 / N, `${type}: ${kind}`)
  }
  assert.equal(kindIn("poplar", 1 - 2 ** -53), "robinia", "the last draw is the last kind's")
})

test("FOREST_MIXES: the hop-hornbeam, the alder and the robinia hold their charts' shares of the stem volume, the chestnut its own apart from the rest of the broadleaf; the robinia woods are their own type, the mixed broadleaf woods holding none", () => {
  assert.equal(FOREST_MIXES.hornbeam.hornbeam, 0.36, "the hornbeam woods' volume chart")
  assert.equal(FOREST_MIXES.hornbeam.chestnut, 0.26)
  assert.equal(FOREST_MIXES.alder.alder, 0.52, "black and grey alder")
  assert.equal(FOREST_MIXES.chestnut.chestnut, 0.8)
  assert.equal(FOREST_MIXES.chestnut.hornbeam, 0.01)
  assert.equal(FOREST_MIXES.robinia.robinia, 0.75, "over half the canopy, its key says")
  assert.equal(FOREST_MIXES["robinia-broadleaf"].broadleaf, 0.375)
  assert.equal(FOREST_MIXES["mixed-broadleaf"].robinia, undefined)
  // A variant whose second tree is the chestnut or the hop-hornbeam draws that kind, not the rest of the broadleaf.
  for (const [type, kind] of [
    ["chestnut-hornbeam", "hornbeam"],
    ["turkey-oak-chestnut", "chestnut"],
    ["downy-oak-hornbeam", "hornbeam"],
    ["holm-oak-hornbeam", "hornbeam"],
    ["holm-oak-chestnut", "chestnut"],
    ["beech-chestnut", "chestnut"],
    ["pine-chestnut", "chestnut"],
    ["downy-oak-broadleaf", "broadleaf"],
  ] as const)
    assert.equal(FOREST_MIXES[type][kind], 0.375, type)
})
