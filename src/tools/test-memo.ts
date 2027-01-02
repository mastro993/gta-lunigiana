// Runs test files with node's test runner, but those that passed before on the same code and files:
// what a test does is set by its program, so a pass holds until that changes, as Bazel and Go keep
// passes (docs/adr/0015-keep-the-passes-of-slow-tests.md). Run: node src/tools/test-memo.ts <glob>…
// [--concurrency N] [--shard i/n] [--fresh]  (pnpm test, pnpm test:long, pnpm test:map).
//
// A pass is kept in the store (store.ts) under the test file's code key (`programCode`: its bundle,
// so a comment or a type moves none) and its path, which it may read files from, this runner's own
// code (what an older recorder missed vouches for nothing), node's version, the machine's kind and CI's flag, with every
// file it read as it ran and what was in it (test-reads.ts): the map's tiles, a raw input, another
// checkout's nothing. A run looks its files up by that key, hashes what the pass read, and skips
// the test when all is as it was. A failure is never kept, that of a file whose tests all passed but
// whose process failed after them included; nor a pass whose test starts a program other than node,
// runs a thread or a process the recorder did not see, or loads or reads a file changed or replaced
// since the run began. --fresh runs every file all the same.
//
// With --shard i/n, as on CI's runners, each shard runs the files left after the skips that the
// longest-first split gives it, by the times the passes before took: every shard reads the same
// passes, so between them they run each file once.
import {
  globSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { availableParallelism, tmpdir } from "node:os"
import { isAbsolute, join, relative, resolve, sep } from "node:path"
import { run } from "node:test"
import { spec } from "node:test/reporters"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

import * as v from "valibot"

import { digest, type ProgramCode } from "./code-key.ts"
import { codesOf, RECORD } from "./code-keys.ts"
import { digestOfFile } from "./file-digest.ts"
import { storeDir } from "./store.ts"

/** The repository whose tests run: this script's own, but in its own tests. */
const ROOT = process.cwd()

/** A pass: the paths the test read, from the repository's root (or absolute, outside it), sorted, the SHA-256 of what was there (`stateOf`), and how long it took, ms. */
const PassSchema = v.object({ reads: v.array(v.string()), state: v.string(), ms: v.number() })
type Pass = v.InferOutput<typeof PassSchema>
/** What the store keeps for one version of a test's code: the test file's path, when it last passed, ms since the epoch, and its newest passes, one a state of what it read. */
const EntrySchema = v.object({ file: v.string(), at: v.number(), passes: v.array(PassSchema) })

/** Passes kept for one version of a test's code: one a map it passed on, on as many branches. */
const PASSES = 8
/** Versions of a test file's code whose passes are kept, those that passed last. */
const VERSIONS = 8

/** What ends the path of a folder read with all that is under it (test-reads.ts), on every system. */
const UNDER = "/**"
/**
 * V8's flags for a test's process. Buffers outside the heap count in the heap's growth, where V8
 * would start a full collection for every 64 MB of them: half the CPU of the map tests that read
 * every tile (docs/architecture/checks-map-tests.md).
 */
const FLAGS = ["--external-memory-accounted-in-global-limit"]

/** The path a read names, from `root`, and whether it is a folder's with all under it: `UNDER` comes off first, as resolving the path would turn it into `\**` on Windows. */
const located = (read: string, root = ""): readonly [path: string, under: boolean] => {
  const under = read.endsWith(UNDER)
  return [resolve(root, under ? read.slice(0, -UNDER.length) : read), under]
}

/** What is at `path`: a file's SHA-256, a directory's names (`under`, of all under it), or that nothing is. */
const stateOf = (path: string, under: boolean): string => {
  try {
    if (under)
      return `under ${digest(readdirSync(path, { recursive: true, encoding: "utf8" }).sort())}`
    if (statSync(path).isDirectory()) return `dir ${digest(readdirSync(path).sort())}`
    return digestOfFile(path).sha256
  } catch {
    return "none"
  }
}

/**
 * Whether what is at `path` was written since `since`, ms (`under`, it or a folder under it), or is not
 * the file of inode `was`, the one the test read. Not by its ctime, which a hard link to it made or
 * dropped elsewhere moves too: pnpm links one copy of each package's file into every checkout of the
 * machine, so an install in one would void the passes of the tests running in all the others.
 */
const changed = (path: string, under: boolean, was: string, since: number): boolean => {
  const { ino, mtimeNs } = statSync(path, { bigint: true })
  if (String(ino) !== was || mtimeNs > BigInt(since) * 1_000_000n) return true
  return (
    under &&
    readdirSync(path, { recursive: true, withFileTypes: true }).some(
      (at) => at.isDirectory() && statSync(join(at.parentPath, at.name)).mtimeMs > since,
    )
  )
}

/** What is at a list of paths from `root` as one SHA-256, each path's `stateOf` worked out once: many tests read the same tiles. */
export const states = (root: string) => {
  const known = new Map<string, string>()
  return (paths: ReadonlyArray<string>): string =>
    digest(
      paths.map((path) => {
        let state = known.get(path)
        if (state === undefined) known.set(path, (state = stateOf(...located(path, root))))
        return state
      }),
    )
}

/**
 * The paths a test in the repository at `root` read, from its record `lines` (test-reads.ts), and
 * those of its program's `modules` it loaded; or why its pass cannot be kept: `since` is when the run
 * began, before the program's code was read, ms.
 */
export const readsOf = (
  lines: ReadonlyArray<string>,
  root: string,
  modules: ReadonlySet<string>,
  since: number,
): { readonly reads: Array<string>; readonly loaded: Array<string> } | { readonly why: string } => {
  const why = lines.find((line) => line.startsWith("!"))
  if (why !== undefined) return { why: why.slice(1) }
  const count = (mark: string) => lines.filter((line) => line === mark).length
  if (count(">") > count("<"))
    return { why: "it runs a thread or a process whose reads are not seen" }
  const temp = [tmpdir(), "/tmp", "/private/tmp", `/private${tmpdir()}`],
    reads = new Set<string>(),
    loaded = new Set<string>()
  for (const line of new Set(lines)) {
    if (line === ">" || line === "<") continue
    const own = line.startsWith("@"),
      end = line.lastIndexOf("\t"),
      was = line.slice(end + 1),
      [path, under] = located(line.slice(own || line.startsWith("&") ? 1 : 0, end)),
      // the root itself is ".", so that it can take `UNDER`
      at = relative(root, path).split(sep).join("/") || "."
    // The recorder is no part of the test.
    if (at === "src/tools/test-reads.ts") continue
    // A test's own temporary files, but not a checkout's that lies among them, and node's own (its
    // compile cache).
    // On Windows a path on another drive has no relative one.
    const outside = at.startsWith("..") || isAbsolute(at)
    if (outside && temp.some((dir) => path.startsWith(dir))) continue
    if (path.includes(`${sep}node_modules${sep}.cache${sep}`)) continue
    const key = (outside ? path : at) + (under ? UNDER : "")
    let other: boolean
    try {
      other = changed(path, under, was, since)
    } catch {
      other = was !== "" // Nothing there: its absence is what the test read, unless something was.
    }
    if (other) return { why: `${key} changed as it ran` }
    // The bundle holds what the test's own thread loads.
    if (own && modules.has(at)) loaded.add(key)
    else reads.add(key)
  }
  return { reads: [...reads].sort(), loaded: [...loaded].sort() }
}

/** `files` split between `of` shards by the time each takes (`ms`), the longest first, each to the shard with the least so far; ties go by path. */
export const split = (
  files: ReadonlyArray<{ readonly file: string; readonly ms: number }>,
  of: number,
): Array<Array<string>> => {
  const shards = Array.from({ length: of }, () => ({ ms: 0, files: [] as Array<string> }))
  for (const { file, ms } of [...files].sort((a, b) => b.ms - a.ms || (a.file < b.file ? -1 : 1))) {
    const least = shards.reduce((a, b) => (b.ms < a.ms ? b : a))
    least.files.push(file)
    least.ms += ms
  }
  return shards.map((shard) => shard.files)
}

/** The passes kept in the directory `dir`. */
export const passStore = (dir: string) => {
  const read = (path: string) => {
    try {
      return v.parse(EntrySchema, JSON.parse(readFileSync(path, "utf8")))
    } catch {
      return undefined // none, or one cut short
    }
  }
  /** Every entry, the newest first. */
  const entries = () =>
    globSync("*.json", { cwd: dir, exclude: [`${RECORD}*`] })
      .map((name) => ({ name, entry: read(join(dir, name)) }))
      .sort((a, b) => (b.entry?.at ?? 0) - (a.entry?.at ?? 0) || (a.name < b.name ? -1 : 1))
  return {
    passes: (key: string): ReadonlyArray<Pass> => read(join(dir, `${key}.json`))?.passes ?? [],
    keep: (key: string, file: string, pass: Pass): void => {
      const path = join(dir, `${key}.json`),
        others = (read(path)?.passes ?? []).filter(({ state }) => state !== pass.state)
      mkdirSync(dir, { recursive: true })
      writeFileSync(
        path,
        JSON.stringify({ file, at: Date.now(), passes: [pass, ...others].slice(0, PASSES) }),
      )
    },
    /** Deletes all but the `VERSIONS` newest entries of each test file, and those it cannot read. */
    prune: (): void => {
      const kept = new Map<string, number>()
      for (const { name, entry } of entries()) {
        const count = entry === undefined ? VERSIONS : (kept.get(entry.file) ?? 0)
        if (count >= VERSIONS) rmSync(join(dir, name), { force: true }) // another run may prune at once
        else kept.set(entry!.file, count + 1)
      }
    },
    /** How long each test file took when it last passed, whatever its code was, ms, by path. */
    times: (): Map<string, number> => {
      const times = new Map<string, number>()
      for (const { entry } of entries())
        if (entry?.passes[0] !== undefined && !times.has(entry.file))
          times.set(entry.file, entry.passes[0].ms)
      return times
    },
  }
}

if (import.meta.main) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      concurrency: { type: "string" },
      shard: { type: "string" },
      fresh: { type: "boolean" },
      prune: { type: "boolean" },
    },
  })
  if (values.prune === true) {
    passStore(join(storeDir()!, "tests")).prune()
    process.exit()
  }
  // Before any code is read: an edit between a test's hash and its run is one made as it ran.
  const since = Date.now()
  // `/`-separated, as `keep` names a file and the passes hold it: the glob gives `\` on Windows.
  const files = globSync(positionals, { cwd: ROOT })
      .map((file) => file.split(sep).join("/"))
      .sort(),
    [shard, of] = (values.shard ?? "1/1").split("/").map(Number),
    store = storeDir(),
    dir = join(store ?? join(ROOT, "node_modules/.cache"), "tests"),
    kept = store === undefined ? undefined : passStore(dir)
  /** The files whose passes are not kept, and why. */
  const unkept: Array<string> = []
  if (files.length === 0) throw new Error(`no test file matches ${positionals.join(" ")}`)
  const stateNow = states(ROOT),
    runner = ["code-keys.ts", "test-memo.ts", "test-reads.ts"].map((name) =>
      relative(ROOT, join(import.meta.dirname, name)),
    ),
    // Beside the passes, so CI hands the codes on from run to run with them.
    codes = codesOf(ROOT, [...runner, ...files], stateNow, dir)
  const here = [process.version, process.platform, process.arch, process.env["CI"] ?? ""]
  for (const [k, path] of runner.entries()) {
    if (codes[k] === null) throw new Error(`${path}: its code cannot be followed`)
    here.push(codes[k]!.key)
  }
  /** Each file's key and modules; none for one whose code the bundler cannot follow, which runs every time. */
  const code = new Map<string, ProgramCode>()
  for (const [k, file] of files.entries()) {
    const found = codes[runner.length + k]
    if (found === null || found === undefined) unkept.push(`${file}: its code cannot be followed`)
    else
      code.set(file, { key: digest([found.key, file, ...here]), modules: new Set(found.modules) })
  }
  const passed = (file: string) =>
    values.fresh !== true &&
    code.has(file) &&
    (kept?.passes(code.get(file)!.key) ?? []).some(({ reads, state }) => stateNow(reads) === state)
  const left = files.filter((file) => !passed(file)),
    times = kept?.times() ?? new Map<string, number>(),
    known = [...times.values()].sort((a, b) => a - b),
    median = known[known.length >> 1] ?? 1
  const mine = split(
    left.map((file) => ({ file, ms: times.get(file) ?? median })),
    of!,
  )[shard! - 1]!
  console.log(
    `${files.length - left.length} of ${files.length} test files passed before on the same code and files (--fresh runs them again); running ${mine.length}${of === 1 ? "" : ` in shard ${shard} of ${of}`}`,
  )
  if (mine.length > 0) {
    const records = mkdtempSync(join(tmpdir(), "test-reads-"))
    process.on("exit", () => rmSync(records, { recursive: true, force: true }))
    const recordOf = (file: string) => join(records, encodeURIComponent(join(ROOT, file)))
    const preload = pathToFileURL(join(import.meta.dirname, "test-reads.ts")).href
    const tests = run({
      files: mine.map((file) => join(ROOT, file)),
      concurrency: Number(values.concurrency ?? Math.max(1, availableParallelism() - 1)),
      execArgv: FLAGS,
      env: {
        ...process.env,
        TEST_READS_DIR: records,
        NODE_OPTIONS: `${process.env["NODE_OPTIONS"] ?? ""} --import ${preload}`,
      },
    })
    /** How long each file took whose tests passed, ms, and the files whose process ended well: a pass is both, told in either order. */
    const good = new Map<string, number>(),
      ended = new Set<string>()
    const keep = (file: string) => {
      const ms = good.get(file),
        path = relative(ROOT, file).split(sep).join("/"),
        program = code.get(path)
      if (ms === undefined || !ended.has(file) || kept === undefined || program === undefined)
        return
      const lines = readFileSync(recordOf(path), "utf8")
        .split("\n")
        .filter((l) => l !== "")
      const found = readsOf(lines, ROOT, program.modules, since),
        // Each test's own: a map may be put in place between two tests that read it.
        stateAfter = states(ROOT)
      if ("why" in found) unkept.push(`${path}: ${found.why}`)
      // A package put in place since its code was keyed keeps the times of the store it is linked from.
      else if (stateAfter(found.loaded) === stateNow(found.loaded))
        kept.keep(program.key, path, { reads: found.reads, state: stateAfter(found.reads), ms })
      else unkept.push(`${path}: its code changed before it ran`)
    }
    tests.on("test:summary", ({ file, success, duration_ms: ms, counts }) => {
      if (file === undefined) {
        if (!success) process.exitCode = 1
      } else if (success && counts.passed > 0) {
        good.set(file, ms)
        keep(file)
      }
    })
    // A file completes, under its own path as a name, once its process has: with an error when that
    // failed, though every test in it passed (an exit code, a throw as it ended).
    tests.on("test:complete", ({ name, file, details }) => {
      if (file === undefined || name !== file || details.error !== undefined) return
      ended.add(file)
      keep(file)
    })
    tests.compose(new spec()).pipe(process.stdout)
    process.on("exit", () => {
      kept?.prune()
      if (unkept.length > 0)
        console.log(`passes not kept, so these run every time:\n${unkept.sort().join("\n")}`)
    })
  }
}
