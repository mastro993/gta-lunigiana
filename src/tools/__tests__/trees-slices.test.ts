import { test } from "node:test"

import { assertSliceFiles } from "./slices.ts"
import { TREES_SLICES } from "./trees-slices.ts"

test("Lunigiana's trees check has one file for each slice, 1 to TREES_SLICES, each registering its own", () => {
  assertSliceFiles(import.meta.dirname, "trees", TREES_SLICES)
})
