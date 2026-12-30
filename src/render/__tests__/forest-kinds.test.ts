import assert from "node:assert/strict"
import { test } from "node:test"

import { FOREST_TYPES } from "../../sim/map/forest-types.ts"
import { FOREST_MIXES, kindIn } from "../forest-kinds.ts"
import type { TreeKind } from "../tree-species.ts"

/** The kind that holds the most of each type's canopy by the survey's typology (its category's species). */
const MAIN: ReadonlyArray<readonly [RegExp, TreeKind]> = [
  [/^(chestnut|hornbeam|pioneer|alder)/, "broadleaf"],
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
  chestnut: "broadleaf",
  hornbeam: "broadleaf",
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
    const second = /^(?:chestnut|turkey-oak|downy-oak|holm-oak|hornbeam|beech|pine)-(\w+)$/.exec(
      type,
    )
    if (second === null) continue
    const share = mix[SECOND[second[1]!]!]!
    assert.ok(share >= 0.25 && share <= 0.5, `${type}: ${share} of ${second[1]}`)
  }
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
  assert.equal(kindIn("poplar", 1 - 2 ** -53), "broadleaf", "the last draw is the last kind's")
})
