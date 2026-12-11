// The map stamp: where a built map came from. The build writes `stamp.json` into the map's tiles
// directory (`src/sim/map/monzone/stamp.json`), gitignored like the maps: the commit it was built
// from, whether the map inputs (`mapInputs` in map-key.ts) had uncommitted changes at its start or
// end or HEAD moved between the two, and the build hash it printed. In the tiles' directory, a copy
// of a build (`cp -R`) carries its stamp, and a build that stops leaves none, as writing the tiles
// empties that directory first.
// `pnpm map-diff` prints both maps' stamps, and `pnpm stream-setup` copies a map only when its
// stamp says it is the one the target commit builds.
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import * as v from "valibot"

import { mapInputs } from "./map-key.ts"

const StampSchema = v.strictObject({
  head: v.pipe(v.string(), v.regex(/^[\da-f]{40,64}$/)),
  dirty: v.boolean(),
  hash: v.string(),
})

/** Where a built map came from: the commit, whether its map inputs had uncommitted changes, and its build hash. */
export type Stamp = v.InferOutput<typeof StampSchema>

const git = (root: string, args: ReadonlyArray<string>): string =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })

/** The map inputs of the checkout at `root` as git pathspecs: the parts' manifests by glob, so one deleted counts too. */
const inputSpecs = (root: string): Array<string> => [
  ...mapInputs(root).filter((path) => !path.startsWith("data/parts/")),
  ":(glob)data/parts/*.json",
]

/** The stamp of a build starting now in the checkout at `root`, but its hash: HEAD, and whether any map input differs from it. */
export const stampNow = (root: string): Omit<Stamp, "hash"> => ({
  head: git(root, ["rev-parse", "HEAD"]).trim(),
  dirty: git(root, ["status", "--porcelain", "--", ...inputSpecs(root)]) !== "",
})

/**
 * The stamp of a build that took `start` as it began and `end` as it ended: the build reads code
 * (the bake's, imported when the bake starts) and inputs all the way through, so an input edited or
 * a commit made while it ran marks it dirty, on the commit it started on.
 */
export const stampAcross = (
  start: Omit<Stamp, "hash">,
  end: Omit<Stamp, "hash">,
): Omit<Stamp, "hash"> => ({
  head: start.head,
  dirty: start.dirty || end.dirty || end.head !== start.head,
})

/** The map inputs of the checkout at `root` that differ between commits `a` and `b`; throws when the checkout has either commit missing. */
export const inputsMoved = (root: string, a: string, b: string): Array<string> =>
  git(root, ["diff", "--name-only", a, b, "--", ...inputSpecs(root)])
    .split("\n")
    .filter((path) => path !== "")

const stampFile = (tiles: string) => join(tiles, "stamp.json")

/** Writes `stamp` into the map's tiles directory `tiles`. */
export const writeStamp = (tiles: string, stamp: Stamp): void =>
  writeFileSync(stampFile(tiles), `${JSON.stringify(stamp, null, 2)}\n`)

/** The stamp in the map's tiles directory `tiles`, or undefined when it holds none. */
export const readStamp = (tiles: string): Stamp | undefined =>
  existsSync(stampFile(tiles))
    ? v.parse(StampSchema, JSON.parse(readFileSync(stampFile(tiles), "utf8")))
    : undefined

/** One line naming the map whose global file is `bin` (its tiles beside it) and what its stamp says. */
export const stampLine = (bin: string): string => {
  const stamp = readStamp(bin.replace(/\.bin$/, ""))
  if (stamp === undefined) return `${bin}: no map stamp (built before stamps, or its build stopped)`
  const dirty = stamp.dirty ? " with uncommitted changes to its map inputs" : ""
  return `${bin}: built from ${stamp.head.slice(0, 12)}${dirty}, build hash ${stamp.hash}`
}
