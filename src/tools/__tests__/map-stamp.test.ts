import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, rmSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import {
  inputsMoved,
  readStamp,
  stampAcross,
  stampLine,
  stampNow,
  writeStamp,
} from "../map-stamp.ts"
import { commit, mapRepo, tempDir, write } from "./git-repo.ts"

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
    { "data/raw.lock.json": '{"a.bin":{"source":"s"}}' },
    // a new part's manifest, untracked
    { "data/parts/cisa.json": "{}" },
  ]
  for (const change of changes) {
    const { root } = mapRepo()
    write(root, change)
    assert.equal(stampNow(root).dirty, true, JSON.stringify(change))
  }
})

test("a build is stamped dirty by an input edited or a commit made while it ran", () => {
  const { root, first } = mapRepo()
  const start = stampNow(root)
  assert.deepEqual(stampAcross(start, stampNow(root)), { head: first, dirty: false })
  // the bake's code, read when the bake starts, edited after the stamp at the build's start
  write(root, { "src/tools/terrain.ts": "export const CELL = 2" })
  assert.deepEqual(stampAcross(start, stampNow(root)), { head: first, dirty: true })
  // the same edit committed: clean again, but on another commit than the one the build started on
  commit(root, "terrain")
  assert.deepEqual(stampAcross(start, stampNow(root)), { head: first, dirty: true })
})

test("a stamp written beside a map's tiles reads back; a map without one reads none", () => {
  const tiles = join(tempDir("stamp-"), "monzone")
  assert.equal(readStamp(tiles), undefined)
  mkdirSync(tiles)
  const stamp = { head: "a".repeat(40), dirty: true, hash: "de4352c9e5564637" }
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
    `${bin}: built from 0123456789ab with uncommitted changes to its map inputs, build hash h`,
  )
})

test("the map inputs moved between two commits are the input files that differ", () => {
  const { root, first } = mapRepo()
  write(root, { "README.md": "another map", "src/hud/index.ts": "export const HUD = 2" })
  const outside = commit(root, "outside the map inputs")
  assert.deepEqual(inputsMoved(root, first, outside), [])
  write(root, { "src/tools/terrain.ts": "export const CELL = 2", "data/parts/cisa.json": "{}" })
  const inside = commit(root, "the map inputs")
  assert.deepEqual(inputsMoved(root, first, inside), [
    "data/parts/cisa.json",
    "src/tools/terrain.ts",
  ])
})

test("a part's manifest deleted counts as a moved map input, committed or not", () => {
  const { root, first } = mapRepo()
  rmSync(join(root, "data/parts/lucido.json"))
  assert.equal(stampNow(root).dirty, true)
  const deleted = commit(root, "a part retired")
  assert.deepEqual(inputsMoved(root, first, deleted), ["data/parts/lucido.json"])
})

test("a commit the checkout does not have throws rather than reading as unmoved", () => {
  const { root, first } = mapRepo()
  assert.throws(() => inputsMoved(root, "f".repeat(40), first))
})

test("git ignores the map stamps", () => {
  // check-ignore exits 0 when any path it is given is ignored, so each is asked alone.
  const ROOT = join(import.meta.dirname, "../../..")
  for (const path of ["src/sim/map/monzone/stamp.json", "test-maps/lunigiana-l/stamp.json"])
    execFileSync("git", ["check-ignore", "--quiet", "--no-index", path], { cwd: ROOT })
})
