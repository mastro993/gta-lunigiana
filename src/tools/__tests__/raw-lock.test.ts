import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { gzipSync } from "node:zlib"

import * as v from "valibot"

import { digestOf } from "../file-digest.ts"
import {
  assetName,
  dropRaw,
  LOCK_PATH,
  type Lock,
  rawFiles,
  readLock,
  recordSource,
  splitAsset,
  writeLock,
  writeRaw,
} from "../raw-lock.ts"

const ROOT = join(import.meta.dirname, "../../..")
const SHA = "a".repeat(64)
/** SHA as a lock file writes it. */
const SHA64 = Buffer.from(SHA, "hex").toString("base64url")

const dirs: Array<string> = []
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

/** A fresh folder for one test, with `files` (path → text) written into `raw/`. */
const scratch = (files: Record<string, string> = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "raw-lock-")),
    raw = join(dir, "raw")
  dirs.push(dir)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(raw, path, ".."), { recursive: true })
    writeFileSync(join(raw, path), text)
  }
  return { raw, lock: join(dir, "raw.lock.json") }
}

test("a lock is written sorted by path, one entry to a line, and read back", () => {
  const { lock } = scratch()
  assert.deepEqual(readLock(lock), {})
  const entries: Lock = {
    "rt/ucs.json.gz": {
      source: "https://example.org/wfs, fetched 2026-10-30",
      bytes: 5,
      sha256: SHA,
    },
    "lunigiana.osm.gz": {
      source: "osm",
      asset: "raw-20261030/lunigiana.osm.gz",
      bytes: 3,
      sha256: SHA,
    },
    "osm/cesena.osm.gz": {
      source: "osm",
      from: "contributor/gta-lunigiana",
      asset: "raw-20261208/osm.cesena.osm.gz",
      bytes: 4,
      sha256: SHA,
    },
  }
  writeLock(entries, lock)
  assert.equal(
    readFileSync(lock, "utf8"),
    `{
  "segments": [
    "osm",
    "https://example.org/wfs, fetched 2026-10-30"
  ],
  "sources": [
    [0],
    [1]
  ],
  "tags": [
    "raw-20261030",
    "contributor/gta-lunigiana/raw-20261208"
  ],
  "files": {
    "lunigiana.osm.gz": ["${SHA64}",3,0,0],
    "osm/cesena.osm.gz": ["${SHA64}",4,0,1],
    "rt/ucs.json.gz": ["${SHA64}",5,1]
  }
}
`,
  )
  assert.deepEqual(readLock(lock), entries)
  writeLock({}, lock)
  assert.equal(
    readFileSync(lock, "utf8"),
    '{\n  "segments": [],\n  "sources": [],\n  "tags": [],\n  "files": {}\n}\n',
  )
  assert.deepEqual(readLock(lock), {})
})

test("a lock holds each step of the sources, each source and each release once, and an asset named other than its path's", () => {
  const { lock } = scratch()
  const chain = (cells: number) =>
    `lidar of a.json; then, for ${cells} cells: crops of b.json; then c`
  const entries: Lock = {
    "rt/dtm/0_0.bin": {
      sha256: SHA,
      bytes: 1,
      source: chain(7),
      asset: "raw-20261030/rt.dtm.0_0.bin",
    },
    "rt/dtm/0_1.bin": {
      sha256: SHA,
      bytes: 2,
      source: chain(9),
      asset: "raw-20261030/rt.dtm.0_1.bin",
    },
    "rt/dtm/0_2.bin": {
      sha256: SHA,
      bytes: 3,
      source: chain(9),
      asset: "raw-20261031/rt.dtm.0_2.bin",
    },
    "rt/dtm/0_3.bin": {
      sha256: SHA,
      bytes: 5,
      source: chain(9),
      asset: "raw-20261031/rt.dtm.0_3.bin",
      from: "contributor/gta-lunigiana",
    },
    "osm/lucido.osm.gz": {
      sha256: SHA,
      bytes: 4,
      source: "osm",
      asset: "raw-20261030/lunigiana.osm.gz",
    },
  }
  writeLock(entries, lock)
  const file = JSON.parse(readFileSync(lock, "utf8")) as {
    segments: Array<string>
    sources: Array<Array<number>>
    tags: Array<string>
    files: Record<string, Array<string | number>>
  }
  // the two chains share "lidar of a.json" and "; then c", and each differs in its one step with its count
  assert.deepEqual(file.segments, [
    "osm",
    "lidar of a.json",
    "; then, for 7 cells: crops of b.json",
    "; then c",
    "; then, for 9 cells: crops of b.json",
  ])
  assert.deepEqual(file.sources, [[0], [1, 2, 3], [1, 4, 3]])
  // a fork's release of a tag is another release than REPO's of the same tag
  assert.deepEqual(file.tags, [
    "raw-20261030",
    "raw-20261031",
    "contributor/gta-lunigiana/raw-20261031",
  ])
  assert.deepEqual(file.files["osm/lucido.osm.gz"], [SHA64, 4, 0, 0, "lunigiana.osm.gz"])
  assert.deepEqual(file.files["rt/dtm/0_2.bin"], [SHA64, 3, 2, 1])
  assert.deepEqual(file.files["rt/dtm/0_3.bin"], [SHA64, 5, 2, 2])
  assert.deepEqual(readLock(lock), entries)
})

