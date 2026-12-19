// Sets up a worktree for a stream: an agent's own checkout of one change beside others. Run: node
// src/tools/stream-setup.ts <worktree> [--from <checkout>]  (pnpm stream-setup …). In the worktree
// it runs `pnpm install --frozen-lockfile`, fills data/raw by cloning the source checkout's (the
// `--from` one, else the first sibling holding one; copy-on-write where the disk can, by `cp -c` on
// macOS) when the worktree has none, then runs `pnpm fetch-raw`, which brings it to the worktree's
// lock and downloads nothing when it already matches. Then, for each map the worktree's `pnpm maps`
// builds or the `--from` checkout has built, it copies one as files of its own from the `--from`
// checkout or else the first other worktree of the repository whose map stamp (map-stamp.ts) says
// it was built, inputs clean, from a commit whose map inputs equal the worktree HEAD's: the build
// is deterministic, so any such map is the one `pnpm maps` would build. For any other it prints
// that a rebuild is needed and why. It never touches a map of a worktree whose own map inputs
// differ from its HEAD's, nor one the worktree built from such inputs: both may hold work the
// source's maps lack. A second run changes nothing.
import { execFileSync } from "node:child_process"
import {
  constants,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs"
import { dirname, join, resolve } from "node:path"
import { isDeepStrictEqual, parseArgs } from "node:util"

import * as v from "valibot"

import { builtFrom, inputsMoved, type Stamp, stampNow, stampOrWhy } from "./map-stamp.ts"
import { mapDir, regionFromArgs } from "./region.ts"

const MAP_DIRS = [mapDir({ test: false }), mapDir({ test: true })]

/**
 * Copies `from` to `to` (which must not exist) as files of their own, cloned copy-on-write where
 * the file system can: by `cp -c` on macOS, as Node's COPYFILE_FICLONE copies in full there,
 * elsewhere by that flag, which asks the file system for a clone.
 */
const clone = (from: string, to: string) => {
  mkdirSync(dirname(to), { recursive: true })
  if (process.platform === "darwin") execFileSync("cp", ["-c", "-R", from, to], { stdio: "pipe" })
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

const staleness = (stamp: Stamp, root: string, head: string): string | undefined => {
  if (stamp.dirty) return builtFrom(stamp)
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

/** Checkout `from`'s stamp for map `dir/file` when it is the map the worktree's HEAD builds, else why not. */
const fitting = (
  from: string,
  dir: string,
  file: string,
  stale: (stamp: Stamp) => string | undefined,
): { readonly stamp: Stamp } | { readonly why: string } => {
  const stamp = stampOrWhy(join(from, dir, file))
  if (stamp === undefined) return { why: `${from} has no map stamp for it` }
  if ("unreadable" in stamp)
    return { why: `${from} has an unreadable map stamp for it (${stamp.unreadable})` }
  const why = stale(stamp)
  return why === undefined ? { stamp } : { why }
}

const copyMap = (
  sources: ReadonlyArray<string>,
  to: string,
  dir: string,
  file: string,
  stale: (stamp: Stamp) => string | undefined,
): string => {
  const own = stampOrWhy(join(to, dir, file))
  if (own !== undefined && "unreadable" in own)
    return `rebuild needed: its own map, whose map stamp is unreadable (${own.unreadable}), is left as it is`
  if (own?.dirty) return `rebuild needed: its own map, ${builtFrom(own)}, is left as it is`
  if (own !== undefined && stale(own) === undefined)
    return `up to date (built from ${short(own.head)})`
  const whys: Array<string> = []
  for (const from of sources.filter((source) => existsSync(join(source, dir, `${file}.bin`)))) {
    const fit = fitting(from, dir, file, stale)
    if ("why" in fit) {
      whys.push(fit.why)
      continue
    }
    const drop = () => {
      for (const path of [`${file}.bin`, file])
        rmSync(join(to, dir, path), { recursive: true, force: true })
    }
    drop()
    let failed: string | undefined
    try {
      clone(join(from, dir, `${file}.bin`), join(to, dir, `${file}.bin`))
      clone(join(from, dir, file), join(to, dir, file))
    } catch (error) {
      failed = `copying ${from}'s map failed (${String(
        error instanceof Error ? error.message : error,
      )
        .trim()
        .split("\n")
        .at(-1)})`
    }
    // A build removes the tiles' directory, its stamp with it, before it writes any file of the
    // map, and stamps it last: a copy made without error while the source's stamp stayed the one
    // judged here was taken whole, from files no build was writing.
    if (failed === undefined && isDeepStrictEqual(stampOrWhy(join(from, dir, file)), fit.stamp))
      return `copied from ${from} (built from ${short(fit.stamp.head)})`
    drop()
    whys.push(failed ?? `${from}'s map was rebuilt as it was copied`)
  }
  const [first = "no checkout has built it", ...rest] = whys
  return `rebuild needed: ${first}${rest.length > 0 ? ` (and none fits in ${rest.length} other checkout${rest.length > 1 ? "s" : ""})` : ""}`
}

const PackageSchema = v.object({
  scripts: v.optional(v.object({ maps: v.optional(v.string()) })),
})

const BUILD = "src/tools/build-map.ts"

/**
 * The maps of `root`'s `pnpm maps`, as [directory, file]: one for each run of `node … BUILD` in its
 * script, by its `--region`; none without the script. A run whose region this checkout's region
 * list lacks (the worktree's may be newer) goes in `unknown`, as its arguments. Throws on a script
 * that runs no BUILD, whose maps this cannot tell.
 */
const builtByMaps = (
  root: string,
): {
  readonly maps: ReadonlyArray<readonly [string, string]>
  readonly unknown: ReadonlyArray<string>
} => {
  const { scripts } = v.parse(
    PackageSchema,
    JSON.parse(readFileSync(join(root, "package.json"), "utf8")),
  )
  if (scripts?.maps === undefined) return { maps: [], unknown: [] }
  const runs = scripts.maps
    .split("&&")
    .map((run) => run.trim().split(/\s+/))
    .filter((words) => words.includes(BUILD))
  if (runs.length === 0)
    throw new Error(`pnpm maps in ${root} runs no ${BUILD}, so the maps it builds are unknown`)
  const maps: Array<readonly [string, string]> = [],
    unknown: Array<string> = []
  for (const words of runs) {
    const args = words.slice(words.indexOf(BUILD) + 1)
    try {
      const region = regionFromArgs(args)
      maps.push([mapDir(region), region.file])
    } catch {
      unknown.push(args.join(" "))
    }
  }
  return { maps, unknown }
}

/** The maps checkout `from` has built, as [directory, file]. */
const held = (from: string): Array<readonly [string, string]> =>
  MAP_DIRS.flatMap((dir) =>
    (existsSync(join(from, dir)) ? readdirSync(join(from, dir)) : [])
      .filter((name) => name.endsWith(".bin"))
      .map((name) => [dir, name.slice(0, -".bin".length)] as const),
  )

/**
 * Copies into the worktree `to` each map its `pnpm maps` builds or checkout `from` has built, from
 * `from` or else the first of `others` whose stamp allows it; one line a map.
 */
export const copyMaps = (
  from: string | undefined,
  others: ReadonlyArray<string>,
  to: string,
): Array<string> => {
  const sources = from === undefined ? others : [from, ...others]
  const { head, dirty } = stampNow(to)
  // Each stamp's staleness once: many worktrees' maps share a commit, and each test diffs the inputs.
  const known = new Map<string, string | undefined>()
  const stale = (stamp: Stamp) => {
    const key = `${stamp.head} ${stamp.dirty}`
    if (!known.has(key)) known.set(key, staleness(stamp, to, head))
    return known.get(key)
  }
  const { maps, unknown } = builtByMaps(to)
  const names = new Map(
    [...maps, ...(from === undefined ? [] : held(from))].map((map) => [map.join("/"), map]),
  )
  return [
    ...[...names.values()]
      .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
      .map(([dir, file]) => {
        const line = dirty
          ? "rebuild needed: the worktree's map inputs differ from its HEAD's, so its map is left as it is"
          : copyMap(sources, to, dir, file, stale)
        return `${dir}/${file}: ${line}`
      }),
    ...unknown.map(
      (run) => `${run}: rebuild needed: this checkout's stream-setup does not know that region`,
    ),
  ]
}

/** Every other worktree of the repository `to` belongs to, its main checkout included, as `git worktree list` gives them. */
export const siblings = (to: string): Array<string> => {
  const self = realpathSync(to)
  return execFileSync("git", ["worktree", "list", "--porcelain"], { cwd: to, encoding: "utf8" })
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length))
    .filter((dir) => existsSync(dir) && realpathSync(dir) !== self)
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
  const others = siblings(to).filter(
    (dir) => from === undefined || realpathSync(dir) !== realpathSync(from),
  )
  const pnpm = (...args: ReadonlyArray<string>) =>
    execFileSync("pnpm", args, { cwd: to, stdio: "inherit" })
  pnpm("install", "--frozen-lockfile")
  console.log(fillRaw(from ?? others.find((dir) => existsSync(join(dir, "data/raw"))), to))
  pnpm("fetch-raw")
  const lines = copyMaps(from, others, to)
  for (const line of lines) console.log(line)
  if (lines.some((line) => line.includes("rebuild needed")))
    console.log(`Run pnpm maps in ${to} before the tests, lint or the dev server read the maps.`)
}
