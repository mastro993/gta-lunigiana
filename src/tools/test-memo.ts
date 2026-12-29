// Runs test files with node's test runner, but those that passed before on the same code and files:
// what a test does is set by its program, so a pass holds until that changes, as Bazel and Go keep
// passes (docs/adr/0015-keep-the-passes-of-slow-tests.md). Run: node src/tools/test-memo.ts <glob>…
// [--concurrency N] [--shard i/n] [--fresh]  (pnpm test:long, pnpm test:map).
//
// A pass is kept in the store (store.ts) under the test file's code key (`programCode`: its bundle,
// so a comment or a type moves none), this runner's own code (what an older recorder missed vouches
// for nothing), node's version, the machine's kind and CI's flag, with every
// file it read as it ran and what was in it (test-reads.ts): the map's tiles, a raw input, another
// checkout's nothing. A run looks its files up by that key, hashes what the pass read, and skips
// the test when all is as it was. A failure is never kept, nor a pass whose test starts a program
// other than node or read a file changed since the run began. --fresh runs every file all the same.
//
// With --shard i/n, as on CI's runners, each shard runs the files left after the skips that the
// longest-first split gives it, by the times the passes before took: every shard reads the same
// passes, so between them they run each file once.
import { createHash } from "node:crypto"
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
import { join, relative, resolve, sep } from "node:path"
import { run } from "node:test"
import { spec } from "node:test/reporters"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

import * as v from "valibot"

import { codeKey, digest, type ProgramCode, programCode } from "./code-key.ts"
import { storeDir } from "./store.ts"

const ROOT = join(import.meta.dirname, "../..")

/** A pass: the paths the test read, from the repository's root (or absolute, outside it), sorted, the SHA-256 of what was there (`stateOf`), and how long it took, ms. */
const PassSchema = v.object({ reads: v.array(v.string()), state: v.string(), ms: v.number() })
type Pass = v.InferOutput<typeof PassSchema>
/** What the store keeps for one version of a test's code: the test file's path, when it last passed, ms since the epoch, and its newest passes, one a state of what it read. */
const EntrySchema = v.object({ file: v.string(), at: v.number(), passes: v.array(PassSchema) })

/** Passes kept for one version of a test's code: one a map it passed on, on as many branches. */
const PASSES = 8
/** Versions of a test file's code whose passes are kept, those that passed last. */
const VERSIONS = 8

/** What is at `path`: a file's SHA-256, a directory's names, or that nothing is. */
const stateOf = (path: string): string => {
  try {
    if (statSync(path).isDirectory()) return `dir ${digest(readdirSync(path).sort())}`
    return createHash("sha256").update(readFileSync(path)).digest("hex")
  } catch {
    return "none"
  }
}

/** What is at a list of paths from `root` as one SHA-256, each path's `stateOf` worked out once: many tests read the same tiles. */
export const states = (root: string) => {
  const known = new Map<string, string>()
  return (paths: ReadonlyArray<string>): string =>
    digest(
      paths.map((path) => {
        let state = known.get(path)
        if (state === undefined) known.set(path, (state = stateOf(resolve(root, path))))
        return state
      }),
    )
}

/**
 * The paths a test in the repository at `root` read, from its record `lines` (test-reads.ts), its
 * program holding `modules`; or why its pass cannot be kept: `since` is when the run began, ms.
 */
export const readsOf = (
  lines: ReadonlyArray<string>,
  root: string,
  modules: ReadonlySet<string>,
  since: number,
): { readonly reads: Array<string> } | { readonly why: string } => {
  const why = lines.find((line) => line.startsWith("!"))
  if (why !== undefined) return { why: why.slice(1) }
  const temp = [tmpdir(), "/tmp", "/private/tmp", `/private${tmpdir()}`],
    reads = new Set<string>()
  for (const line of new Set(lines)) {
    const loaded = line.startsWith("@"),
      path = resolve(loaded ? line.slice(1) : line),
      at = relative(root, path).split(sep).join("/")
    // The bundle holds what its modules do, and the recorder is no part of the test. A module only a
    // process or a thread the test started loads is a file it read, its text and all.
    if (loaded && (modules.has(at) || at === "src/tools/test-reads.ts")) continue
    // A test's own temporary files, but not a checkout's that lies among them, and node's own (its
    // compile cache).
    const outside = at.startsWith("..")
    if (outside && temp.some((dir) => path.startsWith(dir))) continue
    if (path.includes("/node_modules/.cache/")) continue
    const key = outside ? path : at
    try {
      if (statSync(path).ctimeMs > since) return { why: `${key} changed as it ran` }
    } catch {
      // Nothing there: its absence is what the test read.
    }
    reads.add(key)
  }
  return { reads: [...reads].sort() }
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
    globSync("*.json", { cwd: dir })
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
        if (count >= VERSIONS) rmSync(join(dir, name))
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
  const files = globSync(positionals, { cwd: ROOT }).sort(),
    [shard, of] = (values.shard ?? "1/1").split("/").map(Number),
    store = storeDir(),
    kept = store === undefined ? undefined : passStore(join(store, "tests")),
    runner = await Promise.all(
      ["test-memo.ts", "test-reads.ts"].map((f) => codeKey(`src/tools/${f}`, ROOT)),
    ),
    here = [...runner, process.version, process.platform, process.arch, process.env["CI"] ?? ""]
  /** The files whose passes are not kept, and why. */
  const unkept: Array<string> = []
  if (files.length === 0) throw new Error(`no test file matches ${positionals.join(" ")}`)
  /** Each file's key and modules; none for one whose code the bundler cannot follow, which runs every time. */
  const code = new Map<string, ProgramCode>()
  await Promise.all(
    files.map(async (file) => {
      try {
        const { key, modules } = await programCode(file, ROOT)
        code.set(file, { key: digest([key, ...here]), modules })
      } catch {
        unkept.push(`${file}: its code cannot be followed`)
      }
    }),
  )
  const stateNow = states(ROOT)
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
    const since = Date.now(),
      stateAfter = states(ROOT)
    const tests = run({
      files: mine.map((file) => join(ROOT, file)),
      concurrency: Number(values.concurrency ?? Math.max(1, availableParallelism() - 1)),
      env: {
        ...process.env,
        TEST_READS_DIR: records,
        NODE_OPTIONS: `${process.env["NODE_OPTIONS"] ?? ""} --import ${preload}`,
      },
    })
    tests.on("test:summary", ({ file, success, duration_ms: ms, counts }) => {
      if (file === undefined) {
        if (!success) process.exitCode = 1
        return
      }
      if (!success || kept === undefined || counts.passed === 0) return
      const path = relative(ROOT, file).split(sep).join("/"),
        program = code.get(path)
      if (program === undefined) return
      const lines = readFileSync(recordOf(path), "utf8")
        .split("\n")
        .filter((l) => l !== "")
      const found = readsOf(lines, ROOT, program.modules, since)
      if ("reads" in found)
        kept.keep(program.key, path, { reads: found.reads, state: stateAfter(found.reads), ms })
      else unkept.push(`${path}: ${found.why}`)
    })
    tests.compose(new spec()).pipe(process.stdout)
    process.on("exit", () => {
      kept?.prune()
      if (unkept.length > 0)
        console.log(`passes not kept, so these run every time:\n${unkept.sort().join("\n")}`)
    })
  }
}
