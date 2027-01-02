// Pins data/raw. Run: node src/tools/pin-raw.ts  (pnpm pin-raw), with the GitHub CLI signed in.
// Every file a fetch tool wrote since the last pin (its lock entry fetched: a digest and a source, no
// asset; `recordSource`) goes, if data/raw still holds those bytes, to a new prerelease of `REPO`,
// or, for an account that cannot publish `REPO`'s releases, of its fork, which the entries then
// name (`from`) until `mirror-raw` copies them on merge (`pinRepo`). The tag is `raw-YYYYMMDD`
// (today, UTC), or `raw-YYYYMMDD-2`, `-3`… when either repository has it or a release would pass
// GitHub's 1000 assets. `gh release create` makes it a draft with no files, `gh release upload` sends
// them UPLOAD_BATCH at a time (a batch GitHub refuses again after RETRY_WAITS; the draft is deleted
// when one never goes), and `gh release edit` publishes it. Each file's asset then goes into
// data/raw.lock.json; nothing else changes. Assets are never replaced, so an old lock
// still fetches what it pinned. It uploads nothing while data/raw and the lock disagree in a way only
// a person can settle (`planPin`).

import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { type Digest, digestOf } from "./file-digest.ts"
import {
  assetName,
  digests,
  type Entry,
  type Gh,
  gh,
  isPinned,
  LOCK_PATH,
  type Lock,
  RAW_DIR,
  readLock,
  REPO,
  sleep,
  withRetries,
  writeLock,
} from "./raw-lock.ts"

/** GitHub's limit on a release's assets. */
export const MAX_ASSETS = 1000
/**
 * How many files one `gh release upload` sends, and the pause after each batch, ms: about 60 a
 * minute, under GitHub's secondary rate limit on content creation. On 2026-12-08 a single
 * `gh release create` of 352 files met it (HTTP 403) four times running.
 */
export const UPLOAD_BATCH = 20
export const UPLOAD_PAUSE = 20_000
/** How long to wait before sending a refused batch again, ms, each time in turn. */
export const RETRY_WAITS: ReadonlyArray<number> = [60_000, 180_000, 600_000]

/**
 * The release notes: what the release holds, that it is changed from its sources, and the credits
 * and licences they ask for (as CREDITS.md gives them).
 */
export const NOTES = `Raw map inputs, pinned by \`pnpm pin-raw\`. \`data/raw.lock.json\` maps each file in \`data/raw\` to its asset here, its SHA-256 and its source; \`pnpm fetch-raw\` downloads them.

The files are changed from their sources: cut to a part's box, or the terrain to the 2 km map tiles, a file a tile; subset to the layers and classes the map uses; mosaicked, averaged or re-encoded. Credits and licences:

- Map data © OpenStreetMap contributors, available under the Open Database License (ODbL) 1.0: https://www.openstreetmap.org/copyright
- Fonte dei dati: Regione Toscana – Rilievi LIDAR. The Carta Tecnica Regionale 1:2000 (2019 and 2009), the Carta Tecnica Regionale 1:10 000 (2010), the Database Topografico scala 1:2000, the Sedime edificato periodizzato alle soglie CGT-GAI-OFC78-1988-1996, the DSM 2021 ("Fonte dei dati: DSM_autocorrelazione_2021 – Regione Toscana"), the LiDAR surveys' surface models of 2010–12 and the Uso e copertura del suolo 2019, Regione Toscana, under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/), and the DTM 10x10 metri, Regione Toscana, under Creative Commons Attribution 3.0 Italia (https://creativecommons.org/licenses/by/3.0/it/), from the Geoscopio cartoteca: https://www502.regione.toscana.it/geoscopio/cartoteca.html
- Meta and World Resources Institude (WRI) - 2026. Version 2 High Resolution Canopy Height Maps (CHMv2). Source imagery for CHM © 2016 Vantor. Accessed 13 December 2026. Under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/): https://registry.opendata.aws/dataforgood-fb-forestsv2/
- Contiene dati di Regione Liguria – Geoportale (DB Geotopografico NC5, DTM ed. 2023, Uso del Suolo ed. 2025, Tipi Forestali ed. 2025 e 2010, Spiagge, P.T.A.M.C. - C01 Batimetrie), CC BY 4.0: the DB Geotopografico National Core sc.1:5000 (NC5) - III Edizione 3D, the DTM - Modello Digitale del Terreno - Liguria ed. 2023, the Uso del Suolo della Regione Liguria sc. 1:10000 - ed. 2025, the Tipi Forestali della Regione Liguria sc. 1:10000 - ed. 2025 and sc. 1:25000 - ed. 2010, the Spiagge (2022) and the P.T.A.M.C. - C01 Batimetrie's isobaths (2023), Regione Liguria, under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/): https://geoportal.regione.liguria.it/
- DTM 5x5 - ultima edizione, Regione Emilia-Romagna, under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/): https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/altimetria/layer-2
- Uso del suolo - 2023 - Coperture vettoriali di dettaglio - ultima edizione, Regione Emilia-Romagna, under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/): https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/pianificazione-e-catasto/uso-del-suolo/layer-uso2023
- ISTAT, 15° Censimento generale della popolazione e delle abitazioni 2011 (variabili censuarie e basi territoriali per sezione di censimento), under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/): https://www.istat.it/note-legali/

Each file's source is in its lock entry. The full credits: https://github.com/mastro993/gta-lunigiana#data-attribution-and-licences`

