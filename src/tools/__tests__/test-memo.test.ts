import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs"
import { join, resolve } from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"

import { passStore, readsOf, split, states } from "../test-memo.ts"
import { tempDir, write } from "./git-repo.ts"

const NONE: ReadonlySet<string> = new Set()

/** The recorder's line for `path`, after its mark, asked for now (test-reads.ts). */
const asked = (path: string, mark = "") =>
  `${mark}${path}\t${statSync(path, { bigint: true, throwIfNoEntry: false })?.ino ?? ""}`

test("the shards take every file once, the longest first, each to the shard with the least", () => {
  const files = [
    { file: "a", ms: 1 },
    { file: "b", ms: 9 },
    { file: "c", ms: 5 },
    { file: "d", ms: 5 },
    { file: "e", ms: 2 },
  ]
  assert.deepEqual(split(files, 2), [
    ["b", "e"],
    ["c", "d", "a"],
  ])
  // The same split whatever the order the files come in: every shard works it out on its own.
  assert.deepEqual(split(files.toReversed(), 2), split(files, 2))
  assert.deepEqual(split([], 3), [[], [], []])
})

test("the state of what a test read moves with a file, a folder's names and a file that comes to be", () => {
  const root = tempDir("memo-"),
    reads = ["map/0_0.bin", "map", "missing.bin", "src/**"]
  write(root, { "map/0_0.bin": "tile", "other.bin": "other", "src/render/a.ts": "" })
  const now = () => states(root)(reads)
  const before = now()
  assert.equal(now(), before)
  write(root, { "other.bin": "changed" })
  assert.equal(now(), before)
  for (const path of ["map/0_0.bin", "map/1_0.bin", "missing.bin", "src/render/b.ts"]) {
    const last = now()
    write(root, { [path]: "new" })
    assert.notEqual(now(), last, path)
  }
})

test("a test's reads are the files of its repository and beyond it, a worker's code among them, but not its own modules nor its temporary files", () => {
  const root = resolve(import.meta.dirname, "../../.."),
    // A file beyond the repository: C:\etc\hosts on Windows.
    hosts = resolve("/etc/hosts")
  const lines = [
    asked(`${root}/src/a.ts`, "@"),
    asked(`${root}/src/tools/bake-worker.ts`, "&"),
    asked(`${root}/README.md`),
    asked(`${root}/data/../README.md`),
    asked(hosts),
    asked(join(tempDir("own-"), "scratch.bin")),
    asked(`${root}/node_modules/.cache/node-compile/x`),
  ]
  // A thread's code is a file read though the bundle names its module, which may have dropped it as unread.
  const modules = new Set(["src/a.ts", "src/tools/bake-worker.ts"])
  assert.deepEqual(readsOf(lines, root, modules, Date.now()), {
    reads: [hosts, "README.md", "src/tools/bake-worker.ts"],
    loaded: ["src/a.ts"],
  })
  const under = tempDir("checkout-")
  assert.deepEqual(
    readsOf([asked(`${under}/README.md`)], under, NONE, Date.now()),
    { reads: ["README.md"], loaded: [] },
    "a checkout in the temporary directory reads its own files",
  )
})

test("a pass is not kept for a test that starts another program, runs a thread unseen, or loads or reads a file changed as it ran", () => {
  const root = resolve(import.meta.dirname, "../../..")
  const why = (lines: ReadonlyArray<string>, since = Date.now()) => {
    const found = readsOf(lines, root, new Set(["src/tools/store.ts"]), since)
    return "why" in found ? found.why : undefined
  }
  const readme = asked(`${root}/README.md`)
  assert.equal(why(["!it runs git", readme]), "it runs git")
  assert.equal(why([readme], 0), "README.md changed as it ran")
  assert.equal(why([readme]), undefined)
  assert.equal(
    why([asked(`${root}/src/tools/store.ts`, "@")], 0),
    "src/tools/store.ts changed as it ran",
  )
  assert.equal(why([`${root}/gone.json\t`]), undefined, "asked for, and never there")
  assert.equal(why([`${root}/gone.json\t7`]), "gone.json changed as it ran", "read, then gone")
  assert.equal(why([">", ">", "<", "<"]), undefined)
  assert.equal(why([">", ">", "<"]), "it runs a thread or a process whose reads are not seen")
})

