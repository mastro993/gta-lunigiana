import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"

import { fetchRaw, holdsRaw, planFetch } from "../fetch-raw.ts"
import { type Digest, digestOf } from "../file-digest.ts"
import { assetName, type Lock, rawFiles, REPO } from "../raw-lock.ts"

/** The pin of `text` as file `path` in release `tag`. */
const pin = (path: string, text: string, tag = "raw-20261030") => ({
  ...digestOf(Buffer.from(text)),
  asset: `${tag}/${assetName(path)}`,
  source: `https://example.org/${path}`,
})

/** What a fetch tool records for `text` from `source`. */
const fetched = (text: string, source = "s") => ({ ...digestOf(Buffer.from(text)), source })

const dirs: Array<string> = []
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

/** A data/raw holding `files` (path → text). */
const rawWith = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "fetch-raw-")),
    raw = join(dir, "raw")
  dirs.push(dir)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(raw, path, ".."), { recursive: true })
    writeFileSync(join(raw, path), text)
  }
  return raw
}

/** An empty store. */
const tempStore = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "store-"))
  dirs.push(dir)
  return dir
}

/** The text of every file in `raw` by path. */
const contents = (raw: string) =>
  Object.fromEntries(rawFiles(raw).map((path) => [path, readFileSync(join(raw, path), "utf8")]))

/**
 * Release assets as their URLs serve them, `REPO`'s `releases` (tag → asset name → text) and other
 * repositories' `forks` (repository → tag → asset name → text): `get`, and the assets it was asked
 * for, `<repo>/<tag>/<name>` with `REPO` left out.
 */
const served = (
  releases: Record<string, Record<string, string>>,
  forks: Record<string, Record<string, Record<string, string>>> = {},
) => {
  const asked: Array<string> = []
  const get = (url: string): Promise<Buffer | undefined> => {
    const [, repo, tag, name] =
      /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/([^/]+)$/.exec(url)!
    asked.push(repo === REPO ? `${tag}/${name}` : `${repo}/${tag}/${name}`)
    const text = (repo === REPO ? releases : forks[repo!])?.[tag!]?.[name!]
    return Promise.resolve(text === undefined ? undefined : Buffer.from(text))
  }
  return { get, asked }
}

const quiet = () => undefined

test("planFetch downloads what is missing or differs, keeps what matches, and sorts out the rest", () => {
  const lock: Lock = {
    "same.bin": pin("same.bin", "same"),
    "gone.bin": pin("gone.bin", "gone"),
    "stale.bin": pin("stale.bin", "new"),
    "fetched.bin": fetched("fetched"),
    "refetched.bin": fetched("what the tool wrote"),
    "lost.bin": fetched("lost"),
  }
  const local = new Map<string, Digest>([
    ["same.bin", digestOf(Buffer.from("same"))],
    ["stale.bin", digestOf(Buffer.from("old"))],
    ["fetched.bin", digestOf(Buffer.from("fetched"))],
    ["refetched.bin", digestOf(Buffer.from("an older file put back"))],
    ["extra.bin", digestOf(Buffer.from("extra"))],
  ])
  assert.deepEqual(planFetch(lock, local), {
    download: ["gone.bin", "stale.bin"],
    replace: ["stale.bin"],
    fetched: ["fetched.bin"],
    lost: ["refetched.bin", "lost.bin"],
    extra: ["extra.bin"],
  })
})

test("holdsRaw is false once a file the lock lists is missing or holds other bytes, as when one is edited during a build", () => {
  const lock: Lock = { "osm.gz": pin("osm.gz", "osm"), "dtm.bin": fetched("dtm") }
  assert.equal(
    holdsRaw(lock, rawWith({ "osm.gz": "osm", "dtm.bin": "dtm", "notes.txt": "" })),
    true,
  )
  assert.equal(holdsRaw(lock, rawWith({ "osm.gz": "edited", "dtm.bin": "dtm" })), false)
  assert.equal(holdsRaw(lock, rawWith({ "osm.gz": "osm", "dtm.bin": "edited" })), false)
  assert.equal(holdsRaw(lock, rawWith({ "dtm.bin": "dtm" })), false)
})

