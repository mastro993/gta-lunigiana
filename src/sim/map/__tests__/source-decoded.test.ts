import assert from "node:assert/strict"
import { test } from "node:test"

import type { MonzoneMap } from "../index.ts"
import { provideDecodedMap, takeDecodedMap } from "../source.ts"

// This file never imports the map module, so the map stays unchosen until the last test takes it.
const map = { name: "stub" } as MonzoneMap

test("a map the host decoded itself is taken once, and handing one over after that throws", () => {
  assert.equal(takeDecodedMap(), undefined)
  provideDecodedMap(map)
  assert.equal(takeDecodedMap(), map)
  assert.equal(takeDecodedMap(), undefined)
  assert.throws(() => provideDecodedMap(map), /after the map was decoded/)
})
