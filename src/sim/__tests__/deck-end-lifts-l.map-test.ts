import assert from "node:assert/strict"
import { test } from "node:test"

import { skipUnbuilt, TEST_MAPS } from "../../tools/__tests__/test-maps.ts"
import { readWholeMap } from "../../tools/map-file.ts"
import { useDiskMap } from "../map/source.ts"

// Map check (pnpm test:map) on every road bridge's ends of the L test region (issue #300), which `pnpm maps` builds into
// test-maps/: this process loads it before anything decodes the map. Without the build it is skipped, but in CI, which
// builds it, a missing build fails.
const [NAME, URL_L] = TEST_MAPS.find(([name]) => name === "the L")!
const skip = skipUnbuilt(NAME, URL_L)
if (skip === false) useDiskMap(URL_L)
const checks = skip === false ? await import("./under-decks.ts") : undefined

test(
  "deck ends: on the L a walker under a road deck heading out past its end is never lifted a metre or more onto it, nor onto the road there",
  { skip },
  () => {
    assert.deepEqual(checks!.deckEndLifts(readWholeMap(URL_L)), [])
  },
)