test("a file a test read has changed once it is written or another stands in its place, not when a link to it is made or dropped elsewhere", () => {
  const root = tempDir("memo-"),
    file = join(root, "three.js"),
    old = new Date(2020, 0)
  const put = (path: string, text: string) => {
    write(root, { [path]: text })
    utimesSync(join(root, path), old, old)
  }
  put("three.js", "one")
  // Before the write below by more than the file system's clock lags this one's.
  const since = Date.now() - 1000,
    line = asked(file)
  const kept = () => "reads" in readsOf([line], root, NONE, since)
  // What `pnpm install` in another checkout does to the packages the two share, and deleting that checkout.
  linkSync(file, join(root, "elsewhere.js"))
  assert.ok(kept(), "linked elsewhere")
  rmSync(join(root, "elsewhere.js"))
  assert.ok(kept(), "that link dropped")
  // As a map put in place does, whose files keep the time they were built at.
  put("newer.js", "two")
  renameSync(join(root, "newer.js"), file)
  assert.ok(!kept(), "another file, as old, in its place")
  assert.deepEqual(readsOf([asked(file)], root, NONE, since), { reads: ["three.js"], loaded: [] })
  write(root, { "three.js": "three" })
  assert.deepEqual(readsOf([asked(file)], root, NONE, since), {
    why: "three.js changed as it ran",
  })
})

test("a folder a test listed with all under it has changed once a file comes to any folder of it", () => {
  const root = tempDir("memo-"),
    old = new Date(2020, 0)
  write(root, { "render/a.ts": "", "render/buildings/b.ts": "" })
  for (const folder of ["render/buildings", "render"]) utimesSync(join(root, folder), old, old)
  // Before the file comes by more than the file system's clock lags this one's.
  const since = Date.now() - 1000,
    line = asked(join(root, "render")).replace("\t", "/**\t")
  const found = () => readsOf([line], root, NONE, since)
  assert.deepEqual(found(), { reads: ["render/**"], loaded: [] })
  write(root, { "render/buildings/c.ts": "" })
  assert.deepEqual(found(), { why: "render/** changed as it ran" })
})

test("passes are kept by the version of a test's code, one a state of what it read, the newest first", () => {
  const dir = join(tempDir("passes-"), "tests"),
    kept = passStore(dir)
  assert.deepEqual(kept.passes("v1"), [])
  kept.keep("v1", "a.map-test.ts", { reads: ["map"], state: "s1", ms: 100 })
  kept.keep("v1", "a.map-test.ts", { reads: ["map"], state: "s2", ms: 200 })
  kept.keep("v1", "a.map-test.ts", { reads: ["map"], state: "s1", ms: 300 })
  assert.deepEqual(
    kept.passes("v1").map(({ state, ms }) => [state, ms]),
    [
      ["s1", 300],
      ["s2", 200],
    ],
  )
  assert.deepEqual([...kept.times()], [["a.map-test.ts", 300]])
  writeFileSync(join(dir, "v2.json"), '{"file":"a.map-t')
  assert.deepEqual(kept.passes("v2"), [], "a file cut short holds no pass")
})

test("the oldest versions of a test are pruned, and what cannot be read, but no code key's record", () => {
  const dir = join(tempDir("passes-"), "tests")
  mkdirSync(dir)
  const entry = (file: string, at: number) =>
    JSON.stringify({ file, at, passes: [{ reads: [], state: "s", ms: 1 }] })
  for (let k = 0; k < 10; k++) writeFileSync(join(dir, `a${k}.json`), entry("a.map-test.ts", k))
  writeFileSync(join(dir, "b.json"), entry("b.map-test.ts", 0))
  writeFileSync(join(dir, "cut.json"), "{")
  writeFileSync(join(dir, "code-a.map-test.ts.json"), "[]")
  passStore(dir).prune()
  assert.deepEqual(readdirSync(dir).sort(), [
    ...[2, 3, 4, 5, 6, 7, 8, 9].map((k) => `a${k}.json`),
    "b.json",
    "code-a.map-test.ts.json",
  ])
})

