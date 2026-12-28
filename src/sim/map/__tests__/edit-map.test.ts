import assert from "node:assert/strict"
import { test } from "node:test"

import { notchRoot } from "./edit-map.ts"

// The directory links to the tiles of the checkout that made it: shared by hash alone, every notch
// test of the other checkouts with the same map failed (ENOENT) once that checkout was deleted.
test("notchRoot: two checkouts of the same map each have a directory, the same one on every run", () => {
  const one = new URL("file:///one/src/sim/map/monzone/"),
    other = new URL("file:///other/src/sim/map/monzone/")
  assert.notEqual(notchRoot("abc", one), notchRoot("abc", other))
  assert.equal(notchRoot("abc", one), notchRoot("abc", one))
  assert.notEqual(notchRoot("abc", one), notchRoot("abd", one))
})
