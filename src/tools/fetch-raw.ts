// Brings `data/raw` to what `data/raw.lock.json` pins. Run: node src/tools/fetch-raw.ts  (pnpm
// fetch-raw). Every pinned file that is missing or whose bytes differ comes from the machine-wide
// store (store.ts), which any checkout of this repository filled, or else from its release asset's
// own URL, `DOWNLOADS` at a time: those URLs count against no API limit, where `gh release download`
// spends one of the account's 5,000 calls an hour on each of the 3,830 files. So a second run
// downloads nothing, nor does a new worktree. The asset comes from `REPO`'s releases, or, for a pin a
// contributor made to their fork (`from`) that `mirror-raw` has not copied yet, from the fork's: so a
// pull request's CI, and its reviewer, fetch it before it merges. All of them are checked against
// their SHA-256 and size before any replaces a file: a download that differs fails the run with
// data/raw unchanged, and a store entry that does is dropped and downloaded again. Then the store
// keeps every pinned file it lacks.
// A file a fetch tool wrote and `pin-raw` has not uploaded is left as it is, and fails the run if
// data/raw no longer holds the bytes the tool wrote; files the lock does not list are reported and
// left alone, or with --prune deleted, as CI does to a raw cache restored from an older lock.

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { dirname, join } from "node:path"
import { parseArgs } from "node:util"

import { type Digest, digestOf, knowDigest } from "./file-digest.ts"
import { pool, requestBytes } from "./net.ts"
import {
  assetUrls,
  digests,
  isPinned,
  type Lock,
  type Pinned,
  RAW_DIR,
  readLock,
} from "./raw-lock.ts"
import { cloneInto, keepFiles, storeDir } from "./store.ts"

/** Downloads at once: all 723 MB took 43 s so, and the line, not the number of files, sets it. */
const DOWNLOADS = 48

/** The bytes at `url`, or undefined where nothing is there (HTTP 404). */
type Get = (url: string) => Promise<Buffer | undefined>

/** `Get` over HTTPS, a dropped connection, a 429 or a 5xx tried again (`requestBytes`). */
const download: Get = async (url) => {
  const { status, bytes } = await requestBytes(url)
  if (status === 404) return undefined
  if (status !== 200) throw new Error(`${url}: HTTP ${status}`)
  return bytes
}

/** What `fetch-raw` does with the lock, given data/raw's files. */
export interface FetchPlan {
  /** Pinned files data/raw lacks or holds with other bytes: downloaded. */
  readonly download: ReadonlyArray<string>
  /** Of those, the ones data/raw holds with other bytes: replaced. */
  readonly replace: ReadonlyArray<string>
  /** Fetched files data/raw holds as the fetch tool wrote them: waiting for `pin-raw`. */
  readonly fetched: ReadonlyArray<string>
  /** Fetched files data/raw lacks or holds with other bytes: never uploaded, so nothing can fetch them. */
  readonly lost: ReadonlyArray<string>
  /** Files data/raw holds and the lock does not list: the build may read them. */
  readonly extra: ReadonlyArray<string>
}

/** What to do for `lock`, given the digests of data/raw's files by path. */
export const planFetch = (lock: Lock, local: ReadonlyMap<string, Digest>): FetchPlan => {
  const download: Array<string> = [],
    replace: Array<string> = [],
    fetched: Array<string> = [],
    lost: Array<string> = []
  for (const [path, entry] of Object.entries(lock)) {
    const have = local.get(path)
    if (!isPinned(entry)) (have?.sha256 === entry.sha256 ? fetched : lost).push(path)
    else if (have === undefined) download.push(path)
    else if (have.sha256 !== entry.sha256) {
      download.push(path)
      replace.push(path)
    }
  }
  const extra = [...local.keys()].filter((path) => !Object.hasOwn(lock, path))
  return { download, replace, fetched, lost, extra }
}

const matches = (got: Digest, pin: Digest): boolean =>
  got.sha256 === pin.sha256 && got.bytes === pin.bytes

/**
 * Clones into `tmp`, named by their SHA-256, the store entries of `entries` that `pins` want;
 * returns those hashes. An entry whose bytes are not the ones it is named by is deleted. The
 * entries are read for that and not their clones, each of which a virus scanner would hold for a
 * scan at its first reading: 10 s for a new checkout's 4,712 on Windows.
 */
const fromStore = (entries: string, pins: Iterable<Pinned>, tmp: string): Set<string> => {
  const held = [...new Set([...pins].map(({ sha256 }) => sha256))].filter((sha256) => {
    const entry = join(entries, sha256)
    if (!existsSync(entry)) return false
    if (digestOf(readFileSync(entry)).sha256 === sha256) return true
    rmSync(entry)
    return false
  })
  cloneInto(
    held.map((sha256) => join(entries, sha256)),
    tmp,
  )
  return new Set(held)
}

