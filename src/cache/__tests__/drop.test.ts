import assert from "node:assert/strict"
import { test } from "node:test"

import { CACHE } from "../assets.ts"
import { dropAssets } from "../drop.ts"

// Regression (issue #181, verifier's 3c): a stored file with wrong bytes was served on every visit and Retry.
test("dropAssets deletes the worker's cache, so the next load reads the network", async () => {
  const deleted: Array<string> = []
  await dropAssets({
    delete: (name) => {
      deleted.push(name)
      return Promise.resolve(true)
    },
  })
  assert.deepEqual(deleted, [CACHE])
})

test("dropAssets goes on where the storage is missing, blocked or refuses", async () => {
  await dropAssets(undefined)
  await dropAssets({
    delete: () => Promise.reject(new DOMException("denied", "SecurityError")),
  })
  await dropAssets({
    delete: () => {
      throw new DOMException("denied", "SecurityError")
    },
  })
})
