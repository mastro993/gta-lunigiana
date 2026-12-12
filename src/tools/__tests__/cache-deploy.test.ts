import assert from "node:assert/strict"
import { test } from "node:test"

import { type Deploy, deployFailures } from "../cache-deploy.ts"

const deploy = (map: string, ...others: Array<string>): Deploy => ({
  map,
  files: new Set([map, ...others]),
})
const OLD = deploy("assets/monzone-OLD.bin", "assets/main-OLD.js", "assets/0_0-SAME.bin")
const NEW = deploy("assets/monzone-NEW.bin", "assets/main-NEW.js", "assets/0_0-SAME.bin")
const FIRST = {
  loaded: [OLD.map, "assets/main-OLD.js", "assets/0_0-SAME.bin"],
  cached: [OLD.map, "assets/main-OLD.js", "assets/0_0-SAME.bin"],
}
const SECOND = {
  loaded: [NEW.map, "assets/main-NEW.js", "assets/0_0-SAME.bin"],
  cached: [NEW.map, "assets/main-NEW.js", "assets/0_0-SAME.bin"],
}

test("deployFailures: the next visit that takes the new files, drops the old and keeps the shared passes", () => {
  assert.deepEqual(deployFailures(OLD, NEW, FIRST, SECOND), [])
})

test("deployFailures: each way the swap can go wrong is named", () => {
  const failures = (second: Partial<typeof SECOND>, old = OLD) =>
    deployFailures(old, NEW, FIRST, { ...SECOND, ...second })
  assert.deepEqual(failures({ loaded: [OLD.map] }), [
    `the visit did not load the new map ${NEW.map}`,
    `the visit loaded the old map ${OLD.map}`,
  ])
  assert.deepEqual(failures({ cached: [...SECOND.cached, OLD.map] }), [
    `the cache still holds ${OLD.map}, which the new deploy lacks`,
  ])
  assert.deepEqual(failures({ cached: [NEW.map, "assets/main-NEW.js"] }), [
    "the cache dropped assets/0_0-SAME.bin, which the new deploy still has",
  ])
  assert.deepEqual(failures({ cached: ["assets/main-NEW.js", "assets/0_0-SAME.bin"] }), [
    `the cache lacks the new map ${NEW.map}`,
  ])
  assert.deepEqual(deployFailures(NEW, NEW, FIRST, SECOND).slice(0, 1), [
    `both deploys have the map ${NEW.map}: nothing to swap`,
  ])
})
