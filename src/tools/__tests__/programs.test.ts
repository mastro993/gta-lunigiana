import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { join } from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"

import { answerIn, PROGRAMS, programPath } from "../programs.ts"
import { tempDir, write } from "./git-repo.ts"

const MODULE = JSON.stringify(pathToFileURL(join(import.meta.dirname, "../programs.ts")).href)

test("every program is a file of src/tools", () => {
  for (const program of Object.values(PROGRAMS).flat())
    assert.equal(programPath(program), join(import.meta.dirname, "..", program))
})

test("a program's integer arrays come back as they were, an empty one and none among them", () => {
  const dir = tempDir("programs-"),
    program = join(dir, "answer.mjs"),
    out = join(dir, "answer")
  /** What a program, run as `aside` runs one, answers with `arrays`, a list of Int32Arrays in source. */
  const answered = (arrays: string) => {
    write(dir, { "answer.mjs": `import { answerInts } from ${MODULE}\nanswerInts(${arrays})\n` })
    execFileSync(process.execPath, [program, "no input", out])
    return answerIn(out)
      .ints()
      .map((a) => [...a])
  }
  const arrays =
    "[Int32Array.of(1, -2, 3), new Int32Array(0), Int32Array.of(2 ** 31 - 1).subarray(0)]"
  assert.deepEqual(answered(arrays), [[1, -2, 3], [], [2 ** 31 - 1]])
  assert.deepEqual(answered("[]"), [])
})
