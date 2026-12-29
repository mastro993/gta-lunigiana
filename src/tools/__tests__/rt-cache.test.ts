import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

// A temporary directory with nothing in it, as on a new machine: the module reads where it is as it loads.
const temp = mkdtempSync(join(tmpdir(), "rt-cache-temp-"))
process.env["TMPDIR"] = temp
const { fetchZip } = await import("../rt-cache.ts")

// Regression: macOS purged the 10 m DTM's grid from its extracted folder but kept its licence, and
// fetch-rt took the folder for whole, so it found no grid.
test("fetchZip extracts an archive on a machine that never did, and again when the OS purged some of its folder's files", async (t) => {
  const store = mkdtempSync(join(tmpdir(), "rt-cache-store-")),
    cache = join(store, "archives"),
    name = `rt-cache-test-${process.pid}`,
    src = mkdtempSync(join(tmpdir(), "rt-cache-src-"))
  process.env["GTA_LUNIGIANA_STORE"] = store
  mkdirSync(cache, { recursive: true })
  t.after(() => {
    rmSync(src, { recursive: true })
    rmSync(store, { recursive: true })
    rmSync(temp, { recursive: true })
  })
  writeFileSync(join(src, "licence.pdf"), "licence")
  writeFileSync(join(src, "grid.asc"), "ncols 1")
  execFileSync("zip", [
    "-q",
    "-j",
    join(cache, `${name}.zip`),
    join(src, "licence.pdf"),
    join(src, "grid.asc"),
  ])
  // The URL is never asked for: the archive is already in the cache.
  const url = `https://example.invalid/${name}.zip`
  const dir = await fetchZip(url)
  assert.equal(readFileSync(join(dir, "grid.asc"), "utf8"), "ncols 1")
  rmSync(join(dir, "grid.asc"))
  assert.equal(await fetchZip(url), dir)
  assert.equal(readFileSync(join(dir, "grid.asc"), "utf8"), "ncols 1")
})
