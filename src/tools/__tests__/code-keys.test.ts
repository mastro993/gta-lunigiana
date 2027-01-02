import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { setTimeout as sleep } from "node:timers/promises"

import { codesOf } from "../code-keys.ts"
import { states } from "../test-memo.ts"
import { tempDir, write } from "./git-repo.ts"

/** A checkout of two programs that share a module, their codes remembered in `dir`, and `ask`: their keys, its programs' own texts, and which of them were bundled for it, `meanwhile` happening once they had been read. */
const checkout = async (dir = tempDir("remembered-")) => {
  const root = tempDir("codes-")
  /** Writes `files`, and lets the clock pass the time they were written at. */
  const edit = async (files: Record<string, string>) => {
    write(root, files)
    await sleep(30)
  }
  await edit({ "a.ts": "a", "b.ts": "b", "shared.ts": "1", "node_modules/.pnpm/lock.yaml": "one" })
  const ask = (meanwhile = () => {}) => {
    const text = (path: string) => readFileSync(join(root, path), "utf8")
    let bundled: ReadonlyArray<string> = []
    const codes = codesOf(root, ["a.ts", "b.ts", "lost.ts"], states(root), dir, (_, left) => {
      bundled = left
      const made = left.map((entry) =>
        entry === "lost.ts"
          ? null
          : { key: text(entry) + text("shared.ts"), modules: [entry, "shared.ts"] },
      )
      meanwhile()
      return made
    })
    return { keys: codes.map((code) => code?.key), bundled }
  }
  return { root, dir, edit, ask }
}

test("a program is bundled again once a module of it or the packages change, and one that cannot be followed every time", async () => {
  const { edit, ask } = await checkout()
  assert.deepEqual(ask(), { keys: ["a1", "b1", undefined], bundled: ["a.ts", "b.ts", "lost.ts"] })
  assert.deepEqual(ask(), { keys: ["a1", "b1", undefined], bundled: ["lost.ts"] })
  await edit({ "a.ts": "A" })
  assert.deepEqual(ask(), { keys: ["A1", "b1", undefined], bundled: ["a.ts", "lost.ts"] })
  await edit({ "shared.ts": "2" })
  assert.deepEqual(ask().keys, ["A2", "b2", undefined])
  await edit({ "node_modules/.pnpm/lock.yaml": "two" })
  assert.deepEqual(ask().bundled, ["a.ts", "b.ts", "lost.ts"])
  assert.deepEqual(ask().bundled, ["lost.ts"])
})

test("a program another checkout bundled from the same files is not bundled again, nor one whose older files are back", async () => {
  const { dir, edit, ask } = await checkout()
  ask()
  await edit({ "a.ts": "A" })
  const other = await checkout(dir)
  assert.deepEqual(other.ask(), { keys: ["a1", "b1", undefined], bundled: ["lost.ts"] })
  assert.deepEqual(ask(), { keys: ["A1", "b1", undefined], bundled: ["a.ts", "lost.ts"] })
  assert.deepEqual(other.ask().bundled, ["lost.ts"])
  await edit({ "a.ts": "a" })
  assert.deepEqual(ask(), { keys: ["a1", "b1", undefined], bundled: ["lost.ts"] })
})

test("a program edited as it was bundled has a key of that run alone", async () => {
  const { root, ask } = await checkout()
  const [a, ...others] = ask(() => write(root, { "a.ts": "A" })).keys
  assert.match(a!, /^[\da-f-]{36}$/)
  assert.deepEqual(others, ["b1", undefined])
  assert.deepEqual(ask(), { keys: ["A1", "b1", undefined], bundled: ["a.ts", "lost.ts"] })
})

test("a program's code is remembered under the packages' state and that of the code that bundles and remembers it", () => {
  const asked = new Set<string>()
  codesOf(
    tempDir("codes-"),
    ["a.ts"],
    (paths) => {
      for (const path of paths) asked.add(path)
      return ""
    },
    tempDir("remembered-"),
    () => [{ key: "a", modules: ["a.ts"] }],
  )
  const runner = ["code-key.ts", "code-keys.ts"].map((name) =>
    join(import.meta.dirname, "..", name),
  )
  for (const path of ["package.json", "node_modules/.pnpm/lock.yaml", ...runner])
    assert.ok(asked.has(path), path)
})
