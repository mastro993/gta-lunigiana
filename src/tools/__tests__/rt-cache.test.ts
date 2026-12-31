import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { crc32 } from "node:zlib"

// A temporary directory with nothing in it, as on a new machine: the module reads where it is as it loads.
const temp = mkdtempSync(join(tmpdir(), "rt-cache-temp-"))
process.env["TMPDIR"] = temp
const { fetchZip } = await import("../rt-cache.ts")

/**
 * A zip archive of `files` (name → text), stored whole, dated 1980-01-01: made here, as Windows
 * comes with no `zip` program to make one.
 */
const zipOf = (files: Record<string, string>): Buffer => {
  const entries = Object.entries(files),
    records: Array<Buffer> = [],
    directory: Array<Buffer> = []
  for (const [name, text] of entries) {
    const data = Buffer.from(text),
      path = Buffer.from(name),
      at = records.reduce((n, b) => n + b.length, 0),
      local = Buffer.alloc(30),
      central = Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(10, 4) // version 1.0, enough to extract it
    local.writeUInt16LE(0x21, 12)
    local.writeUInt32LE(crc32(data), 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(path.length, 26)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(10, 6)
    central.writeUInt16LE(0x21, 14)
    central.writeUInt32LE(crc32(data), 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(path.length, 28)
    central.writeUInt32LE(at, 42)
    records.push(local, path, data)
    directory.push(central, path)
  }
  const start = records.reduce((n, b) => n + b.length, 0),
    size = directory.reduce((n, b) => n + b.length, 0),
    end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(size, 12)
  end.writeUInt32LE(start, 16)
  return Buffer.concat([...records, ...directory, end])
}

// Regression: macOS purged the 10 m DTM's grid from its extracted folder but kept its licence, and
// fetch-rt took the folder for whole, so it found no grid.
test("fetchZip extracts an archive on a machine that never did, and again when the OS purged some of its folder's files", async (t) => {
  const store = mkdtempSync(join(tmpdir(), "rt-cache-store-")),
    cache = join(store, "archives"),
    name = `rt-cache-test-${process.pid}`
  process.env["GTA_LUNIGIANA_STORE"] = store
  mkdirSync(cache, { recursive: true })
  t.after(() => {
    rmSync(store, { recursive: true })
    rmSync(temp, { recursive: true })
  })
  writeFileSync(
    join(cache, `${name}.zip`),
    zipOf({ "licence.pdf": "licence", "grid.asc": "ncols 1" }),
  )
  // The URL is never asked for: the archive is already in the cache.
  const url = `https://example.invalid/${name}.zip`
  const dir = await fetchZip(url)
  assert.equal(readFileSync(join(dir, "grid.asc"), "utf8"), "ncols 1")
  rmSync(join(dir, "grid.asc"))
  assert.equal(await fetchZip(url), dir)
  assert.equal(readFileSync(join(dir, "grid.asc"), "utf8"), "ncols 1")
})
