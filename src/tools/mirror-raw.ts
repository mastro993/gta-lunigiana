// Copies a contributor's pinned raw inputs into `REPO`'s releases. Run: node src/tools/mirror-raw.ts
// (pnpm mirror-raw), with the GitHub CLI signed in to an account that can publish them; the Mirror
// raw inputs workflow runs it on every push to main that changes the lock. A contributor who cannot
// publish them pins to their fork (`pnpm pin-raw`), so their entries name it (`from`) and
// `fetch-raw` downloads from it until this copies each asset `REPO` lacks to the release of the same
// tag, made a prerelease with `pin-raw`'s notes when there is none. Each fork release's downloads are
// checked against the lock's SHA-256 and size before any of them uploads. An asset already in `REPO`
// is never replaced, so a second run copies nothing; only an upload cut short is deleted and made
// again, and a draft left by one is published. A release that cannot be copied fails the run once
// the others are done, so one fork never holds back another's.

import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { digestOf } from "./file-digest.ts"
import { MAX_ASSETS, NOTES } from "./pin-raw.ts"
import {
  type Gh,
  gh,
  holds,
  isPinned,
  type Lock,
  type Pinned,
  readLock,
  type Release,
  releaseAssets,
  REPO,
  splitAsset,
} from "./raw-lock.ts"

/** One fork release's assets `REPO` lacks, each with the entry that pins it. */
export interface Copy {
  readonly from: string
  readonly tag: string
  readonly names: ReadonlyMap<string, Pinned>
  /** Of those, the ones `REPO` holds an upload of that was cut short: deleted before the copy. */
  readonly stale: ReadonlySet<string>
}

/** What `mirror-raw` copies, and the entries it cannot, each with what settles it. */
export interface MirrorPlan {
  readonly copy: ReadonlyArray<Copy>
  readonly problems: ReadonlyArray<string>
}

/** What to copy for `lock`'s fork pins, given `REPO`'s releases by tag. */
export const planMirror = (lock: Lock, releases: ReadonlyMap<string, Release>): MirrorPlan => {
  const copy = new Map<string, Copy & { names: Map<string, Pinned>; stale: Set<string> }>(),
    problems: Array<string> = []
  for (const [path, entry] of Object.entries(lock)) {
    if (!isPinned(entry) || entry.from === undefined) continue
    const { tag, name } = splitAsset(entry.asset),
      here = releases.get(tag)?.assets.get(name)
    if (holds(here, entry)) continue
    if (here?.uploaded) {
      problems.push(
        `${path}: ${REPO}'s ${entry.asset} holds other bytes than the lock pins, so it can never be mirrored; take "asset" and "from" out of its entry and run pnpm pin-raw, which picks a tag ${REPO} lacks`,
      )
      continue
    }
    const key = `${entry.from} ${tag}`,
      release = copy.get(key) ?? { from: entry.from, tag, names: new Map(), stale: new Set() }
    release.names.set(name, entry)
    if (here !== undefined) release.stale.add(name)
    copy.set(key, release)
  }
  // Copies into one tag, from one fork or several, must fit in a release.
  const fits = [...copy.values()].filter((release) => {
    const assets = releases.get(release.tag)?.assets.size ?? 0,
      adding = [...copy.values()]
        .filter((other) => other.tag === release.tag)
        .reduce((sum, other) => sum + other.names.size - other.stale.size, 0)
    if (assets + adding <= MAX_ASSETS) return true
    problems.push(
      `${release.tag}: ${REPO}'s release has ${assets} assets, and ${adding} more would pass GitHub's ${MAX_ASSETS}; pin them again under a new tag`,
    )
    return false
  })
  return { copy: fits, problems }
}

/**
 * Copies what `planMirror` finds in `lock` from the forks' releases to `REPO`'s through `run`, a
 * fork release at a time once all its downloads match their pins. Throws after the rest are copied
 * when an entry cannot be, naming each.
 */
export const mirrorRaw = (lock: Lock, run: Gh, log: (line: string) => void = console.log): void => {
  const tags = Object.values(lock).flatMap((entry) =>
    isPinned(entry) && entry.from !== undefined ? [splitAsset(entry.asset).tag] : [],
  )
  const releases = releaseAssets(tags, run)
  const { copy, problems } = planMirror(lock, releases)
  const failed = [...problems]
  const made = new Set(releases.keys()),
    drafts = new Set([...releases].filter(([, release]) => release.draft).map(([tag]) => tag))
  const stage = mkdtempSync(join(tmpdir(), "mirror-raw-"))
  try {
    for (const { from, tag, names, stale } of copy) {
      const dir = mkdtempSync(join(stage, `${tag}-`))
      run([
        "release",
        "download",
        tag,
        "--repo",
        from,
        "--dir",
        dir,
        ...[...names.keys()].flatMap((name) => ["--pattern", name]),
      ])
      const bad = [...names].flatMap(([name, pin]) => {
        const file = join(dir, name)
        if (!existsSync(file)) return [`${tag}/${name}: not in ${from}'s release ${tag}`]
        const got = digestOf(readFileSync(file))
        return got.sha256 === pin.sha256 && got.bytes === pin.bytes
          ? []
          : [
              `${tag}/${name}: ${from}'s is ${got.bytes} bytes with SHA-256 ${got.sha256}; the lock pins ${pin.bytes} bytes with ${pin.sha256}`,
            ]
      })
      if (bad.length > 0) {
        failed.push(...bad, `${from}'s ${tag}: not copied`)
        continue
      }
      for (const name of stale) run(["release", "delete-asset", tag, name, "--yes", "--repo", REPO])
      const files = [...names.keys()].map((name) => join(dir, name))
      run(
        made.has(tag)
          ? ["release", "upload", tag, ...files, "--repo", REPO]
          : [
              "release",
              "create",
              tag,
              ...files,
              "--title",
              tag,
              "--notes",
              NOTES,
              "--prerelease",
              "--latest=false",
              "--repo",
              REPO,
            ],
      )
      made.add(tag)
      if (drafts.delete(tag)) run(["release", "edit", tag, "--draft=false", "--repo", REPO])
      log(`mirrored ${from}'s ${tag} to ${REPO}: ${[...names.keys()].join(", ")}`)
    }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
  if (failed.length > 0)
    throw new Error(`mirror-raw: some fork pins are not in ${REPO}\n${failed.join("\n")}`)
  if (copy.length === 0)
    log(`${REPO}'s releases hold every asset the lock pins to a fork: nothing to mirror`)
}

if (import.meta.main) mirrorRaw(readLock(), gh)