test("fetchRaw downloads the missing and different files, then nothing on a second run", async () => {
  const lock: Lock = {
    "lunigiana.osm.gz": pin("lunigiana.osm.gz", "osm"),
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "rt/ctr/23D11_AED.shp.gz": pin("rt/ctr/23D11_AED.shp.gz", "aed", "raw-20261031"),
  }
  const raw = rawWith({ "lunigiana.osm.gz": "osm", "rt/dtm.bin": "an older dtm" })
  const { get, asked } = served({
    "raw-20261030": { "lunigiana.osm.gz": "osm", "rt.dtm.bin": "dtm" },
    "raw-20261031": { "rt.ctr.23D11_AED.shp.gz": "aed" },
  })
  const lines: Array<string> = []
  const log = (line: string) => lines.push(line)
  await fetchRaw(lock, raw, { get, log })
  assert.deepEqual(contents(raw), {
    "lunigiana.osm.gz": "osm",
    "rt/ctr/23D11_AED.shp.gz": "aed",
    "rt/dtm.bin": "dtm",
  })
  assert.deepEqual(asked, ["raw-20261030/rt.dtm.bin", "raw-20261031/rt.ctr.23D11_AED.shp.gz"])
  assert.deepEqual(lines, [
    "fetched 2 of 3 files (0.0 MB; 2 downloaded, 0.0 MB, the rest from the store), replacing 1",
    "replaced: rt/dtm.bin",
  ])
  // The download folder inside data/raw is gone.
  assert.deepEqual(readdirSync(raw).sort(), ["lunigiana.osm.gz", "rt"])

  lines.length = 0
  await fetchRaw(lock, raw, { get, log })
  assert.equal(asked.length, 2)
  assert.deepEqual(lines, ["data/raw matches the lock: 3 files"])
})

test("what one checkout fetched, another takes from the store without a download", async () => {
  const lock: Lock = {
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "rt/ucs/lucido.json.gz": pin("rt/ucs/lucido.json.gz", "same bytes"),
    "rt/sedimi/lucido.json.gz": pin("rt/sedimi/lucido.json.gz", "same bytes"),
  }
  const store = tempStore(),
    { get, asked } = served({
      "raw-20261030": {
        "rt.dtm.bin": "dtm",
        "rt.ucs.lucido.json.gz": "same bytes",
        "rt.sedimi.lucido.json.gz": "same bytes",
      },
    })
  await fetchRaw(lock, rawWith({}), { store, get, log: quiet })
  // Two paths hold the same bytes: downloaded once.
  assert.equal(asked.length, 2)
  const next = rawWith({ "rt/dtm.bin": "stale" })
  await fetchRaw(lock, next, { store, get, log: quiet })
  assert.equal(asked.length, 2)
  assert.deepEqual(contents(next), {
    "rt/dtm.bin": "dtm",
    "rt/sedimi/lucido.json.gz": "same bytes",
    "rt/ucs/lucido.json.gz": "same bytes",
  })
  // The files are the checkout's own: writing one leaves the store's bytes.
  writeFileSync(join(next, "rt/dtm.bin"), "edited in place")
  const third = rawWith({})
  await fetchRaw(lock, third, { store, get, log: quiet })
  assert.equal(asked.length, 2)
  assert.equal(contents(third)["rt/dtm.bin"], "dtm")
})

test("a checkout that already holds its files fills the store, but never with a file the lock does not pin", async () => {
  const lock: Lock = {
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "rt/ucs.json.gz": fetched("not pinned yet"),
  }
  const store = tempStore(),
    { get } = served({})
  await fetchRaw(
    lock,
    rawWith({ "rt/dtm.bin": "dtm", "rt/ucs.json.gz": "not pinned yet", "notes.txt": "mine" }),
    { store, get, log: quiet },
  )
  assert.deepEqual(readdirSync(join(store, "raw")), [digestOf(Buffer.from("dtm")).sha256])
})

