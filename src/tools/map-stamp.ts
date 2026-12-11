import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import * as v from "valibot"

import { mapInputs } from "./map-key.ts"
import { digestOf, readLock } from "./raw-lock.ts"

const StampSchema = v.strictObject({
  head: v.pipe(v.string(), v.regex(/^[\da-f]{40,64}$/)),
  dirty: v.boolean(),
  hash: v.string(),
})

/**
 * Where a built map came from: the commit, whether its inputs differed from the commit's, and its
 * build hash.
 */
export type Stamp = v.InferOutput<typeof StampSchema>

const git = (root: string, args: ReadonlyArray<string>): string =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })

const inputSpecs = (root: string): Array<string> => [
  ...mapInputs(root).filter((path) => !path.startsWith("data/parts/")),
  ":(glob)data/parts/*.json",
]

/** Whether data/raw in the checkout at `root` holds every file its lock pins, byte for byte. */
const rawOnLock = (root: string): boolean =>
  Object.entries(readLock(join(root, "data/raw.lock.json"))).every(([path, { bytes, sha256 }]) => {
    const file = join(root, "data/raw", path)
    return (
      existsSync(file) &&
      statSync(file).size === bytes &&
      digestOf(readFileSync(file)).sha256 === sha256
    )
  })

/**
 * The stamp of a build starting now in the checkout at `root`, but its hash: HEAD, and whether any
 * map input differs from it, untracked ones included whatever the user's git config, or data/raw
 * differs from the lock.
 */
export const stampNow = (root: string): Omit<Stamp, "hash"> => ({
  head: git(root, ["rev-parse", "HEAD"]).trim(),
  dirty:
    git(root, ["status", "--porcelain", "--untracked-files=all", "--", ...inputSpecs(root)]) !==
      "" || !rawOnLock(root),
})

/**
 * The map inputs of the checkout at `root` that differ between commits `a` and `b`; throws when the
 * checkout has either commit missing.
 */
export const inputsMoved = (root: string, a: string, b: string): Array<string> =>
  git(root, ["diff", "--name-only", a, b, "--", ...inputSpecs(root)])
    .split("\n")
    .filter((path) => path !== "")

/**
 * The stamp of a build in the checkout at `root` that took `start` as it began and `end` as it
 * ended: the build reads code (the bake's, imported when the bake starts) and inputs all the way
 * through, so a map input edited while it ran, committed or not, marks it dirty, on the commit it
 * started on. A commit that moves no map input leaves it clean, so a docs or test commit made
 * during a long build does not send its map to a rebuild.
 */
export const stampAcross = (
  root: string,
  start: Omit<Stamp, "hash">,
  end: Omit<Stamp, "hash">,
): Omit<Stamp, "hash"> => ({
  head: start.head,
  dirty: start.dirty || end.dirty || inputsMoved(root, start.head, end.head).length > 0,
})

const stampFile = (tiles: string) => join(tiles, "stamp.json")

/** Writes `stamp` into the map's tiles directory `tiles`. */
export const writeStamp = (tiles: string, stamp: Stamp): void =>
  writeFileSync(stampFile(tiles), `${JSON.stringify(stamp, null, 2)}\n`)

/**
 * The stamp in the map's tiles directory `tiles`, or undefined when it holds none; throws on one
 * that is no stamp.
 */
export const readStamp = (tiles: string): Stamp | undefined =>
  existsSync(stampFile(tiles))
    ? v.parse(StampSchema, JSON.parse(readFileSync(stampFile(tiles), "utf8")))
    : undefined

/**
 * What `stamp` says a map was built from: its commit, and whether its inputs differed from the
 * commit's.
 */
export const builtFrom = (stamp: Stamp): string =>
  `built from ${stamp.head.slice(0, 12)}${stamp.dirty ? " with map inputs that differ from its commit's" : ""}`

/**
 * The stamp in the map's tiles directory `tiles` as readStamp gives it, or, for one it cannot read,
 * why, so a caller names it and goes on.
 */
export const stampOrWhy = (tiles: string): Stamp | undefined | { readonly unreadable: string } => {
  try {
    return readStamp(tiles)
  } catch (error) {
    return { unreadable: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * One line naming the map whose global file is `bin` (its tiles beside it) and what its stamp says.
 * A stamp only informs, so one it cannot read is named unreadable, with the reason, not thrown.
 */
export const stampLine = (bin: string): string => {
  const stamp = stampOrWhy(bin.replace(/\.bin$/, ""))
  if (stamp === undefined) return `${bin}: no map stamp (built before stamps, or its build stopped)`
  if ("unreadable" in stamp) return `${bin}: unreadable map stamp (${stamp.unreadable})`
  return `${bin}: ${builtFrom(stamp)}, build hash ${stamp.hash}`
}
