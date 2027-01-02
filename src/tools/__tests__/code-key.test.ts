import assert from "node:assert/strict"
import { test } from "node:test"

import { codeKey, UNFOLLOWED } from "../code-key.ts"
import { tempDir, write } from "./git-repo.ts"

/** The key of the program `a.ts` in a checkout that holds `files`. */
const keyOf = (files: Record<string, string>): Promise<string> => {
  const root = tempDir("program-")
  write(root, files)
  return codeKey("a.ts", root)
}

test("a program whose code cannot be followed has no key", async () => {
  await assert.rejects(
    keyOf({ "a.ts": `import { gone } from "./gone.ts"\nconsole.log(gone)` }),
    /gone\.ts/,
  )
})

test("what a program never reads moves its key only where it loads by a name it works out, or may watch what node loads", async () => {
  /** Whether the key of the program `a.ts`, which reads one of lib.ts's two exports, moves with the other. */
  const moves = async (rest: string) => {
    const [one, two] = await Promise.all(
      [1, 2].map((unread) =>
        keyOf({
          "a.ts": `import { read } from "./lib.ts"\nconsole.log(read)\n${rest}`,
          "lib.ts": `export const read = 1\nexport const unread = ${unread}`,
        }),
      ),
    )
    return one !== two
  }
  assert.equal(await moves(""), false)
  assert.equal(await moves(`await import("./lib.ts").then(({ read }) => read)`), false)
  assert.equal(await moves("for (const name of process.argv) await import(name)"), true)
  const watches = `import { registerHooks } from "node:module"\nregisterHooks({})`
  assert.equal(await moves(watches), true)
})

test("the bundler follows an import of a name written out, and no other", () => {
  for (const text of [
    `await import("./a.ts")`,
    `await import(\n  "./a.ts",\n)`,
    `await import("./a.json", { with: { type: "json" } })`,
    `import { a } from "./a.ts"`,
    "// what an import() brings in",
  ])
    assert.doesNotMatch(text, UNFOLLOWED)
  for (const text of [
    "await import(name)",
    "await import(`./${name}.ts`)",
    `await import("./" + name)`,
    `await import(/* @vite-ignore */ "./a.ts")`,
    `require("./a.cjs")`,
    `import { createRequire } from "node:module"`,
  ])
    assert.match(text, UNFOLLOWED)
})