/** Runs `program` under the recorder: the lines it wrote down, and the program's output. */
const recorded = (program: string) => {
  const records = tempDir("records-"),
    preload = pathToFileURL(join(import.meta.dirname, "../test-reads.ts")).href,
    // This file's own recorder names its record here for what it starts, and the program is a test of its own.
    { TEST_READS: _, ...env } = process.env
  const output = execFileSync(process.execPath, [program], {
    encoding: "utf8",
    env: { ...env, TEST_READS_DIR: records, NODE_OPTIONS: `--import ${preload}` },
  })
  const files = readdirSync(records)
  assert.deepEqual(files, [encodeURIComponent(program)])
  return { lines: readFileSync(join(records, files[0]!), "utf8").split("\n"), output }
}

test("the recorder writes down what a test and the node processes and threads it starts read, and the code of those it starts", () => {
  // A module's own URL names the folder macOS's temporary one is a link to.
  const dir = realpathSync(tempDir("recorder-")),
    // A path in the programs' code, whose backslashes on Windows a string literal would take for escapes.
    at = (name: string) => JSON.stringify(join(dir, name))
  write(dir, {
    "test.mjs": `import { readFileSync, existsSync } from "node:fs"
import { fork } from "node:child_process"
import { Worker } from "node:worker_threads"
import "./module.mjs"
readFileSync(new URL("./own.bin", import.meta.url))
existsSync(${at("missing.bin")})
process.getBuiltinModule("node:fs").readFileSync(${at("builtin.bin")})
fork(${at("child.mjs")}, { execArgv: [] })
new Worker(${at("thread.mjs")})`,
    "module.mjs": "",
    "child.mjs": `import { readFile } from "node:fs/promises"
await readFile(${at("childs.bin")})
process.kill(process.pid)`,
    "thread.mjs": `import { readdirSync } from "node:fs"
readdirSync(${at("listed")})
readdirSync(${at("listed")}, { recursive: true })`,
    "own.bin": "",
    "builtin.bin": "",
    "childs.bin": "",
    "listed/a": "",
  })
  const { lines } = recorded(join(dir, "test.mjs"))
  // Each path with what stood there as it was asked for; a tree's is its folders' own, asked at the end.
  const paths = lines.map((line) => line.split("\t")[0]!)
  for (const name of ["own.bin", "childs.bin", "missing.bin", "listed"])
    assert.ok(lines.includes(asked(join(dir, name))), name)
  assert.ok(lines.includes(asked(join(dir, "module.mjs"), "@")))
  const inDir = (prefix: string) =>
    [...new Set(paths.filter((path) => path.startsWith(`${prefix}${dir}`)))]
      .map((path) => path.slice(prefix.length + dir.length + 1))
      .sort()
  assert.deepEqual(inDir(""), [
    "builtin.bin",
    "childs.bin",
    "listed",
    "listed/**",
    "missing.bin",
    "own.bin",
  ])
  assert.deepEqual(inDir("@"), ["module.mjs", "test.mjs"])
  assert.deepEqual(inDir("&"), ["child.mjs", "thread.mjs"])
  assert.equal(lines.filter((line) => line === ">").length, 2)
  assert.equal(lines.filter((line) => line === "<").length, 2)
})

test("under the recorder, promisify gives execFile's own promise, and a program started through it is written down", () => {
  const dir = realpathSync(tempDir("recorder-"))
  write(dir, {
    "test.mjs": `import { exec, execFile } from "node:child_process"
import { promisify } from "node:util"
const { stdout } = await promisify(execFile)(process.execPath, ["-p", "6 * 7"])
await promisify(execFile)("true")
await promisify(exec)("test 1 = 1")
process.stdout.write(stdout)`,
  })
  const { lines, output } = recorded(join(dir, "test.mjs"))
  assert.equal(output, "42\n")
  assert.deepEqual(
    lines.filter((line) => line.startsWith("!")),
    ["!it runs true", "!it runs test"],
  )
})
