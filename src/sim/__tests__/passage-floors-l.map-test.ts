import assert from "node:assert/strict"
import { test } from "node:test"

import { skipUnbuilt, TEST_MAPS } from "../../tools/__tests__/test-maps.ts"
import { readWholeMap } from "../../tools/map-file.ts"
import { useDiskMap } from "../map/source.ts"

// Map check (pnpm test:map) on every building passage of the L test region, which `pnpm maps` builds into test-maps/: this
// process loads it before anything decodes the map. Without the build it is skipped, but in CI, which builds it, a missing build
// fails.
const [NAME, URL_L] = TEST_MAPS.find(([name]) => name === "the L")!
const skip = skipUnbuilt(NAME, URL_L)
if (skip === false) useDiskMap(URL_L)
const checks = skip === false ? await import("./passage-floors.ts") : undefined

test(
  "passage floors: on the L someone walking off a building passage's floor never falls a level",
  { skip },
  () => {
    const falls = checks!.passageFalls(
      readWholeMap(URL_L).roads.map((r, index) => ({ ...r, index })),
    )
    assert.deepEqual(falls, [], `${falls.length} passages let a walker fall:\n${falls.join("\n")}`)
  },
)