/** What `pin-raw` uploads, and why it refuses when it does. */
export interface PinPlan {
  /** Fetched files data/raw holds as their fetch tool wrote them. */
  readonly upload: ReadonlyArray<string>
  /** Disagreements between data/raw and the lock, each with what settles it. */
  readonly problems: ReadonlyArray<string>
}

/** What to upload for `lock`, given the digests of data/raw's files by path. */
export const planPin = (lock: Lock, local: ReadonlyMap<string, Digest>): PinPlan => {
  const upload: Array<string> = [],
    problems: Array<string> = []
  for (const [path, have] of local) {
    const entry: Entry | undefined = lock[path]
    if (entry === undefined)
      problems.push(
        `${path}: no source recorded; write it with its fetch tool (fetch-osm, fetch-rt, fetch-lig, fetch-rer, fetch-istat), which records one`,
      )
    else if (entry.sha256 === have.sha256) {
      if (!isPinned(entry)) upload.push(path)
    } else
      problems.push(
        isPinned(entry)
          ? `${path}: other bytes than pinned, and no fetch tool recorded them; fetch it with its tool to change it, or pnpm fetch-raw to restore it`
          : `${path}: other bytes than its fetch tool wrote; fetch it again with its tool`,
      )
  }
  for (const [path, entry] of Object.entries(lock))
    if (!local.has(path))
      problems.push(
        isPinned(entry)
          ? `${path}: in the lock but not in data/raw; pnpm fetch-raw restores it, or delete its entry from data/raw.lock.json to drop it`
          : `${path}: fetched, then gone from data/raw; fetch it again with its tool, or delete its entry from data/raw.lock.json to drop it`,
      )
  return { upload, problems }
}

/** `count` tags for day `day` (YYYYMMDD) that `taken` lacks: `raw-<day>`, then `raw-<day>-2`, `-3`… */
export const freeTags = (day: string, taken: ReadonlySet<string>, count: number): Array<string> => {
  const tags: Array<string> = []
  for (let k = 1; tags.length < count; k++) {
    const tag = k === 1 ? `raw-${day}` : `raw-${day}-${k}`
    if (!taken.has(tag)) tags.push(tag)
  }
  return tags
}

/**
 * The repository to pin to: `REPO` when the signed-in account can publish its releases, else that
 * account's fork of it, `<login>/<REPO's name>`. Throws when there is no such fork.
 */
export const pinRepo = (run: Gh): string => {
  if (run(["api", `repos/${REPO}`, "--jq", ".permissions.push"]).trim() === "true") return REPO
  const fork = `${run(["api", "user", "--jq", ".login"]).trim()}/${REPO.split("/")[1]}`
  let parent = ""
  try {
    parent = run(["api", `repos/${fork}`, "--jq", ".parent.full_name"]).trim()
  } catch {
    // No such repository: the message below says how to make it.
  }
  if (parent !== REPO)
    throw new Error(
      `pin-raw: this account cannot publish ${REPO}'s releases and ${fork} is not its fork; make one with gh repo fork ${REPO} --clone=false`,
    )
  return fork
}

