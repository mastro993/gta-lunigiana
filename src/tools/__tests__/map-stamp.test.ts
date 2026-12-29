import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, rmSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { readStamp, stampLine, stampNow, writeStamp } from "../map-stamp.ts"
import { mapRepo, tempDir, write } from "./git-repo.ts"

test("a build in a clean checkout is stamped with its HEAD and no uncommitted change", () => {
  const { root, first } = mapRepo()
  assert.deepEqual(stampNow(root), { head: first, dirty: false })
})

test("a build is stamped dirty by an uncommitted change to a map input, and by no other", () => {
  const { root } = mapRepo()
  write(root, { "README.md": "another map", "src/hud/index.ts": "export const HUD = 2" })
  assert.equal(stampNow(root).dirty, false)
  const changes: ReadonlyArray<Record<string, string>> = [
    { "src/tools/terrain.ts": "export const CELL = 2" },
    { "data/parts/cisa.json": "{}" },
    { "src/tools/new-stage.ts": "export const STAGE = 1" },
  ]
  for (const change of changes) {
    const { root } = mapRepo()
    write(root, change)
    if ("src/tools/new-stage.ts" in change)
      write(root, { "src/tools/build-cut.ts": `import "./terrain.ts"\nimport "./new-stage.ts"` })
    assert.equal(stampNow(root).dirty, true, JSON.stringify(change))
  }
  const { root: retired } = mapRepo()
  rmSync(join(retired, "data/parts/lucido.json"))
  assert.equal(stampNow(retired).dirty, true, "a part's manifest deleted")
})

test("a stamp written beside a map's tiles reads back; a map without one reads none", () => {
  const tiles = join(tempDir("stamp-"), "monzone")
  assert.equal(readStamp(tiles), undefined)
  mkdirSync(tiles)
  const stamp = {
    head: "a".repeat(40),
    dirty: true,
    key: "b".repeat(64),
    hash: "de4352c9e5564637",
  }
  writeStamp(tiles, stamp)
  assert.deepEqual(readStamp(tiles), stamp)
})

test("a map's stamp line names its file, its commit, whether its inputs were dirty and its hash", () => {
  const dir = tempDir("stamp-line-"),
    bin = join(dir, "monzone.bin")
  assert.equal(stampLine(bin), `${bin}: no map stamp (built before stamps, or its build stopped)`)
  mkdirSync(join(dir, "monzone"))
  const head = "0123456789ab".repeat(3).padEnd(40, "0")
  writeStamp(join(dir, "monzone"), { head, dirty: false, hash: "h" })
  assert.equal(stampLine(bin), `${bin}: built from 0123456789ab, build hash h`)
  writeStamp(join(dir, "monzone"), { head, dirty: true, hash: "h" })
  assert.equal(
    stampLine(bin),
    `${bin}: built from 0123456789ab with map inputs that differ from its commit's, build hash h`,
  )
})

test("git ignores the map stamps", () => {
  // check-ignore exits 0 when any path it is given is ignored, so each is asked alone.
  const ROOT = join(import.meta.dirname, "../../..")
  for (const path of ["src/sim/map/monzone/stamp.json", "test-maps/lunigiana-l/stamp.json"])
    execFileSync("git", ["check-ignore", "--quiet", "--no-index", path], { cwd: ROOT })
})
