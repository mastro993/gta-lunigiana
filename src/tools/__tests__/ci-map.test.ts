import assert from "node:assert/strict"
import { mkdirSync, readdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { downloadMap } from "../ci-map.ts"
import { writeStamp } from "../map-stamp.ts"
import type { Gh } from "../raw-lock.ts"
import { tempDir } from "./git-repo.ts"

const KEY = "a".repeat(64)

/** A GitHub CLI whose run 8 holds the map `cesena`, stamped with `key`, and which leaves a download `cut` short. */
const holding =
  (key: string, cut = false): Gh =>
  (args) => {
    if (args[0] === "api")
      return JSON.stringify({
        artifacts: args[1]!.includes(`name=map-cesena-${KEY}&`)
          ? [{ expired: false, workflow_run: { id: 8, repository_id: 1, head_repository_id: 1 } }]
          : [],
      })
    assert.deepEqual(args.slice(0, 3), ["run", "download", "8"])
    const dir = args[args.indexOf("--dir") + 1]!
    writeFileSync(join(dir, "cesena.bin"), "global")
    if (cut) throw new Error("read: connection reset by peer")
    mkdirSync(join(dir, "cesena"))
    writeStamp(join(dir, "cesena"), { head: "b".repeat(40), dirty: false, key, hash: "h" })
    return ""
  }

/** Runs `check` as off CI, where a map may come from a run. */
const offCi = (check: () => void) => {
  const { CI } = process.env
  delete process.env["CI"]
  try {
    check()
  } finally {
    if (CI !== undefined) process.env["CI"] = CI
  }
}

test("a map a run built is downloaded as a build leaves it", () => {
  offCi(() => {
    const dir = tempDir("ci-map-")
    assert.equal(downloadMap("cesena", KEY, dir, holding(KEY)), true)
    assert.deepEqual(readdirSync(dir).sort(), ["cesena", "cesena.bin"])
  })
})

test("with no such run, another map's stamp or a download cut short, the map is left to a build", () => {
  offCi(() => {
    for (const gh of [
      () => JSON.stringify({ artifacts: [] }),
      holding("c".repeat(64)),
      holding(KEY, true),
      () => {
        throw new Error("gh: command not found")
      },
    ] satisfies ReadonlyArray<Gh>) {
      const dir = tempDir("ci-map-")
      assert.equal(downloadMap("cesena", KEY, dir, gh), false)
      assert.deepEqual(readdirSync(dir), [])
    }
  })
})