/** Downloads `pin`'s bytes into `tmp`, named by their SHA-256, from the first place that serves them; else says what it got. */
const fromRelease = async (
  path: string,
  pin: Pinned,
  tmp: string,
  get: Get,
): Promise<string | undefined> => {
  let got: Digest | undefined
  for (const url of assetUrls(pin)) {
    const bytes = await get(url)
    if (bytes === undefined) continue
    got = digestOf(bytes)
    if (!matches(got, pin)) continue
    writeFileSync(join(tmp, pin.sha256), bytes)
    return undefined
  }
  return got === undefined
    ? `${path}: ${pin.asset} is not there`
    : `${path}: ${pin.asset} is ${got.bytes} bytes with SHA-256 ${got.sha256}; the lock pins ${pin.bytes} bytes with ${pin.sha256}`
}

/** How `fetchRaw` runs: the store (none without one), whether it prunes, and how it downloads and logs. */
export interface FetchOptions {
  readonly store?: string | undefined
  readonly prune?: boolean
  readonly get?: Get
  readonly log?: (line: string) => void
}

/**
 * Brings `raw` in line with `lock` (`planFetch`), taking what it lacks from `store` or else through
 * `get`, into a folder inside `raw` (a rename never crosses file systems), and moving the files into
 * place once all of them check; with `prune`, it first deletes the files the lock does not list.
 * Throws, `raw` unchanged, on a lost file or a download that differs from its pin.
 */
export const fetchRaw = async (
  lock: Lock,
  raw: string,
  { store, prune = false, get = download, log = console.log }: FetchOptions = {},
): Promise<void> => {
  const plan = planFetch(lock, digests(raw))
  if (!prune)
    for (const path of plan.extra)
      log(`not in the lock, left as it is (the build may read it): ${path}`)
  for (const path of plan.fetched) log(`fetched, not pinned yet (pnpm pin-raw): ${path}`)
  if (plan.lost.length > 0)
    throw new Error(
      `fetch-raw: a fetch tool wrote these files and pin-raw never uploaded them, and data/raw no longer holds the bytes the lock records: fetch them again with their tool and run pnpm pin-raw\n${plan.lost.join("\n")}`,
    )
  if (prune)
    for (const path of plan.extra) {
      rmSync(join(raw, path))
      log(`not in the lock, deleted (--prune): ${path}`)
    }
  const entries = store === undefined ? undefined : join(store, "raw")
  const pinned = Object.entries(lock).filter((entry): entry is [string, Pinned] =>
    isPinned(entry[1]),
  )
  const pins = new Map(plan.download.map((path) => [path, lock[path] as Pinned]))
  if (pins.size > 0) {
    mkdirSync(raw, { recursive: true })
    const tmp = mkdtempSync(join(raw, ".fetch-"))
    try {
      const cloned = entries === undefined ? new Set() : fromStore(entries, pins.values(), tmp)
      // Two paths can hold the same bytes: each hash is downloaded once.
      const lacking = new Map(
        [...pins].filter(([, pin]) => !cloned.has(pin.sha256)).map((e) => [e[1].sha256, e]),
      )
      const bad = (
        await pool([...lacking.values()], DOWNLOADS, ([path, pin]) =>
          fromRelease(path, pin, tmp, get),
        )
      ).filter((line) => line !== undefined)
      if (bad.length > 0)
        throw new Error(
          `fetch-raw: ${bad.length} of ${lacking.size} downloads do not match data/raw.lock.json; data/raw is unchanged\n${bad.join("\n")}`,
        )
      const last = new Map([...pins].map(([path, pin]) => [pin.sha256, path]))
      for (const dir of new Set([...pins.keys()].map((path) => dirname(join(raw, path)))))
        mkdirSync(dir, { recursive: true })
      for (const [path, pin] of pins) {
        const file = join(tmp, pin.sha256),
          to = join(raw, path)
        if (last.get(pin.sha256) === path) renameSync(file, to)
        else writeFileSync(to, readFileSync(file))
        knowDigest(to, pin.sha256)
      }
      const mb = (list: Iterable<Pinned>) =>
        ([...list].reduce((sum, pin) => sum + pin.bytes, 0) / 1e6).toFixed(1)
      const got = [...lacking.values()].map(([, pin]) => pin)
      log(
        `fetched ${pins.size} of ${pinned.length} files (${mb(pins.values())} MB; ${got.length} downloaded, ${mb(got)} MB, the rest from the store), replacing ${plan.replace.length}`,
      )
      for (const path of plan.replace) log(`replaced: ${path}`)
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  } else log(`data/raw matches the lock: ${pinned.length} files`)
  if (entries !== undefined)
    keepFiles(raw, new Map(pinned.map(([path, { sha256 }]) => [path, sha256])), entries)
}

/** Brings this checkout's data/raw in line with its lock (`fetchRaw`), through the machine's store, but on a CI runner, which keeps none: it would copy 723 MB for no one. */
export const bringRaw = (prune = false): Promise<void> =>
  fetchRaw(readLock(), RAW_DIR, {
    store: process.env["CI"] === undefined ? storeDir() : undefined,
    prune,
  })

/** Whether `raw`, this checkout's data/raw, holds every file of `lock`, its lock, byte for byte. */
export const holdsRaw = (lock = readLock(), raw = RAW_DIR): boolean => {
  const { download, lost } = planFetch(lock, digests(raw))
  return download.length === 0 && lost.length === 0
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { prune: { type: "boolean" } }, strict: true })
  await bringRaw(values.prune === true)
}
