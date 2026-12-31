import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"

import { passStore, readsOf, split, states } from "../test-memo.ts"
import { tempDir, write } from "./git-repo.ts"

const NONE: ReadonlySet<string> = new Set()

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
    `@${root}/src/a.ts`,
    `&${root}/src/tools/bake-worker.ts`,
    `${root}/README.md`,
    `${root}/data/../README.md`,
    hosts,
    join(tempDir("own-"), "scratch.bin"),
    `${root}/node_modules/.cache/node-compile/x`,
  ]
  // A thread's code is a file read though the bundle names its module, which may have dropped it as unread.
  const modules = new Set(["src/a.ts", "src/tools/bake-worker.ts"])
  assert.deepEqual(readsOf(lines, root, modules, Date.now()), {
    reads: [hosts, "README.md", "src/tools/bake-worker.ts"],
  })
  const under = tempDir("checkout-")
  assert.deepEqual(
    readsOf([`${under}/README.md`], under, NONE, Date.now()),
    { reads: ["README.md"] },
    "a checkout in the temporary directory reads its own files",
  )
})

test("a pass is not kept for a test that starts another program, runs a thread unseen, or loads or reads a file changed as it ran", () => {
  const root = resolve(import.meta.dirname, "../../..")
  const why = (lines: ReadonlyArray<string>, since = Date.now()) => {
    const found = readsOf(lines, root, new Set(["src/tools/store.ts"]), since)
    return "why" in found ? found.why : undefined
  }
  assert.equal(why(["!it runs git", `${root}/README.md`]), "it runs git")
  assert.equal(why([`${root}/README.md`], 0), "README.md changed as it ran")
  assert.equal(why([`${root}/README.md`]), undefined)
  assert.equal(why([`@${root}/src/tools/store.ts`], 0), "src/tools/store.ts changed as it ran")
  assert.equal(why([`${root}/docs/adr/**`], 0), "docs/adr/** changed as it ran")
  assert.equal(why([">", ">", "<", "<"]), undefined)
  assert.equal(why([">", ">", "<"]), "it runs a thread or a process whose reads are not seen")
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

test("the oldest versions of a test are pruned, and what cannot be read", () => {
  const dir = join(tempDir("passes-"), "tests")
  mkdirSync(dir)
  const entry = (file: string, at: number) =>
    JSON.stringify({ file, at, passes: [{ reads: [], state: "s", ms: 1 }] })
  for (let k = 0; k < 10; k++) writeFileSync(join(dir, `a${k}.json`), entry("a.map-test.ts", k))
  writeFileSync(join(dir, "b.json"), entry("b.map-test.ts", 0))
  writeFileSync(join(dir, "cut.json"), "{")
  passStore(dir).prune()
  assert.deepEqual(readdirSync(dir).sort(), [
    ...[2, 3, 4, 5, 6, 7, 8, 9].map((k) => `a${k}.json`),
    "b.json",
  ])
})

/** Runs `program` under the recorder: the lines it wrote down, and the program's output. */
const recorded = (program: string) => {
  const records = tempDir("records-"),
    preload = pathToFileURL(join(import.meta.dirname, "../test-reads.ts")).href
  const output = execFileSync(process.execPath, [program], {
    encoding: "utf8",
    env: { ...process.env, TEST_READS_DIR: records, NODE_OPTIONS: `--import ${preload}` },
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
  const inDir = (prefix: string) =>
    [...new Set(lines.filter((line) => line.startsWith(`${prefix}${dir}`)))]
      .map((line) => line.slice(prefix.length + dir.length + 1))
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
