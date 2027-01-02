// The machine-wide store: what any checkout of the repository downloaded or built, kept past the
// checkout that made it, so a new worktree clones it instead of downloading or building it again.
// Its entries are named by what they hold or are made from (a raw input by its SHA-256, a map by its
// map key), so checkouts on different branches share it and an entry never goes stale. It lives in
// `~/.cache/gta-lunigiana`, or where GTA_LUNIGIANA_STORE says; set empty, that turns it off.
// Everything in it can be deleted at any time.
import { execFileSync } from "node:child_process"
import {
  constants,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
} from "node:fs"
import { homedir, tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"

/** The store's directory, or undefined when GTA_LUNIGIANA_STORE is set empty. */
export const storeDir = (): string | undefined => {
  const named = process.env["GTA_LUNIGIANA_STORE"]
  if (named === undefined) return join(homedir(), ".cache/gta-lunigiana")
  return named === "" ? undefined : resolve(named)
}

/** Paths a `cp` call takes at once: far under the system's limit on a command's length. */
const BATCH = 1000

/** macOS's `cp -c` of `from` into the directory `into`: Node's COPYFILE_FICLONE copies every byte there (3,830 raw inputs, 723 MB: 0.4 s and 1 MB of disk with `cp -c`, 2.2 s and 786 MB with Node). */
const macClone = (from: ReadonlyArray<string>, into: string, links: "-R" | "-RL"): void => {
  for (let k = 0; k < from.length; k += BATCH)
    execFileSync("cp", ["-c", links, ...from.slice(k, k + BATCH), into], { stdio: "pipe" })
}

/**
 * Copies the files or directories `from` into the directory `into`, which exists, under their own
 * names, as files of their own that share their blocks until either is written, where the file
 * system can (APFS, btrfs, XFS).
 */
export const cloneInto = (from: ReadonlyArray<string>, into: string): void => {
  if (process.platform === "darwin") macClone(from, into, "-R")
  else
    for (const path of from) {
      const to = join(into, basename(path))
      // `cpSync` checks a file's two paths and sets its copy's mode: three times a copy's work.
      if (statSync(path).isFile()) copyFileSync(path, to, constants.COPYFILE_FICLONE)
      else cpSync(path, to, { recursive: true, mode: constants.COPYFILE_FICLONE })
    }
}

/** An empty directory beside `path`, on its file system, so what it holds can be renamed to it. */
const tempBeside = (path: string): string => {
  mkdirSync(dirname(path), { recursive: true })
  return mkdtempSync(join(dirname(path), ".tmp-"))
}

/**
 * Deletes `dir`, tried again a few times when it is busy: on Windows a folder another process is
 * deleting at that moment, as two pruning at once both do, refuses its deletion (EPERM) until that
 * one is done.
 */
const drop = (dir: string) => rmSync(dir, { recursive: true, force: true, maxRetries: 5 })

/** How old a temporary folder is when what made it can only have been killed, ms. */
const LEFT_OVER = 24 * 60 * 60 * 1000

/** When `path` was last changed, or undefined where nothing is there: another process may have just deleted it. */
const changed = (path: string): number | undefined =>
  statSync(path, { throwIfNoEntry: false })?.mtimeMs

/** Deletes the temporary folders in `entries` that killed processes left. */
const sweep = (entries: string): void => {
  for (const name of readdirSync(entries).filter((n) => n.startsWith(".tmp-")))
    if (Date.now() - (changed(join(entries, name)) ?? Infinity) > LEFT_OVER)
      drop(join(entries, name))
}

/** Moves `tmp` to `path` unless another process put an entry there first: an entry is written once, whole. */
const settle = (tmp: string, path: string): void => {
  if (existsSync(path)) return
  try {
    renameSync(tmp, path)
  } catch (error) {
    if (!existsSync(path)) throw error
  }
}

/**
 * Keeps in the directory `entries` the files of the directory `dir` that `names` maps to an entry's
 * name (path under `dir` → name), each that it lacks. What a link in `dir` names is copied, not the
 * link, through which the files would be moved out of the folder it names. macOS clones `dir` whole,
 * a call for all its files, and moves those out of the clone; elsewhere each is cloned on its own, as
 * Node's `cpSync` leaves a link inside a folder one, told to follow it or not.
 */
export const keepFiles = (
  dir: string,
  names: ReadonlyMap<string, string>,
  entries: string,
): void => {
  mkdirSync(entries, { recursive: true })
  const held = new Set(readdirSync(entries)),
    missing = [...names].filter(([, name]) => !held.has(name))
  if (missing.length === 0) return
  sweep(entries)
  const tmp = tempBeside(join(entries, "entry"))
  try {
    const mac = process.platform === "darwin"
    if (mac) macClone([dir], tmp, "-RL")
    for (const [path, name] of missing) {
      const clone = mac ? join(tmp, basename(dir), path) : join(tmp, name)
      if (!mac) copyFileSync(join(dir, path), clone, constants.COPYFILE_FICLONE)
      settle(clone, join(entries, name))
    }
  } finally {
    drop(tmp)
  }
}

/**
 * Puts clones of `from` in place of what stands at `to`, each pair's `to` replaced whole: all are
 * cloned before any goes, so a clone that fails changes nothing, and the last goes first and comes
 * back last, so where it stands (a map's tiles, which hold its stamp) they all do.
 */
export const replaceWith = (pairs: ReadonlyArray<readonly [from: string, to: string]>): void => {
  const temps: Array<string> = []
  try {
    const clones = pairs.map(([from, to]) => {
      const tmp = tempBeside(to)
      temps.push(tmp)
      cloneInto([from], tmp)
      return [join(tmp, basename(from)), to] as const
    })
    for (const [, to] of clones.toReversed()) drop(to)
    for (const [clone, to] of clones) renameSync(clone, to)
  } finally {
    for (const tmp of temps) drop(tmp)
  }
}

/** The kinds of entry that are directories made from their inputs, and how many of each the store keeps, those used last. */
const KEPT = { maps: 24, cuts: 8, bakes: 200 } as const

const prune = (entries: string, keep: number): void => {
  sweep(entries)
  const byUse = readdirSync(entries)
    .filter((name) => !name.startsWith("."))
    .flatMap((name) => {
      const used = changed(join(entries, name))
      return used === undefined ? [] : [{ name, used }]
    })
    .sort((a, b) => b.used - a.used)
  for (const { name } of byUse.slice(keep)) drop(join(entries, name))
}

/** The entry of `kind` under `key`, marked as used now; undefined when the store lacks it. */
export const storedEntry = (kind: keyof typeof KEPT, key: string): string | undefined => {
  const store = storeDir(),
    entry = store === undefined ? undefined : join(store, kind, key)
  if (entry === undefined) return undefined
  const now = new Date()
  try {
    utimesSync(entry, now, now)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined
    throw error
  }
  return entry
}

/**
 * The directory that `make` fills from the inputs `key` names: the store's entry when it holds one,
 * else made in an empty directory, which becomes the entry once `make` resolves, whole. With
 * `force` it is made all the same, and takes the entry's place. With the store off, a temporary
 * directory, deleted when the process ends, but not by a signal.
 */
export const madeEntry = async (
  kind: keyof typeof KEPT,
  key: string,
  make: (dir: string) => Promise<void> | void,
  force = false,
): Promise<string> => {
  const held = force ? undefined : storedEntry(kind, key)
  if (held !== undefined) return held
  const store = storeDir(),
    entry = join(store ?? tmpdir(), kind, key),
    tmp =
      store === undefined
        ? mkdtempSync(join(tmpdir(), `gta-lunigiana-${kind}-`))
        : tempBeside(entry)
  if (store === undefined) process.on("exit", () => drop(tmp))
  try {
    await make(tmp)
  } catch (error) {
    drop(tmp)
    throw error
  }
  if (store === undefined) return tmp
  if (force) drop(entry)
  settle(tmp, entry)
  drop(tmp)
  prune(dirname(entry), KEPT[kind])
  return entry
}
