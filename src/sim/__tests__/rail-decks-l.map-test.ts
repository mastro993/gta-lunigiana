import assert from "node:assert/strict"
import { test } from "node:test"

import { skipUnbuilt, TEST_MAPS } from "../../tools/__tests__/test-maps.ts"
import { readWholeMap } from "../../tools/map-file.ts"
import { useDiskMap } from "../map/source.ts"

// Map check (pnpm test:map) on every rail bridge of the L test region, which `pnpm maps` builds into test-maps/: this
// process loads it before anything decodes the map. Without the build it is skipped, but in CI, which builds it, a missing build
// fails.
const [NAME, URL_L] = TEST_MAPS.find(([name]) => name === "the L")!
const skip = skipUnbuilt(NAME, URL_L)
if (skip === false) useDiskMap(URL_L)
const checks = skip === false ? await import("./rail-decks.ts") : undefined

test(
  "rail decks: on the L someone walking the track over a rail bridge, and a car driven along it, go over it on its deck",
  { skip },
  () => {
    const { walked, faults } = checks!.railDeckFaults(readWholeMap(URL_L).rail)
    assert.deepEqual(faults, [], `${faults.length} of ${walked} walks:\n${faults.join("\n")}`)
  },
)
