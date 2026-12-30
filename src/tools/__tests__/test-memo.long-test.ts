import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { globSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { stripVTControlCharacters } from "node:util"

import { tempDir, write } from "./git-repo.ts"

const RUNNER = join(import.meta.dirname, "../test-memo.ts")

/** The test file `name`, whose one test, of its name or `called`, runs `body` after the imports `head`. */
const file = (name: string, head: string, body: string, called = name): Record<string, string> => ({
  [`${name}.test.mjs`]: `import { test } from "node:test"\n${head}\ntest("${called}", async () => {\n${body}\n})`,
})

/** A module whose `used` the tests' own code runs, and whose `threads` a thread alone does. */
const shared = (used: number, threads: number, comment = ""): Record<string, string> => ({
  "shared.mjs": `${comment}export const used = ${used}\nexport const threads = ${threads}`,
})

/** Runs the runner over every test of the repository at `root`: how it ended, the tests that ran, and the files the store at `store` holds a pass of. */
const run = (root: string, store: string) => {
  // Its environment is this test's, less what node's runner and the recorder over this file set.
  const env: NodeJS.ProcessEnv = { ...process.env, GTA_LUNIGIANA_STORE: store }
  for (const name of ["NODE_TEST_CONTEXT", "NODE_OPTIONS", "TEST_READS_DIR", "TEST_READS"])
    delete env[name]
  const { status, stdout } = spawnSync(process.execPath, [RUNNER, "**/*.test.mjs"], {
    cwd: root,
    env,
    encoding: "utf8",
  })
  const plain = stripVTControlCharacters(stdout)
  return {
    status,
    stdout,
    ran: [...new Set([...plain.matchAll(/^[✔✖] (\w+) \(/gm)].map(([, name]) => name!))].sort(),
    kept: globSync("tests/*.json", { cwd: store })
      .map((path) => JSON.parse(readFileSync(join(store, path), "utf8")) as { file: string })
      .map((entry) => entry.file.split(".")[0]!)
      .sort(),
  }
}

test("a file that passed is skipped until what its own code, its threads or its listings see changes", () => {
  const root = tempDir("memo-run-"),
    store = tempDir("memo-store-")
  write(root, {
    ...shared(1, 1),
    "thread.mjs": `import { threads } from "./shared.mjs"\nimport { parentPort } from "node:worker_threads"\nparentPort.postMessage(threads)`,
    "render/buildings/a.ts": "",
    ...file("own", `import { used } from "./shared.mjs"`, "if (used !== 1) throw new Error()"),
    ...file(
      "thread",
      `import { used } from "./shared.mjs"\nimport { once } from "node:events"\nimport { Worker } from "node:worker_threads"`,
      `const [got] = await once(new Worker(new URL("./thread.mjs", import.meta.url)), "message")\nif (got !== used) throw new Error()`,
    ),
    ...file(
      "listing",
      `import { readdirSync } from "node:fs"`,
      `if (readdirSync("render", { recursive: true }).length > 2) throw new Error()`,
    ),
  })
  const all = ["listing", "own", "thread"]
  const first = run(root, store)
  assert.deepEqual([first.status, first.ran, first.kept], [0, all, all], first.stdout)
  assert.deepEqual(run(root, store).ran, [], "nothing changed")

  // The thread's module is in the test's bundle, which drops the export only the thread reads.
  write(root, shared(1, 2))
  const second = run(root, store)
  assert.deepEqual([second.status, second.ran], [1, ["thread"]], second.stdout)

  write(root, { ...shared(1, 1, "// why\n"), "render/buildings/b.ts": "" })
  const third = run(root, store)
  assert.deepEqual([third.status, third.ran], [1, ["listing", "thread"]], third.stdout)
})

test("no pass is kept of a file that fails once its tests have passed, runs a thread unseen, or runs code edited meanwhile", () => {
  const root = tempDir("memo-run-"),
    store = tempDir("memo-store-")
  write(root, {
    ...shared(1, 1),
    ...file("code", "", "process.exitCode = 1"),
    ...file("late", "", `process.on("exit", () => { throw new Error("late") })`),
    ...file(
      "text",
      `import { once } from "node:events"\nimport { Worker } from "node:worker_threads"`,
      `await once(new Worker("1", { eval: true }), "exit")`,
    ),
    ...file(
      "edited",
      `import { used } from "./shared.mjs"\nimport { appendFileSync } from "node:fs"`,
      `appendFileSync(new URL("./shared.mjs", import.meta.url), "\\n".repeat(used))`,
    ),
  })
  const all = ["code", "edited", "late", "text"]
  for (const at of ["first", "second"]) {
    const { status, ran, kept, stdout } = run(root, store)
    assert.deepEqual([status, ran, kept], [1, all, []], `${at}: ${stdout}`)
    assert.match(stdout, /text\.test\.mjs: it runs a thread or a process whose reads are not seen/)
    assert.match(stdout, /edited\.test\.mjs: shared\.mjs changed as it ran/)
  }
})

test("a copy of a file that passed runs on its own: the same code reads the files beside it", () => {
  const root = tempDir("memo-run-"),
    store = tempDir("memo-store-")
  const reading = (name: string) =>
    file(
      name,
      `import { readFileSync } from "node:fs"`,
      `if (readFileSync(new URL("./fixture", import.meta.url), "utf8") !== "good") throw new Error()`,
      "beside",
    )
  write(root, { ...reading("a/one"), "a/fixture": "good" })
  assert.equal(run(root, store).status, 0)
  write(root, { ...reading("b/one"), "b/fixture": "bad" })
  const { status, stdout } = run(root, store)
  assert.equal(status, 1, stdout)
  assert.match(stdout, /^1 of 2 test files passed before/)
})
