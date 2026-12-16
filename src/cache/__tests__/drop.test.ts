import assert from "node:assert/strict"
import { mock, test } from "node:test"

import { CACHE } from "../assets.ts"
import { dropAssets } from "../drop.ts"

// Issue #181: a stored file the worker keeps serving (its headers wrong, which the digest check does not see) failed every visit and Retry.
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

test("dropAssets goes on where the storage is missing, blocked or refuses", async (t) => {
  const warn = mock.method(console, "warn", () => undefined)
  t.after(() => warn.mock.restore())
  await dropAssets(undefined)
  await dropAssets({
    delete: () => Promise.reject(new DOMException("denied", "SecurityError")),
  })
  await dropAssets({
    delete: () => {
      throw new DOMException("denied", "SecurityError")
    },
  })
  assert.equal(warn.mock.callCount(), 2, "a refusal is logged, a missing storage is not")
})