test("a store entry whose bytes went bad is dropped and downloaded again", async () => {
  const lock: Lock = { "rt/dtm.bin": pin("rt/dtm.bin", "dtm") }
  const store = tempStore(),
    entry = join(store, "raw", digestOf(Buffer.from("dtm")).sha256),
    { get, asked } = served({ "raw-20261030": { "rt.dtm.bin": "dtm" } })
  mkdirSync(join(store, "raw"), { recursive: true })
  writeFileSync(entry, "bad")
  const raw = rawWith({})
  await fetchRaw(lock, raw, { store, get, log: quiet })
  assert.equal(asked.length, 1)
  assert.deepEqual(contents(raw), { "rt/dtm.bin": "dtm" })
  assert.equal(readFileSync(entry, "utf8"), "dtm")
})

test("a pinned file moved since keeps its asset: fetchRaw downloads it by the asset's name to its new path", async () => {
  // data/raw/lunigiana.osm.gz became data/raw/osm/lucido.osm.gz with no new upload.
  const lock: Lock = {
    "osm/lucido.osm.gz": { ...pin("lunigiana.osm.gz", "osm"), source: "osm" },
  }
  const raw = rawWith({ "lunigiana.osm.gz": "osm" })
  const { get } = served({ "raw-20261030": { "lunigiana.osm.gz": "osm" } })
  const lines: Array<string> = []
  await fetchRaw(lock, raw, { get, log: (line) => lines.push(line) })
  // The file at its old path is no longer listed: reported and left alone.
  assert.deepEqual(contents(raw), { "lunigiana.osm.gz": "osm", "osm/lucido.osm.gz": "osm" })
  assert.equal(lines[0], "not in the lock, left as it is (the build may read it): lunigiana.osm.gz")
})

test("a pin to a fork comes from the fork until this repository holds it, then from here", async () => {
  const fork = "contributor/gta-lunigiana",
    asset = "raw-20261208/cesena.dtm.tif"
  const lock: Lock = {
    "cesena/dtm.tif": { ...pin("cesena/dtm.tif", "dtm", "raw-20261208"), from: fork },
  }
  const theirs = { [fork]: { "raw-20261208": { "cesena.dtm.tif": "dtm" } } }
  const cases: ReadonlyArray<readonly [Record<string, Record<string, string>>, Array<string>]> = [
    [{}, [asset, `${fork}/${asset}`]],
    [{ "raw-20261208": { "cesena.dtm.tif": "dtm" } }, [asset]],
    // Other bytes under its name in this repository (a clash, or an upload cut short): the fork's.
    [{ "raw-20261208": { "cesena.dtm.tif": "other bytes" } }, [asset, `${fork}/${asset}`]],
  ]
  for (const [ours, from] of cases) {
    const { get, asked } = served(ours, theirs),
      raw = rawWith({})
    await fetchRaw(lock, raw, { get, log: quiet })
    assert.deepEqual(asked, from)
    assert.deepEqual(contents(raw), { "cesena/dtm.tif": "dtm" })
  }
})

test("a download whose bytes differ from the lock fails loudly, leaving data/raw as it was", async () => {
  const lock: Lock = {
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "rt/ucs.json.gz": pin("rt/ucs.json.gz", "ucs"),
  }
  const raw = rawWith({ "rt/dtm.bin": "an older dtm" })
  const { get } = served({
    "raw-20261030": { "rt.dtm.bin": "dtm", "rt.ucs.json.gz": "tampered" },
  })
  await assert.rejects(
    fetchRaw(lock, raw, { get, log: quiet }),
    /1 of 2 downloads do not match data\/raw\.lock\.json; data\/raw is unchanged\nrt\/ucs\.json\.gz: raw-20261030\/rt\.ucs\.json\.gz is 8 bytes with SHA-256 [\da-f]{64}; the lock pins 3 bytes/,
  )
  assert.deepEqual(contents(raw), { "rt/dtm.bin": "an older dtm" })
  assert.deepEqual(readdirSync(raw), ["rt"])
})

