// Downloads the raw map inputs `data/raw.lock.json` pins into `data/raw`. Run: node
// src/tools/fetch-raw.ts  (pnpm fetch-raw). Every pinned file that is missing or whose bytes differ
// comes from its release asset through the GitHub CLI (`gh release download`: signed in, or with
// GH_TOKEN set), so a second run downloads nothing. The asset comes from `REPO`'s releases, or, for a
// pin a contributor made to their fork (`from`) that `mirror-raw` has not copied yet, from the
// fork's: so a pull request's CI, and its reviewer, fetch it before it merges. A release's download
// that fails (a connection reset) goes again after each of FETCH_WAITS, keeping the files it got
// whole. All downloads are checked against their SHA-256 and size before any replaces a file: one
// that differs fails the run with data/raw unchanged.
// A file a fetch tool wrote and `pin-raw` has not uploaded is left as it is, and fails the run if
// data/raw no longer holds the bytes the tool wrote; files the lock does not list are reported and
// left alone, or with --prune deleted, as CI does to a raw cache restored from an older lock.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs"
import { dirname, join } from "node:path"
import { parseArgs } from "node:util"

import {
  type Digest,
  digestOf,
  digests,
  type Gh,
  gh,
  holds,
  isPinned,
  type Lock,
  type Pinned,
  RAW_DIR,
  readLock,
  releaseAssets,
  REPO,
  sleep,
  splitAsset,
  withRetries,
} from "./raw-lock.ts"

/** How long to wait before downloading a release again after a download failed (a connection reset), ms, each time in turn. */
export const FETCH_WAITS: ReadonlyArray<number> = [10_000, 60_000]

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

/**
 * Brings `raw` in line with `lock` (`planFetch`), downloading through `gh` into a folder inside
 * `raw` (a rename never crosses file systems) and moving the files into place once all of them
 * check; with `prune`, it first deletes the files the lock does not list. Throws, `raw` unchanged,
 * on a lost file or a download that differs from its pin.
 */
export const fetchRaw = (
  lock: Lock,
  raw: string,
  run: Gh,
  log: (line: string) => void = console.log,
  {
    prune = false,
    wait = sleep,
  }: { readonly prune?: boolean; readonly wait?: (ms: number) => void } = {},
): void => {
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
  const pinned = Object.keys(lock).length - plan.fetched.length
  if (plan.download.length === 0) {
    log(`data/raw matches the lock: ${pinned} files`)
    return
  }
  const pins = new Map(plan.download.map((path) => [path, lock[path] as Pinned]))
  // A fork's pin comes from `REPO` once mirrored whole, else from the fork.
  const forked = [...pins.values()].filter((pin) => pin.from !== undefined)
  const held = releaseAssets(
    forked.map((pin) => splitAsset(pin.asset).tag),
    run,
  )
  const byRelease = new Map<string, { repo: string; tag: string; names: Array<string> }>()
  for (const pin of pins.values()) {
    const { tag, name } = splitAsset(pin.asset),
      repo =
        pin.from === undefined || holds(held.get(tag)?.assets.get(name), pin) ? REPO : pin.from,
      key = `${repo} ${tag}`
    const release = byRelease.get(key) ?? { repo, tag, names: [] }
    release.names.push(name)
    byRelease.set(key, release)
  }
  mkdirSync(raw, { recursive: true })
  const tmp = mkdtempSync(join(raw, ".fetch-"))
  try {
    const byName = new Map([...pins.values()].map((pin) => [splitAsset(pin.asset).name, pin]))
    for (const { repo, tag, names } of byRelease.values())
      withRetries(
        () => {
          // A download cut short can leave a file half written: delete each that does not check,
          // so the retry fetches it again and skips the ones that do.
          for (const name of names) {
            const file = join(tmp, name)
            if (!existsSync(file)) continue
            const got = digestOf(readFileSync(file)),
              pin = byName.get(name)!
            if (got.sha256 !== pin.sha256 || got.bytes !== pin.bytes) rmSync(file)
          }
          run([
            "release",
            "download",
            tag,
            "--repo",
            repo,
            "--dir",
            tmp,
            ...names.flatMap((n) => ["--pattern", n]),
            "--skip-existing",
          ])
        },
        FETCH_WAITS,
        wait,
      )
    const bad: Array<string> = []
    for (const [path, pin] of pins) {
      const file = join(tmp, splitAsset(pin.asset).name)
      if (!existsSync(file)) {
        bad.push(`${path}: ${pin.asset} was not downloaded`)
        continue
      }
      const got = digestOf(readFileSync(file))
      if (got.sha256 !== pin.sha256 || got.bytes !== pin.bytes)
        bad.push(
          `${path}: ${pin.asset} is ${got.bytes} bytes with SHA-256 ${got.sha256}; the lock pins ${pin.bytes} bytes with ${pin.sha256}`,
        )
    }
    if (bad.length > 0)
      throw new Error(
        `fetch-raw: ${bad.length} of ${pins.size} downloads do not match data/raw.lock.json; data/raw is unchanged\n${bad.join("\n")}`,
      )
    for (const [path, pin] of pins) {
      mkdirSync(dirname(join(raw, path)), { recursive: true })
      renameSync(join(tmp, splitAsset(pin.asset).name), join(raw, path))
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  const mb = [...pins.values()].reduce((sum, pin) => sum + pin.bytes, 0) / 1e6
  log(
    `downloaded ${pins.size} of ${pinned} files (${mb.toFixed(1)} MB), replacing ${plan.replace.length}`,
  )
  for (const path of plan.replace) log(`replaced: ${path}`)
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { prune: { type: "boolean" } }, strict: true })
  fetchRaw(readLock(), RAW_DIR, gh, console.log, { prune: values.prune === true })
}
