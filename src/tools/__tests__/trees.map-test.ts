import { test } from "node:test"

import { readWholeMap, wholeMap } from "../map-file.ts"
import { builtTestMaps } from "./test-maps.ts"
import { assertTrees } from "./tree-checks.ts"

// Map checks (pnpm test:map): the trees of Cesena and the L against the canopy (tree-checks.ts);
// Lunigiana's in slices (trees-slices.ts). trees.test.ts checks the scatter's rules.

test("trees: Cesena's and the L's stand where the canopy lets their kind, clear of every feature, and every treetop has its tree", (t) => {
  assertTrees("Cesena", wholeMap("cesena"), () => true, 100_000)
  for (const [name, url] of builtTestMaps(t))
    assertTrees(name, readWholeMap(url), () => true, 100_000)
})