test("an asset the release lacks fails the run", async () => {
  const lock: Lock = { "rt/dtm.bin": pin("rt/dtm.bin", "dtm") }
  const raw = rawWith({})
  await assert.rejects(
    fetchRaw(lock, raw, { get: served({}).get, log: quiet }),
    /rt\/dtm\.bin: raw-20261030\/rt\.dtm\.bin is not there/,
  )
  assert.deepEqual(contents(raw), {})
})

test("a fetched file fails the run when data/raw no longer holds its bytes, before any download", async () => {
  const lock: Lock = { "rt/dtm.bin": pin("rt/dtm.bin", "dtm"), "rt/ucs.json.gz": fetched("ucs") }
  const { get, asked } = served({ "raw-20261030": { "rt.dtm.bin": "dtm" } })
  await assert.rejects(
    fetchRaw(lock, rawWith({}), { get, log: quiet }),
    /no longer holds the bytes the lock records: fetch them again with their tool and run pnpm pin-raw\nrt\/ucs\.json\.gz$/,
  )
  assert.equal(asked.length, 0)
})

test("fetched and unlisted files are reported and left alone", async () => {
  const lock: Lock = {
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "rt/ucs.json.gz": fetched("new ucs"),
  }
  const raw = rawWith({ "rt/dtm.bin": "dtm", "rt/ucs.json.gz": "new ucs", "notes.txt": "mine" })
  const lines: Array<string> = []
  await fetchRaw(lock, raw, { get: served({}).get, log: (line) => lines.push(line) })
  assert.deepEqual(lines, [
    "not in the lock, left as it is (the build may read it): notes.txt",
    "fetched, not pinned yet (pnpm pin-raw): rt/ucs.json.gz",
    "data/raw matches the lock: 1 files",
  ])
  assert.equal(contents(raw)["rt/ucs.json.gz"], "new ucs")
})

test("--prune deletes the files the lock does not list, after the lost check and before any download", async () => {
  const lock: Lock = {
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "osm/a.osm.gz": pin("osm/a.osm.gz", "a"),
  }
  const raw = rawWith({ "rt/dtm.bin": "dtm", "rt/old.bin": "stale", "osm/gone.osm.gz": "gone" })
  const { get } = served({ "raw-20261030": { "osm.a.osm.gz": "a" } })
  const lines: Array<string> = []
  await fetchRaw(lock, raw, { get, log: (line) => lines.push(line), prune: true })
  assert.deepEqual(contents(raw), { "rt/dtm.bin": "dtm", "osm/a.osm.gz": "a" })
  assert.deepEqual(lines.slice(0, 2), [
    "not in the lock, deleted (--prune): osm/gone.osm.gz",
    "not in the lock, deleted (--prune): rt/old.bin",
  ])
  const lost: Lock = { ...lock, "rt/ucs.json.gz": fetched("ucs") }
  const kept = rawWith({ "rt/old.bin": "stale" })
  await assert.rejects(fetchRaw(lost, kept, { get, log: quiet, prune: true }), /no longer holds/)
  assert.deepEqual(contents(kept), { "rt/old.bin": "stale" })
})

test("a download that fails fails the run, data/raw unchanged", async () => {
  const lock: Lock = { "a.bin": pin("a.bin", "first file"), "b.bin": pin("b.bin", "second file") }
  const raw = rawWith({})
  await assert.rejects(
    fetchRaw(lock, raw, {
      get: () => Promise.reject(new Error("connection reset by peer")),
      log: quiet,
    }),
    /connection reset by peer/,
  )
  assert.deepEqual(contents(raw), {})
  assert.deepEqual(readdirSync(raw), [])
})