/** The tags of `repo`'s releases. */
const tagsOf = (repo: string, run: Gh): Array<string> =>
  run([
    "release",
    "list",
    "--repo",
    repo,
    "--limit",
    "1000",
    "--json",
    "tagName",
    "--jq",
    ".[].tagName",
  ])
    .split("\n")
    .filter((tag) => tag !== "")

/**
 * Uploads what `planPin` finds in `raw` through `run` to releases of `repo` (`REPO` or its fork,
 * `pinRepo`) for `day` (YYYYMMDD) and writes the lock at `lockPath` after each release, `wait`
 * pausing between batches and before a retry. Throws, uploading nothing, on any problem.
 */
export const pinRaw = (
  raw: string,
  lockPath: string,
  run: Gh,
  day: string,
  repo: string,
  log: (line: string) => void = console.log,
  wait: (ms: number) => void = sleep,
): void => {
  let lock = readLock(lockPath)
  const local = digests(raw)
  const { upload, problems } = planPin(lock, local)
  if (problems.length > 0)
    throw new Error(
      `pin-raw: data/raw and data/raw.lock.json disagree; nothing uploaded\n${problems.join("\n")}`,
    )
  if (upload.length === 0) {
    log(`data/raw matches the lock: ${local.size} files, nothing to pin`)
    return
  }
  const names = new Map<string, string>()
  for (const path of upload) {
    const name = assetName(path),
      other = names.get(name)
    if (other !== undefined) throw new Error(`pin-raw: ${other} and ${path} are both asset ${name}`)
    names.set(name, path)
  }
  // A fork's tag must be free in `REPO` too, where `mirror-raw` makes it.
  const taken = new Set([...tagsOf(REPO, run), ...(repo === REPO ? [] : tagsOf(repo, run))])
  const chunks: Array<Array<string>> = []
  for (let i = 0; i < upload.length; i += MAX_ASSETS) chunks.push(upload.slice(i, i + MAX_ASSETS))
  const tags = freeTags(day, taken, chunks.length)
  const stage = mkdtempSync(join(tmpdir(), "pin-raw-"))
  try {
    chunks.forEach((chunk, k) => {
      const tag = tags[k]!,
        files = chunk.map((path) => join(stage, assetName(path)))
      // The copies are what the release gets: each must still be the bytes its fetch tool wrote.
      chunk.forEach((path, i) => {
        copyFileSync(join(raw, path), files[i]!)
        if (digestOf(readFileSync(files[i]!)).sha256 !== lock[path]!.sha256)
          throw new Error(`pin-raw: ${path} changed while pinning; nothing more uploaded`)
      })
      run([
        "release",
        "create",
        tag,
        "--title",
        tag,
        "--notes",
        NOTES,
        "--draft",
        "--prerelease",
        "--latest=false",
        "--repo",
        repo,
      ])
      try {
        for (let i = 0; i < files.length; i += UPLOAD_BATCH) {
          if (i > 0) wait(UPLOAD_PAUSE)
          const batch = files.slice(i, i + UPLOAD_BATCH)
          // A retry replaces what a refused batch got through: the draft is no one's yet.
          let first = true
          withRetries(
            () => {
              run([
                "release",
                "upload",
                tag,
                ...batch,
                ...(first ? [] : ["--clobber"]),
                "--repo",
                repo,
              ])
              first = false
            },
            RETRY_WAITS,
            (ms) => {
              first = false
              wait(ms)
            },
          )
        }
        run(["release", "edit", tag, "--draft=false", "--repo", repo])
      } catch (error) {
        run(["release", "delete", tag, "--yes", "--repo", repo])
        throw error
      }
      const pinned: Record<string, Entry> = {}
      for (const path of chunk) {
        const { sha256, bytes, source } = lock[path]!,
          asset = `${tag}/${assetName(path)}`
        pinned[path] =
          repo === REPO
            ? { sha256, bytes, asset, source }
            : { sha256, bytes, asset, from: repo, source }
      }
      lock = { ...lock, ...pinned }
      writeLock(lock, lockPath)
      log(`pinned ${chunk.length} files in ${repo}'s release ${tag}`)
    })
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

if (import.meta.main)
  pinRaw(
    RAW_DIR,
    LOCK_PATH,
    gh,
    new Date().toISOString().slice(0, 10).replaceAll("-", ""),
    pinRepo(gh),
  )
