import assert from "node:assert/strict"
import { test } from "node:test"

import { keepMessage, urlsToKeep } from "../keep.ts"

test("a keep message round-trips its URLs", () => {
  assert.deepEqual(urlsToKeep(keepMessage(["https://a.test/x", "https://a.test/y"])), [
    "https://a.test/x",
    "https://a.test/y",
  ])
})

test("anything else the page posts asks for nothing", () => {
  for (const data of [null, undefined, "keep", 3, {}, { keep: "x" }])
    assert.equal(urlsToKeep(data), undefined)
  assert.deepEqual(urlsToKeep({ keep: ["https://a.test/x", 3, null] }), ["https://a.test/x"])
})
