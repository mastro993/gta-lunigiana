import { test } from "node:test"

import { assertSliceFiles } from "../../../tools/__tests__/slices.ts"
import { GROUND_SLICES } from "./ground-slices.ts"

test("Lunigiana's ground check has one file for each slice, 1 to GROUND_SLICES, each registering its own", () => {
  assertSliceFiles(import.meta.dirname, "ground", GROUND_SLICES)
})