test("the lock in git reads and is written back as it is", () => {
  const { lock } = scratch()
  const shipped = readLock()
  assert.ok(Object.keys(shipped).length > 0)
  writeLock(shipped, lock)
  assert.equal(readFileSync(lock, "utf8"), readFileSync(LOCK_PATH, "utf8"))
})

test("a lock that is not the form a lock file takes, or names an entry it cannot read, fails to read", () => {
  const { lock } = scratch()
  const base = { segments: ["s"], sources: [[0]], tags: ["raw-20261030-2"], files: {} }
  const file = (files: Record<string, unknown>, more: Record<string, unknown> = {}) => ({
    ...base,
    ...more,
    files,
  })
  const pin = (more: Record<string, unknown>) => file({ "a.bin": [SHA64, 3, 0, 0] }, more)
  for (const [label, contents] of [
    ["a short hash", file({ "a.bin": ["abc", 3, 0, 0] })],
    ["a hash in hex", file({ "a.bin": [SHA, 3, 0, 0] })],
    ["a source of no steps", file({ "a.bin": [SHA64, 3, 0] }, { sources: [[]] })],
    ["an empty source", file({ "a.bin": [SHA64, 3, 0] }, { segments: [""] })],
    ["an asset outside a raw release", file({ "a.bin": [SHA64, 3, 0, 0] }, { tags: ["v1.0"] })],
    ["an asset with no name", file({ "a.bin": [SHA64, 3, 0, 0, ""] })],
    ["a fork that is not owner/repo", pin({ tags: ["contributor/raw-20261030-2"] })],
    ["a fork outside owner/repo's names", pin({ tags: ["contributor/../raw-20261030-2"] })],
    ["a fork owner that reads as a flag", pin({ tags: ["-R/x/raw-20261030-2"] })],
    ["a path out of data/raw", file({ "../a.bin": [SHA64, 3, 0, 0] })],
    ["a dotfile", file({ "rt/.DS_Store": [SHA64, 3, 0, 0] })],
    ["an entry of too few fields", file({ "a.bin": [SHA64, 3] })],
    ["an entry of too many", file({ "a.bin": [SHA64, 3, 0, 0, "a.bin", 1] })],
    ["an entry in the old form", { "a.bin": { sha256: SHA, bytes: 3, source: "s" } }],
  ] as const) {
    writeFileSync(lock, JSON.stringify(contents))
    assert.throws(() => readLock(lock), v.ValiError, label)
  }
  for (const [label, contents, what] of [
    ["a source out of range", file({ "a.bin": [SHA64, 3, 1] }), /source 1 of 1/],
    ["a tag out of range", file({ "a.bin": [SHA64, 3, 0, 1] }), /tag 1 of 1/],
    [
      "a step out of range",
      file({ "a.bin": [SHA64, 3, 0] }, { sources: [[0, 1]] }),
      /segment 1 of 1/,
    ],
  ] as const) {
    writeFileSync(lock, JSON.stringify(contents))
    assert.throws(() => readLock(lock), what, label)
  }
})

test("an asset is named after the file's path, / as .", () => {
  assert.equal(assetName("rt/ctr/23D11_AED.shp.gz"), "rt.ctr.23D11_AED.shp.gz")
  assert.deepEqual(splitAsset("raw-20261030-2/rt.dtm.bin"), {
    tag: "raw-20261030-2",
    name: "rt.dtm.bin",
  })
})

test("rawFiles lists every file by its path under data/raw, skipping dotfiles and dot-folders", () => {
  const { raw } = scratch({
    "rt/ctr/b.shp.gz": "b",
    "rt/ctr/a.shp.gz": "a",
    "lunigiana.osm.gz": "o",
    ".DS_Store": "x",
    "rt/.DS_Store": "x",
    ".fetch-1/rt.dtm.bin": "x",
  })
  assert.deepEqual(rawFiles(raw), ["lunigiana.osm.gz", "rt/ctr/a.shp.gz", "rt/ctr/b.shp.gz"])
  assert.deepEqual(rawFiles(join(raw, "missing")), [])
})

