import assert from "node:assert/strict"
import { test } from "node:test"

import { skipUnbuilt, TEST_MAPS } from "../../../tools/__tests__/test-maps.ts"
import { readWholeMap } from "../../../tools/map-file.ts"
import { useDiskMap } from "../source.ts"

// Map check (pnpm test:map), on the L test region (`lunigiana-l`), whose notch's two tiles are
// unlisted: a lookup there reads the vectors of the listed tiles round it, merged. This process
// loads the L from test-maps/ (`pnpm maps` builds it); without the build the check is skipped,
// but in CI, which builds it, a missing build fails.
const [NAME, URL_L] = TEST_MAPS.find(([name]) => name === "the L")!
const skip = skipUnbuilt(NAME, URL_L)
if (skip === false) useDiskMap(URL_L)
const checks = skip === false ? await import("./ground-checks.ts") : undefined

test(
  "the L: the ground, the surface and the water read from the tiles answer as the whole map's broad phases did, over the notch too",
  { skip },
  () => {
    const { points } = checks!.assertGroundAsBefore(readWholeMap(URL_L), 65)
    assert.ok(points > 10_000, `${points} points`)
  },
)
