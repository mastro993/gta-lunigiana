import assert from "node:assert/strict"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"

import { FETCH_WAITS, fetchRaw, planFetch } from "../fetch-raw.ts"
import { assetName, type Digest, digestOf, type Lock, rawFiles, REPO } from "../raw-lock.ts"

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

/** The text of every file in `raw` by path. */
const contents = (raw: string) =>
  Object.fromEntries(rawFiles(raw).map((path) => [path, readFileSync(join(raw, path), "utf8")]))

/**
 * A fake GitHub CLI serving `REPO`'s `releases` (tag → asset name → text) and, under `forks`, other
 * repositories' (repository → tag → asset name → text) to `release download <tag> --repo <repo>
 * --dir <dir> --pattern <name>… --skip-existing`, recording every download and each file it wrote,
 * and answering `REPO`'s `release list` and `release view`. Download k writes `cuts[k]` whole new
 * files, then half of the next, and fails as a connection reset does (none cut past `cuts`).
 */
const fakeGh = (
  releases: Record<string, Record<string, string>>,
  forks: Record<string, Record<string, Record<string, string>>> = {},
  cuts: ReadonlyArray<number> = [],
) => {
  const calls: Array<ReadonlyArray<string>> = [],
    wrote: Array<Array<string>> = []
  const run = (args: ReadonlyArray<string>): string => {
    const [, verb, tag, , repo, , dir, ...rest] = args
    if (verb === "list" || verb === "view") assert.equal(args[args.indexOf("--repo") + 1], REPO)
    if (verb === "list") return Object.keys(releases).join("\n")
    if (verb === "view")
      return Object.entries(releases[tag!]!)
        .map(([name, text]) => {
          const { sha256, bytes } = digestOf(Buffer.from(text))
          return `${name} ${bytes} sha256:${sha256} uploaded\n`
        })
        .reduce((out, line) => out + line, "false\n")
    calls.push(args)
    assert.deepEqual(args.slice(0, 2), ["release", "download"])
    assert.equal(rest.at(-1), "--skip-existing")
    const served = repo === REPO ? releases : forks[repo!],
      written: Array<string> = []
    wrote.push(written)
    const cut = cuts[calls.length - 1]
    for (let i = 0; i < rest.length - 1; i += 2) {
      assert.equal(rest[i], "--pattern")
      const name = rest[i + 1]!,
        text = served?.[tag!]?.[name]
      if (text === undefined || existsSync(join(dir!, name))) continue
      if (written.length === cut) {
        writeFileSync(join(dir!, name), text.slice(0, text.length >> 1))
        throw new Error("read: connection reset by peer")
      }
      writeFileSync(join(dir!, name), text)
      written.push(name)
    }
    return ""
  }
  return { run, calls, wrote }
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

test("fetchRaw downloads the missing and different files, release by release, then nothing on a second run", () => {
  const lock: Lock = {
    "lunigiana.osm.gz": pin("lunigiana.osm.gz", "osm"),
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "rt/ctr/23D11_AED.shp.gz": pin("rt/ctr/23D11_AED.shp.gz", "aed", "raw-20261031"),
  }
  const raw = rawWith({ "lunigiana.osm.gz": "osm", "rt/dtm.bin": "an older dtm" })
  const gh = fakeGh({
    "raw-20261030": { "lunigiana.osm.gz": "osm", "rt.dtm.bin": "dtm" },
    "raw-20261031": { "rt.ctr.23D11_AED.shp.gz": "aed" },
  })
  const lines: Array<string> = []
  fetchRaw(lock, raw, gh.run, (line) => lines.push(line))
  assert.deepEqual(contents(raw), {
    "lunigiana.osm.gz": "osm",
    "rt/ctr/23D11_AED.shp.gz": "aed",
    "rt/dtm.bin": "dtm",
  })
  assert.deepEqual(
    gh.calls.map((args) => [args[2], args.filter((_, i) => i > 7 && i % 2 === 0)]),
    [
      ["raw-20261030", ["rt.dtm.bin"]],
      ["raw-20261031", ["rt.ctr.23D11_AED.shp.gz"]],
    ],
  )
  assert.deepEqual(lines, ["downloaded 2 of 3 files (0.0 MB), replacing 1", "replaced: rt/dtm.bin"])
  // The download folder inside data/raw is gone.
  assert.deepEqual(readdirSync(raw).sort(), ["lunigiana.osm.gz", "rt"])

  lines.length = 0
  fetchRaw(lock, raw, gh.run, (line) => lines.push(line))
  assert.equal(gh.calls.length, 2)
  assert.deepEqual(lines, ["data/raw matches the lock: 3 files"])
})

test("a pinned file moved since keeps its asset: fetchRaw downloads it by the asset's name to its new path", () => {
  // data/raw/lunigiana.osm.gz became data/raw/osm/lucido.osm.gz with no new upload.
  const lock: Lock = {
    "osm/lucido.osm.gz": { ...pin("lunigiana.osm.gz", "osm"), source: "osm" },
  }
  const raw = rawWith({ "lunigiana.osm.gz": "osm" })
  const gh = fakeGh({ "raw-20261030": { "lunigiana.osm.gz": "osm" } })
  const lines: Array<string> = []
  fetchRaw(lock, raw, gh.run, (line) => lines.push(line))
  // The file at its old path is no longer listed: reported and left alone.
  assert.deepEqual(contents(raw), { "lunigiana.osm.gz": "osm", "osm/lucido.osm.gz": "osm" })
  assert.deepEqual(lines, [
    "not in the lock, left as it is (the build may read it): lunigiana.osm.gz",
    "downloaded 1 of 1 files (0.0 MB), replacing 0",
  ])
})

test("a pin to a fork comes from the fork until this repository holds it, then from here", () => {
  const fork = "contributor/gta-lunigiana"
  const lock: Lock = {
    "cesena/dtm.tif": { ...pin("cesena/dtm.tif", "dtm", "raw-20261208"), from: fork },
  }
  const theirs = { [fork]: { "raw-20261208": { "cesena.dtm.tif": "dtm" } } }
  const unmirrored = fakeGh({ "raw-20261030": {} }, theirs)
  fetchRaw(lock, rawWith({}), unmirrored.run, quiet)
  assert.deepEqual(
    unmirrored.calls.map((args) => args[4]),
    [fork],
  )
  const mirrored = fakeGh({ "raw-20261208": { "cesena.dtm.tif": "dtm" } }, theirs)
  const raw = rawWith({})
  fetchRaw(lock, raw, mirrored.run, quiet)
  assert.deepEqual(
    mirrored.calls.map((args) => args[4]),
    [REPO],
  )
  assert.deepEqual(contents(raw), { "cesena/dtm.tif": "dtm" })
  // Other bytes under its name in this repository (a clash, or an upload cut short): the fork's.
  const clash = fakeGh({ "raw-20261208": { "cesena.dtm.tif": "other bytes" } }, theirs)
  fetchRaw(lock, rawWith({}), clash.run, quiet)
  assert.deepEqual(
    clash.calls.map((args) => args[4]),
    [fork],
  )
})

test("a download whose bytes differ from the lock fails loudly, leaving data/raw as it was", () => {
  const lock: Lock = {
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "rt/ucs.json.gz": pin("rt/ucs.json.gz", "ucs"),
  }
  const raw = rawWith({ "rt/dtm.bin": "an older dtm" })
  const gh = fakeGh({ "raw-20261030": { "rt.dtm.bin": "dtm", "rt.ucs.json.gz": "tampered" } })
  assert.throws(
    () => fetchRaw(lock, raw, gh.run, quiet),
    /1 of 2 downloads do not match data\/raw\.lock\.json; data\/raw is unchanged\nrt\/ucs\.json\.gz: raw-20261030\/rt\.ucs\.json\.gz is 8 bytes with SHA-256 [\da-f]{64}; the lock pins 3 bytes/,
  )
  assert.deepEqual(contents(raw), { "rt/dtm.bin": "an older dtm" })
  assert.deepEqual(readdirSync(raw), ["rt"])
})

test("an asset the release lacks fails the run", () => {
  const lock: Lock = { "rt/dtm.bin": pin("rt/dtm.bin", "dtm") }
  const raw = rawWith({})
  assert.throws(
    () => fetchRaw(lock, raw, fakeGh({}).run, quiet),
    /rt\/dtm\.bin: raw-20261030\/rt\.dtm\.bin was not downloaded/,
  )
  assert.deepEqual(contents(raw), {})
})

test("a fetched file fails the run when data/raw no longer holds its bytes, before any download", () => {
  const lock: Lock = { "rt/dtm.bin": pin("rt/dtm.bin", "dtm"), "rt/ucs.json.gz": fetched("ucs") }
  const gh = fakeGh({ "raw-20261030": { "rt.dtm.bin": "dtm" } })
  assert.throws(
    () => fetchRaw(lock, rawWith({}), gh.run, quiet),
    /no longer holds the bytes the lock records: fetch them again with their tool and run pnpm pin-raw\nrt\/ucs\.json\.gz$/,
  )
  assert.equal(gh.calls.length, 0)
})

test("fetched and unlisted files are reported and left alone", () => {
  const lock: Lock = {
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "rt/ucs.json.gz": fetched("new ucs"),
  }
  const raw = rawWith({ "rt/dtm.bin": "dtm", "rt/ucs.json.gz": "new ucs", "notes.txt": "mine" })
  const lines: Array<string> = []
  fetchRaw(lock, raw, fakeGh({}).run, (line) => lines.push(line))
  assert.deepEqual(lines, [
    "not in the lock, left as it is (the build may read it): notes.txt",
    "fetched, not pinned yet (pnpm pin-raw): rt/ucs.json.gz",
    "data/raw matches the lock: 1 files",
  ])
  assert.equal(contents(raw)["rt/ucs.json.gz"], "new ucs")
})

test("--prune deletes the files the lock does not list, after the lost check and before any download", () => {
  const lock: Lock = {
    "rt/dtm.bin": pin("rt/dtm.bin", "dtm"),
    "osm/a.osm.gz": pin("osm/a.osm.gz", "a"),
  }
  const raw = rawWith({ "rt/dtm.bin": "dtm", "rt/old.bin": "stale", "osm/gone.osm.gz": "gone" })
  const gh = fakeGh({ "raw-20261030": { "osm.a.osm.gz": "a" } })
  const lines: Array<string> = []
  fetchRaw(lock, raw, gh.run, (line) => lines.push(line), { prune: true })
  assert.deepEqual(contents(raw), { "rt/dtm.bin": "dtm", "osm/a.osm.gz": "a" })
  assert.deepEqual(lines.slice(0, 2), [
    "not in the lock, deleted (--prune): osm/gone.osm.gz",
    "not in the lock, deleted (--prune): rt/old.bin",
  ])
  const lost: Lock = { ...lock, "rt/ucs.json.gz": fetched("ucs") }
  const kept = rawWith({ "rt/old.bin": "stale" })
  assert.throws(() => fetchRaw(lost, kept, gh.run, quiet, { prune: true }), /no longer holds/)
  assert.deepEqual(contents(kept), { "rt/old.bin": "stale" })
})

test("a download cut short goes again after each wait, keeping the files that check and fetching the rest", () => {
  const lock: Lock = {
    "a.bin": pin("a.bin", "first file"),
    "b.bin": pin("b.bin", "second file"),
    "c.bin": pin("c.bin", "third file"),
  }
  const gh = fakeGh(
    { "raw-20261030": { "a.bin": "first file", "b.bin": "second file", "c.bin": "third file" } },
    {},
    [1],
  )
  const raw = rawWith({}),
    waits: Array<number> = []
  fetchRaw(lock, raw, gh.run, quiet, { wait: (ms) => waits.push(ms) })
  assert.deepEqual(contents(raw), {
    "a.bin": "first file",
    "b.bin": "second file",
    "c.bin": "third file",
  })
  assert.deepEqual(waits, FETCH_WAITS.slice(0, 1))
  assert.deepEqual(gh.wrote, [["a.bin"], ["b.bin", "c.bin"]])
})

test("a download that keeps failing fails the run after the last wait, data/raw unchanged", () => {
  const lock: Lock = { "a.bin": pin("a.bin", "first file"), "b.bin": pin("b.bin", "second file") }
  const gh = fakeGh(
    { "raw-20261030": { "a.bin": "first file", "b.bin": "second file" } },
    {},
    [0, 0, 0],
  )
  const raw = rawWith({}),
    waits: Array<number> = []
  assert.throws(
    () => fetchRaw(lock, raw, gh.run, quiet, { wait: (ms) => waits.push(ms) }),
    /connection reset by peer/,
  )
  assert.deepEqual(waits, FETCH_WAITS)
  assert.deepEqual(contents(raw), {})
})
