import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import * as v from "valibot"

import { mapInputs } from "./map-key.ts"

const StampSchema = v.strictObject({
  head: v.pipe(v.string(), v.regex(/^[\da-f]{40,64}$/)),
  dirty: v.boolean(),
  key: v.optional(v.string()),
  hash: v.string(),
})

/**
 * Where a built map came from: the commit the build started on, whether a map input had uncommitted
 * changes then, the map's key (map-key.ts; none on a map built before keys were stamped), which says
 * what it was built from whatever the commit, and its build hash.
 */
export type Stamp = v.InferOutput<typeof StampSchema>

const git = (root: string, args: ReadonlyArray<string>): string =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })

const inputSpecs = (root: string): Array<string> => [
  ...mapInputs(root).filter((path) => !path.startsWith("data/parts/")),
  ":(glob)data/parts/*.json",
]

/**
 * The commit and the state of a build starting now in the checkout at `root`: HEAD, and whether any
 * map input differs from it, untracked ones included whatever the user's git config.
 */
export const stampNow = (root: string): Pick<Stamp, "head" | "dirty"> => ({
  head: git(root, ["rev-parse", "HEAD"]).trim(),
  dirty:
    git(root, ["status", "--porcelain", "--untracked-files=all", "--", ...inputSpecs(root)]) !== "",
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
const builtFrom = (stamp: Stamp): string =>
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