test("recordSource records a file's digest and source, unless the lock holds its bytes already", () => {
  const { raw, lock } = scratch({ "rt/dtm.bin": "old", "lunigiana.osm.gz": "osm" })
  const pin = (text: string) => ({
    ...digestOf(Buffer.from(text)),
    asset: "raw-20261029/x",
    source: "before",
  })
  writeLock({ "rt/dtm.bin": pin("old"), "lunigiana.osm.gz": pin("osm") }, lock)

  // Fetched again, the same bytes: the pin and its source stay.
  recordSource(join(raw, "lunigiana.osm.gz"), "after", raw, lock)
  assert.deepEqual(readLock(lock)["lunigiana.osm.gz"], pin("osm"))

  // New bytes: fetched, for pin-raw, with the digest of what the tool wrote.
  writeFileSync(join(raw, "rt/dtm.bin"), "new")
  recordSource(join(raw, "rt/dtm.bin"), "after", raw, lock)
  const fetched = { ...digestOf(Buffer.from("new")), source: "after" }
  assert.deepEqual(readLock(lock)["rt/dtm.bin"], fetched)
  // The same bytes again (a second run, or fetch-rt finding the file unchanged): the entry stays.
  recordSource(join(raw, "rt/dtm.bin"), "later", raw, lock)
  assert.deepEqual(readLock(lock)["rt/dtm.bin"], fetched)

  // A new file.
  mkdirSync(join(raw, "cesena"))
  writeFileSync(join(raw, "cesena/dtm.tif"), "tif")
  recordSource(join(raw, "cesena/dtm.tif"), "wcs", raw, lock)
  assert.deepEqual(readLock(lock)["cesena/dtm.tif"], {
    ...digestOf(Buffer.from("tif")),
    source: "wcs",
  })

  assert.throws(
    () => recordSource(join(raw, "../elsewhere.bin"), "s", raw, lock),
    /not a raw input/,
  )
})

test("writeRaw leaves a file that unpacks to the same bytes alone, rewrites one that does not, and records both", () => {
  const { raw, lock } = scratch()
  const file = join(raw, "lig/x/uds.json.gz"),
    json = Buffer.from('{"crs":"EPSG:25832"}')
  writeRaw(file, json, "first", undefined, undefined, raw, lock)
  const fetched = { ...digestOf(readFileSync(file)), source: "first" }
  assert.deepEqual(readLock(lock)["lig/x/uds.json.gz"], fetched)
  // Packed by another zlib (another level): the same bytes unpacked, so the file stays as it is.
  writeFileSync(file, gzipSync(json, { level: 1 }))
  const other = readFileSync(file)
  writeRaw(file, json, "second", undefined, undefined, raw, lock)
  assert.deepEqual(readFileSync(file), other)
  // Other bytes: written, and the lock records them.
  writeRaw(file, Buffer.from("{}"), "third", undefined, undefined, raw, lock)
  assert.deepEqual(readLock(lock)["lig/x/uds.json.gz"], {
    ...digestOf(readFileSync(file)),
    source: "third",
  })
})

test("dropRaw deletes an input and its lock entry, and refuses a file outside data/raw", () => {
  const { raw, lock } = scratch({ "lig/x/dtm/-8_-5.tif": "crop", "lig/x/dtm/-7_-5.tif": "kept" })
  for (const name of ["-8_-5.tif", "-7_-5.tif"])
    recordSource(join(raw, "lig/x/dtm", name), "wcs", raw, lock)
  dropRaw(join(raw, "lig/x/dtm/-8_-5.tif"), raw, lock)
  assert.ok(!existsSync(join(raw, "lig/x/dtm/-8_-5.tif")))
  assert.deepEqual(Object.keys(readLock(lock)), ["lig/x/dtm/-7_-5.tif"])
  assert.throws(() => dropRaw(join(raw, "../raw.lock.json"), raw, lock), /not a raw input/)
})

test("data/raw and the built maps, the test regions' too, are ignored by git, and no tracked file is over 1 MB", () => {
  // Issue #6: each rebuilt input or map put a whole new copy of its deflated bytes into the pack.
  // check-ignore exits 0 when any path it is given is ignored, so each is asked alone.
  for (const path of [
    "data/raw/rt/dtm.bin",
    "src/sim/map/monzone.bin",
    "src/sim/map/cesena/0_0.bin",
    "test-maps/lunigiana-l.bin",
    "test-maps/lunigiana-3x/0_0.bin",
  ])
    execFileSync("git", ["check-ignore", "--quiet", "--no-index", path], { cwd: ROOT })
  const big = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" })
    .split("\0")
    .filter((path) => path !== "")
    .filter(
      (path) => (statSync(join(ROOT, path), { throwIfNoEntry: false })?.size ?? 0) > 1_000_000,
    )
  assert.deepEqual(big, [])
})
