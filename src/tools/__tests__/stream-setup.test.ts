import assert from "node:assert/strict"
import { existsSync, lstatSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { readStamp, type Stamp, writeStamp } from "../map-stamp.ts"
import { copyMaps, fillRaw } from "../stream-setup.ts"
import { commit, mapRepo, tempDir, write } from "./git-repo.ts"

const built = (stamp: Stamp | undefined, root = tempDir("from-")): string => {
  for (const [dir, file] of [
    ["src/sim/map", "monzone"],
    ["test-maps", "lunigiana-l"],
  ] as const) {
    mkdirSync(join(root, dir, file), { recursive: true })
    write(root, {
      [`${dir}/${file}.bin`]: `global ${stamp?.hash}`,
      [`${dir}/${file}/0_0.bin`]: `tile ${stamp?.hash}`,
      [`${dir}/${file}/overview.png`]: "png",
    })
    if (stamp !== undefined) writeStamp(join(root, dir, file), stamp)
  }
  return root
}

const clean = (head: string, hash = "h1"): Stamp => ({ head, dirty: false, hash })

test("data/raw is cloned from the source checkout into a target without one, as files of its own", () => {
  const from = tempDir("from-"),
    to = tempDir("to-")
  write(from, { "data/raw/osm/lucido.osm.gz": "osm", "data/raw/rt/dtm/0_0.bin": "dtm" })
  assert.equal(fillRaw(from, to), `data/raw: cloned from ${from}`)
  assert.ok(lstatSync(join(to, "data/raw")).isDirectory(), "a directory, not a symlink")
  assert.equal(readFileSync(join(to, "data/raw/rt/dtm/0_0.bin"), "utf8"), "dtm")
  writeFileSync(join(to, "data/raw/rt/dtm/0_0.bin"), "edited")
  assert.equal(readFileSync(join(from, "data/raw/rt/dtm/0_0.bin"), "utf8"), "dtm")
})

test("a target's own data/raw, or no source, is left to fetch-raw", () => {
  const from = tempDir("from-"),
    to = tempDir("to-")
  write(from, { "data/raw/osm/lucido.osm.gz": "osm" })
  write(to, { "data/raw/osm/cisa.osm.gz": "cisa" })
  assert.equal(fillRaw(from, to), "data/raw: kept; pnpm fetch-raw brings it to the lock")
  assert.ok(!existsSync(join(to, "data/raw/osm/lucido.osm.gz")))
  assert.equal(fillRaw(undefined, tempDir("to-")), "data/raw: none; pnpm fetch-raw downloads it")
})

test("maps built from a commit whose map inputs match the target's HEAD are copied, stamp and all", () => {
  const { root: to, first } = mapRepo()
  write(to, { "README.md": "another map" })
  commit(to, "outside the map inputs")
  const from = built(clean(first))
  assert.deepEqual(copyMaps(from, to), [
    `src/sim/map/monzone: copied from ${from} (built from ${first.slice(0, 12)})`,
    `test-maps/lunigiana-l: copied from ${from} (built from ${first.slice(0, 12)})`,
  ])
  for (const path of [
    "src/sim/map/monzone.bin",
    "src/sim/map/monzone/0_0.bin",
    "test-maps/lunigiana-l/overview.png",
  ])
    assert.equal(readFileSync(join(to, path), "utf8"), readFileSync(join(from, path), "utf8"), path)
  assert.deepEqual(readStamp(join(to, "src/sim/map/monzone")), clean(first))
  writeFileSync(join(to, "src/sim/map/monzone/0_0.bin"), "edited")
  assert.equal(readFileSync(join(from, "src/sim/map/monzone/0_0.bin"), "utf8"), "tile h1")
})

test("a second run changes nothing", () => {
  const { root: to, first } = mapRepo()
  const from = built(clean(first))
  copyMaps(from, to)
  const copied = statSync(join(to, "src/sim/map/monzone/0_0.bin")).mtimeMs
  assert.deepEqual(copyMaps(from, to), [
    `src/sim/map/monzone: up to date (built from ${first.slice(0, 12)})`,
    `test-maps/lunigiana-l: up to date (built from ${first.slice(0, 12)})`,
  ])
  assert.equal(statSync(join(to, "src/sim/map/monzone/0_0.bin")).mtimeMs, copied)
})

test("a target map older than its HEAD's inputs is replaced whole", () => {
  const { root: to, first } = mapRepo()
  write(to, { "src/tools/terrain.ts": "export const CELL = 2" })
  const head = commit(to, "the map inputs")
  built(clean(first, "h0"), to)
  write(to, { "src/sim/map/monzone/9_9.bin": "a tile the newer build drops" })
  const from = built(clean(head, "h1"))
  assert.equal(
    copyMaps(from, to)[0],
    `src/sim/map/monzone: copied from ${from} (built from ${head.slice(0, 12)})`,
  )
  assert.equal(readStamp(join(to, "src/sim/map/monzone"))?.hash, "h1")
  assert.ok(!existsSync(join(to, "src/sim/map/monzone/9_9.bin")))
})

test("maps that may not be the target HEAD's are left, each line saying why a rebuild is needed", () => {
  const { root: to, first } = mapRepo()
  write(to, { "src/tools/terrain.ts": "export const CELL = 2", "data/parts/cisa.json": "{}" })
  const head = commit(to, "the map inputs")
  const cases: ReadonlyArray<readonly [Stamp | undefined, string]> = [
    [undefined, "rebuild needed: {from} has no map stamp for it"],
    [
      { ...clean(head), dirty: true },
      `rebuild needed: built from ${head.slice(0, 12)} with map inputs that differ from its commit's`,
    ],
    [
      clean(first),
      `rebuild needed: its map inputs changed since ${first.slice(0, 12)}: data/parts/cisa.json, src/tools/terrain.ts`,
    ],
    [
      clean("f".repeat(40)),
      "rebuild needed: built from ffffffffffff, a commit this checkout does not have",
    ],
  ]
  for (const [stamp, reason] of cases) {
    const from = built(stamp)
    assert.equal(
      copyMaps(from, to)[0],
      `src/sim/map/monzone: ${reason.replace("{from}", from)}`,
      JSON.stringify(stamp),
    )
    assert.ok(!existsSync(join(to, "src/sim/map/monzone.bin")), JSON.stringify(stamp))
  }
})

test("a map stamp either checkout cannot read leaves that map to a rebuild, and the rest go on", () => {
  const { root: to, first } = mapRepo()
  const from = built(clean(first))
  writeFileSync(join(from, "test-maps/lunigiana-l/stamp.json"), "{ not json")
  const [monzone, lunigiana = ""] = copyMaps(from, to)
  assert.equal(
    monzone,
    `src/sim/map/monzone: copied from ${from} (built from ${first.slice(0, 12)})`,
  )
  assert.ok(
    lunigiana.startsWith(
      `test-maps/lunigiana-l: rebuild needed: ${from} has an unreadable map stamp for it (`,
    ),
    lunigiana,
  )
  assert.ok(!existsSync(join(to, "test-maps/lunigiana-l.bin")))
  writeFileSync(join(to, "src/sim/map/monzone.bin"), "its own")
  writeFileSync(join(to, "src/sim/map/monzone/stamp.json"), "{}")
  const [own = ""] = copyMaps(from, to)
  assert.ok(
    own.startsWith(
      "src/sim/map/monzone: rebuild needed: its own map, whose map stamp is unreadable (",
    ),
    own,
  )
  assert.ok(own.endsWith("), is left as it is"), own)
  assert.equal(readFileSync(join(to, "src/sim/map/monzone.bin"), "utf8"), "its own")
})

test("a worktree with uncommitted changes to its map inputs keeps its maps and needs a rebuild", () => {
  const { root: to, first } = mapRepo()
  write(to, { "src/tools/terrain.ts": "export const CELL = 2" })
  built(clean(first, "h0"), to)
  const from = built(clean(first))
  assert.deepEqual(copyMaps(from, to), [
    "src/sim/map/monzone: rebuild needed: the worktree's map inputs differ from its HEAD's, so its map is left as it is",
    "test-maps/lunigiana-l: rebuild needed: the worktree's map inputs differ from its HEAD's, so its map is left as it is",
  ])
  assert.equal(readStamp(join(to, "src/sim/map/monzone"))?.hash, "h0")
})

test("a second run keeps the worktree's own build from changed map inputs", () => {
  const { root: to, first } = mapRepo()
  built({ ...clean(first, "h0"), dirty: true }, to)
  const from = built(clean(first))
  assert.equal(
    copyMaps(from, to)[0],
    `src/sim/map/monzone: rebuild needed: its own map, built from ${first.slice(0, 12)} with map inputs that differ from its commit's, is left as it is`,
  )
  assert.equal(readStamp(join(to, "src/sim/map/monzone"))?.hash, "h0")
  assert.equal(readFileSync(join(to, "src/sim/map/monzone.bin"), "utf8"), "global h0")
})
