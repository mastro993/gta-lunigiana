import assert from "node:assert/strict"
import { test } from "node:test"

import { skipUnbuilt, TEST_MAPS } from "../../tools/__tests__/test-maps.ts"
import { readWholeMap } from "../../tools/map-file.ts"
import { useDiskMap } from "../map/source.ts"

// Map check (pnpm test:map) on every rail bridge's ends of the L test region, which `pnpm maps` builds into test-maps/: this
// process loads it before anything decodes the map. Without the build it is skipped, but in CI, which builds it, a missing build
// fails.
const [NAME, URL_L] = TEST_MAPS.find(([name]) => name === "the L")!
const skip = skipUnbuilt(NAME, URL_L)
if (skip === false) useDiskMap(URL_L)
const checks = skip === false ? await import("./rail-decks.ts") : undefined

test(
  "rail decks: on the L someone walking the track onto a rail bridge, straight, at an angle or round its end, is stopped, never stepping down under its deck",
  { skip },
  () => {
    const falls = checks!.railDeckFalls(readWholeMap(URL_L).rail)
    assert.deepEqual(
      falls,
      [],
      `${falls.length} rail deck ends let a walker down:\n${falls.join("\n")}`,
    )
  },
)
