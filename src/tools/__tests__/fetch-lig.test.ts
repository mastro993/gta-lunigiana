import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { join } from "node:path"
import { test } from "node:test"

/** fetch-lig run with `args`: its exit status and what it printed to stderr. */
const fetchLig = (args: ReadonlyArray<string>) =>
  spawnSync(process.execPath, [join(import.meta.dirname, "../fetch-lig.ts"), ...args], {
    encoding: "utf8",
  })

test("fetch-lig takes one known part, with tipi or recinzioni or alone, and refuses anything else before it asks for anything", () => {
  for (const args of [[], ["sarzana", "lucido"], ["sarzana", "tipi", "tipi"]]) {
    const { status, stderr } = fetchLig(args)
    assert.notEqual(status, 0)
    assert.match(stderr, /usage: fetch-lig <part> \[tipi \| recinzioni\]/)
  }
  const unknown = fetchLig(["nowhere"])
  assert.notEqual(unknown.status, 0)
  assert.match(unknown.stderr, /unknown part nowhere: use one of lucido, .*sarzana/)
})
