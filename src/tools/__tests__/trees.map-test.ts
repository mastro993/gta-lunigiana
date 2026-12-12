import { test } from "node:test"

import { readWholeMap, wholeMap } from "../map-file.ts"
import { builtTestMaps } from "./test-maps.ts"
import { assertTrees } from "./tree-checks.ts"

// Map checks (pnpm test:map): every map's trees against the canopy (tree-checks.ts);
// trees.test.ts checks the scatter's rules.

test("trees: Lunigiana's stand where the canopy lets their kind, clear of every feature, and every treetop in the play area has its tree", () => {
  assertTrees("Lunigiana", wholeMap(), 1_000_000, 1_000_000)
})

test("trees: Cesena's and the L's stand where the canopy lets their kind, clear of every feature, and every treetop in the play area has its tree", (t) => {
  // Cesena's canopy is all flat: no treetop.
  assertTrees("Cesena", wholeMap("cesena"), 5_000, 0)
  for (const [name, url] of builtTestMaps(t)) assertTrees(name, readWholeMap(url), 100_000, 10_000)
})
