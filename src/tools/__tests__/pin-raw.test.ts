import assert from "node:assert/strict"
import { readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { after, test } from "node:test"

import { type Digest, digestOf } from "../file-digest.ts"
import {
  freeTags,
  NOTES,
  pinRaw,
  pinRepo,
  planPin,
  RETRY_WAITS,
  UPLOAD_BATCH,
  UPLOAD_PAUSE,
} from "../pin-raw.ts"
import { isPinned, type Lock, readLock, REPO } from "../raw-lock.ts"
import { dirs, fakeGh, fetched, quiet, scratch } from "./pin-fakes.ts"

after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const CREDITS = join(import.meta.dirname, "../../../CREDITS.md")
const pinOf = (text: string, asset: string, source: string) => ({
  ...digestOf(Buffer.from(text)),
  asset,
  source,
})

test("planPin uploads the files a fetch tool wrote, and names each disagreement with its remedy", () => {
  const lock: Lock = {
    "same.bin": pinOf("same", "raw-20261029/same.bin", "s"),
    "fetched.bin": fetched("fetched"),
    "refetched.bin": fetched("what the tool wrote"),
    "edited.bin": pinOf("before", "raw-20261029/edited.bin", "s"),
    "gone.bin": pinOf("gone", "raw-20261029/gone.bin", "s"),
    "fetchedgone.bin": fetched("fetchedgone"),
  }
  const local = new Map<string, Digest>(
    ["same", "fetched", "refetched", "edited", "stray"].map((name) => [
      `${name}.bin`,
      digestOf(Buffer.from(name)),
    ]),
  )
  const { upload, problems } = planPin(lock, local)
  assert.deepEqual(upload, ["fetched.bin"])
  assert.equal(problems.length, 5)
  // Fetched, then replaced (a fetch-raw on another branch's lock): the tool's bytes are gone.
  assert.match(
    problems[0]!,
    /^refetched\.bin: other bytes than its fetch tool wrote; fetch it again/,
  )
  assert.match(
    problems[1]!,
    /^edited\.bin: other bytes than pinned, and no fetch tool recorded them; .*pnpm fetch-raw/,
  )
  assert.match(problems[2]!, /^stray\.bin: no source recorded; write it with its fetch tool/)
  assert.match(
    problems[3]!,
    /^gone\.bin: in the lock but not in data\/raw; pnpm fetch-raw restores it/,
  )
  assert.match(problems[4]!, /^fetchedgone\.bin: fetched, then gone from data\/raw; fetch it again/)
})

test("freeTags takes the day's tag, then -2, -3…, skipping the taken ones", () => {
  assert.deepEqual(freeTags("20261030", new Set(), 1), ["raw-20261030"])
  assert.deepEqual(freeTags("20261030", new Set(["raw-20261030", "raw-20261030-3"]), 2), [
    "raw-20261030-2",
    "raw-20261030-4",
  ])
})

test("pinRaw uploads only the fetched files, under their flattened names, and pins them in the lock", () => {
  const before = pinOf("osm", "raw-20261029/lunigiana.osm.gz", "osm, fetched 2026-10-29")
  const { raw, lockPath } = scratch(
    { "lunigiana.osm.gz": "osm", "rt/ctr/23D11_AED.shp.gz": "aed", "rt/dtm.bin": "dtm" },
    {
      "lunigiana.osm.gz": before,
      "rt/ctr/23D11_AED.shp.gz": fetched("aed", "ctr url"),
      "rt/dtm.bin": fetched("dtm", "mosaic"),
    },
  )
  const gh = fakeGh(["raw-20261030"])
  pinRaw(raw, lockPath, gh.run, "20261030", REPO, quiet)
  assert.deepEqual(gh.created, [
    {
      repo: REPO,
      tag: "raw-20261030-2",
      assets: { "rt.ctr.23D11_AED.shp.gz": "aed", "rt.dtm.bin": "dtm" },
      flags: ["--title", "--notes", "--draft", "--prerelease", "--latest=false", "--repo"],
      published: true,
    },
  ])
  assert.deepEqual(readLock(lockPath), {
    "lunigiana.osm.gz": before,
    "rt/ctr/23D11_AED.shp.gz": pinOf("aed", "raw-20261030-2/rt.ctr.23D11_AED.shp.gz", "ctr url"),
    "rt/dtm.bin": pinOf("dtm", "raw-20261030-2/rt.dtm.bin", "mosaic"),
  })

  // Pinned, nothing is left to upload, and the lock stays as it is.
  const lock = readFileSync(lockPath, "utf8")
  pinRaw(raw, lockPath, gh.run, "20261031", REPO, quiet)
  assert.equal(gh.created.length, 1)
  assert.equal(readFileSync(lockPath, "utf8"), lock)
})

test("pinRaw uploads a release's files in batches, pausing between them, then publishes it", () => {
  const files = Object.fromEntries(
    Array.from({ length: UPLOAD_BATCH * 2 + 1 }, (_, i) => [`ctr/${i}.gz`, `${i}`]),
  )
  const { raw, lockPath } = scratch(
    files,
    Object.fromEntries(Object.entries(files).map(([path, text]) => [path, fetched(text)])),
  )
  const gh = fakeGh(),
    waits: Array<number> = []
  pinRaw(raw, lockPath, gh.run, "20261030", REPO, quiet, (ms) => waits.push(ms))
  // On 2026-12-08 one `gh release create` of 352 files met GitHub's secondary rate limit (HTTP 403)
  // four times running, at every attempt.
  assert.deepEqual(gh.uploads, [UPLOAD_BATCH, UPLOAD_BATCH, 1])
  assert.deepEqual(waits, [UPLOAD_PAUSE, UPLOAD_PAUSE])
  assert.equal(gh.created.length, 1)
  assert.equal(Object.keys(gh.created[0]!.assets).length, UPLOAD_BATCH * 2 + 1)
  assert.ok(gh.created[0]!.published)
  assert.ok(Object.values(readLock(lockPath)).every(isPinned))
})

test("a batch GitHub refuses is sent again after a wait; when it never goes, the draft is deleted and nothing pinned", () => {
  const lock = { "rt/dtm.bin": fetched("dtm", "mosaic") }
  const one = scratch({ "rt/dtm.bin": "dtm" }, lock)
  const twice = fakeGh([], [], 2),
    waits: Array<number> = []
  pinRaw(one.raw, one.lockPath, twice.run, "20261030", REPO, quiet, (ms) => waits.push(ms))
  assert.deepEqual(waits, RETRY_WAITS.slice(0, 2))
  assert.ok(twice.created[0]!.published)
  assert.ok(isPinned(readLock(one.lockPath)["rt/dtm.bin"]!))

  const other = scratch({ "rt/dtm.bin": "dtm" }, lock)
  const never = fakeGh([], [], Infinity)
  assert.throws(
    () => pinRaw(other.raw, other.lockPath, never.run, "20261030", REPO, quiet, () => {}),
    /secondary rate limit/,
  )
  assert.deepEqual(never.created, [])
  assert.deepEqual(readLock(other.lockPath), lock)
})

test("pinRaw uploads nothing while data/raw and the lock disagree", () => {
  const { raw, lockPath } = scratch(
    { "rt/dtm.bin": "dtm", "stray.bin": "x" },
    { "rt/dtm.bin": fetched("dtm", "mosaic") },
  )
  const gh = fakeGh()
  assert.throws(
    () => pinRaw(raw, lockPath, gh.run, "20261030", REPO, quiet),
    /disagree; nothing uploaded\nstray\.bin: no source recorded/,
  )
  assert.deepEqual(gh.created, [])
  assert.deepEqual(readLock(lockPath), { "rt/dtm.bin": fetched("dtm", "mosaic") })
})

test("two files that flatten to one asset name are refused", () => {
  const { raw, lockPath } = scratch(
    { "a/b.gz": "1", "a.b.gz": "2" },
    { "a/b.gz": fetched("1"), "a.b.gz": fetched("2") },
  )
  assert.throws(
    () => pinRaw(raw, lockPath, fakeGh().run, "20261030", REPO, quiet),
    /a\.b\.gz and a\/b\.gz are both asset a\.b\.gz/,
  )
})

test("the release notes credit every source as CREDITS.md does, with its licence", () => {
  // CC BY asks for the licence's URI and a note that the material was changed; the ODbL for its name.
  for (const text of [
    "© OpenStreetMap contributors",
    "Open Database License (ODbL) 1.0",
    "Fonte dei dati: Regione Toscana – Rilievi LIDAR",
    "Carta Tecnica Regionale 1:2000 (2019 and 2009)",
    "Carta Tecnica Regionale 1:10 000 (2010)",
    "Database Topografico scala 1:2000",
    "https://creativecommons.org/licenses/by/4.0/",
    "https://creativecommons.org/licenses/by/3.0/it/",
    "DTM 5x5 - ultima edizione",
    "Uso del suolo - 2023 - Coperture vettoriali di dettaglio - ultima edizione",
    "Contiene dati di Regione Liguria – Geoportale (DB Geotopografico NC5, DTM ed. 2023, Uso del Suolo ed. 2025, Tipi Forestali ed. 2025 e 2010, Spiagge, P.T.A.M.C. - C01 Batimetrie), CC BY 4.0",
    "the Tipi Forestali della Regione Liguria sc. 1:10000 - ed. 2025 and sc. 1:25000 - ed. 2010",
    "the Spiagge (2022) and the P.T.A.M.C. - C01 Batimetrie's isobaths (2023)",
    "DB Geotopografico National Core sc.1:5000 (NC5) - III Edizione 3D",
    "the LiDAR surveys' surface models of 2010–12",
    "Meta and World Resources Institude (WRI) - 2026. Version 2 High Resolution Canopy Height Maps (CHMv2). Source imagery for CHM © 2016 Vantor. Accessed 13 December 2026.",
    "The files are changed from their sources",
  ]) {
    assert.ok(NOTES.includes(text), text)
    assert.ok(text.startsWith("The files") || readFileSync(CREDITS, "utf8").includes(text), text)
  }
})

test("pinRaw to a fork takes a tag neither repository has and names the fork in each entry", () => {
  const fork = "contributor/gta-lunigiana"
  const { raw, lockPath } = scratch(
    { "rt/dtm.bin": "dtm" },
    { "rt/dtm.bin": fetched("dtm", "mosaic") },
  )
  const gh = fakeGh(["raw-20261030"], ["raw-20261030-2"])
  pinRaw(raw, lockPath, gh.run, "20261030", fork, quiet)
  assert.deepEqual(
    gh.created.map(({ repo, tag }) => [repo, tag]),
    [[fork, "raw-20261030-3"]],
  )
  assert.deepEqual(readLock(lockPath), {
    "rt/dtm.bin": { ...pinOf("dtm", "raw-20261030-3/rt.dtm.bin", "mosaic"), from: fork },
  })
})

test("pinRepo pins to the repository when the account can publish it, else to the account's fork", () => {
  const answers =
    (push: boolean, parent: string | undefined) =>
    (args: ReadonlyArray<string>): string => {
      if (args[1] === `repos/${REPO}`) return `${push}\n`
      if (args[1] === "user") return "contributor\n"
      if (parent === undefined) throw new Error("HTTP 404")
      return `${parent}\n`
    }
  assert.equal(pinRepo(answers(true, undefined)), REPO)
  assert.equal(pinRepo(answers(false, REPO)), "contributor/gta-lunigiana")
  for (const parent of [undefined, "someone/else"])
    assert.throws(
      () => pinRepo(answers(false, parent)),
      /contributor\/gta-lunigiana is not its fork; make one with gh repo fork mastro993\/gta-lunigiana/,
    )
})
