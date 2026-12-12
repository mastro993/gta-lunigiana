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
import { digestOf, writeLock } from "../raw-lock.ts"
import { commit, mapRepo, tempDir, write } from "./git-repo.ts"

/** Writes into the lock of the checkout at `root` one entry, `a.bin`, pinning the bytes `text`. */
const pin = (root: string, text: string) =>
  writeLock(
    { "a.bin": { ...digestOf(Buffer.from(text)), source: "s" } },
    join(root, "data/raw.lock.json"),
  )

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
      write(root, { "src/tools/build-map.ts": `import "./terrain.ts"\nimport "./new-stage.ts"` })
    assert.equal(stampNow(root).dirty, true, JSON.stringify(change))
  }
  // the lock edited, data/raw holding what it pins
  const locked = mapRepo().root
  write(locked, { "data/raw/a.bin": "a" })
  pin(locked, "a")
  assert.equal(stampNow(locked).dirty, true)
})

test("a build is stamped dirty when data/raw does not hold what the lock pins", () => {
  const { root } = mapRepo()
  pin(root, "a")
  commit(root, "a.bin pinned")
  write(root, { "data/raw/a.bin": "a" })
  assert.equal(stampNow(root).dirty, false)
  for (const bytes of ["b", "ab"]) {
    write(root, { "data/raw/a.bin": bytes })
    assert.equal(stampNow(root).dirty, true, bytes)
  }
  rmSync(join(root, "data/raw/a.bin"))
  assert.equal(stampNow(root).dirty, true, "missing")
})

test("a build is stamped dirty by an input edited while it ran, committed or not, and by no other commit", () => {
  const { root, first } = mapRepo()
  const start = stampNow(root)
  const across = () => stampAcross(root, start, stampNow(root))
  assert.deepEqual(across(), { head: first, dirty: false })
  write(root, { "README.md": "another map", "src/hud/index.ts": "export const HUD = 2" })
  commit(root, "outside the map inputs")
  assert.deepEqual(across(), { head: first, dirty: false })
  write(root, { "src/tools/terrain.ts": "export const CELL = 2" })
  assert.deepEqual(across(), { head: first, dirty: true })
  commit(root, "terrain")
  assert.deepEqual(across(), { head: first, dirty: true })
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
    `${bin}: built from 0123456789ab with map inputs that differ from its commit's, build hash h`,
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
