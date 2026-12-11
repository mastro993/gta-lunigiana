// Sets up a worktree for a stream: an agent's own checkout of one change beside others. Run: node
// src/tools/stream-setup.ts <worktree> [--from <checkout>]  (pnpm stream-setup …). In the worktree
// it runs `pnpm install --frozen-lockfile`, fills data/raw by cloning the source checkout's
// (copy-on-write where the disk can, by `cp -c` on macOS; never a symlink, which the raw-lock test
// refuses) when the worktree has none, then runs `pnpm fetch-raw`, which brings it to the
// worktree's lock and downloads nothing when it already matches. Then it copies each map the source
// has built, as files of its own, but only one its map stamp (map-stamp.ts) says was built with no
// uncommitted change from a commit whose map inputs equal the worktree HEAD's; for any other it
// prints that a rebuild is needed and why. A second run changes nothing.
import { execFileSync } from "node:child_process"
import { constants, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { inputsMoved, readStamp, type Stamp } from "./map-stamp.ts"
import { mapDir } from "./region.ts"

/** Where the build writes maps, from the repository root: the regions', then the test regions'. */
const MAP_DIRS = [mapDir({ test: false }), mapDir({ test: true })]

/**
 * Copies `from` to `to` (which must not exist) as files of their own, cloned copy-on-write where
 * the file system can: by `cp -c` on macOS, as Node's COPYFILE_FICLONE copies in full there (data/raw:
 * 2 MB of free space against 320 MB), elsewhere by that flag, which asks the file system for a clone.
 */
const clone = (from: string, to: string) => {
  mkdirSync(dirname(to), { recursive: true })
  if (process.platform === "darwin") execFileSync("cp", ["-c", "-R", from, to])
  else cpSync(from, to, { recursive: true, mode: constants.COPYFILE_FICLONE })
}

const short = (head: string) => head.slice(0, 12)

/** Fills the worktree `to`'s data/raw from checkout `from`'s when it has none; says what it did. */
export const fillRaw = (from: string | undefined, to: string): string => {
  if (existsSync(join(to, "data/raw")))
    return "data/raw: kept; pnpm fetch-raw brings it to the lock"
  if (from === undefined) return "data/raw: none; pnpm fetch-raw downloads it"
  clone(join(from, "data/raw"), join(to, "data/raw"))
  return `data/raw: cloned from ${from}`
}

/** Why a map stamped `stamp` may not be what the checkout at `root` builds at `head`; undefined when it is. */
const staleness = (stamp: Stamp, root: string, head: string): string | undefined => {
  if (stamp.dirty)
    return `built from ${short(stamp.head)} with uncommitted changes to its map inputs`
  let moved: Array<string>
  try {
    moved = inputsMoved(root, stamp.head, head)
  } catch {
    return `built from ${short(stamp.head)}, a commit this checkout does not have`
  }
  if (moved.length === 0) return undefined
  const more = moved.length > 5 ? ` and ${moved.length - 5} more` : ""
  return `its map inputs changed since ${short(stamp.head)}: ${moved.slice(0, 5).join(", ")}${more}`
}

/** Brings the map `<dir>/<file>` (its global file and its tiles' directory) from `from` to `to`; says what it did. */
const copyMap = (from: string, to: string, head: string, dir: string, file: string): string => {
  const own = readStamp(join(to, dir, file))
  if (own !== undefined && staleness(own, to, head) === undefined)
    return `up to date (built from ${short(own.head)})`
  const stamp = readStamp(join(from, dir, file))
  if (stamp === undefined) return `rebuild needed: ${from} has no map stamp for it`
  const stale = staleness(stamp, to, head)
  if (stale !== undefined) return `rebuild needed: ${stale}`
  for (const path of [`${file}.bin`, file])
    rmSync(join(to, dir, path), { recursive: true, force: true })
  clone(join(from, dir, `${file}.bin`), join(to, dir, `${file}.bin`))
  clone(join(from, dir, file), join(to, dir, file))
  return `copied from ${from} (built from ${short(stamp.head)})`
}

/** Copies each map checkout `from` has built into the worktree `to` where its stamp allows; one line a map. */
export const copyMaps = (from: string, to: string): Array<string> => {
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: to, encoding: "utf8" }).trim()
  return MAP_DIRS.flatMap((dir) =>
    (existsSync(join(from, dir)) ? readdirSync(join(from, dir)) : [])
      .filter((name) => name.endsWith(".bin"))
      .sort()
      .map((name) => {
        const file = name.slice(0, -".bin".length)
        return `${dir}/${file}: ${copyMap(from, to, head, dir, file)}`
      }),
  )
}

if (import.meta.main) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { from: { type: "string" } },
  })
  if (positionals.length !== 1) {
    console.error("usage: node src/tools/stream-setup.ts <worktree> [--from <checkout>]")
    process.exit(2)
  }
  const to = resolve(positionals[0]!),
    from = values.from === undefined ? undefined : resolve(values.from)
  const pnpm = (...args: ReadonlyArray<string>) =>
    execFileSync("pnpm", args, { cwd: to, stdio: "inherit" })
  pnpm("install", "--frozen-lockfile")
  console.log(fillRaw(from, to))
  pnpm("fetch-raw")
  const lines = from === undefined ? ["maps: no --from; run pnpm maps"] : copyMaps(from, to)
  for (const line of lines) console.log(line)
  if (lines.some((line) => line.includes("rebuild needed")))
    console.log(`Run pnpm maps in ${to} before the tests, lint or the dev server read the maps.`)
}
