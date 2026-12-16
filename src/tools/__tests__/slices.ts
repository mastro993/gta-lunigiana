// What the slices of a map check share (GLOSSARY.md, "Slice"): a check too slow for one file is
// cut into files named `<family>-slice-1.map-test.ts` to `<family>-slice-N.map-test.ts`, each
// registering its own slice with `import.meta.url`, and a test in `pnpm test` checks the files.
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

/** The slice (from 0) a file named `<family>-slice-K.map-test.ts` is, K from 1 to `count`. */
export const sliceOf = (file: string, family: string, count: number): number => {
  const k = Number(new RegExp(`${family}-slice-(\\d+)\\.map-test\\.ts$`).exec(file)?.[1])
  assert.ok(k >= 1 && k <= count, `${file} is no slice of ${count} of ${family}`)
  return k - 1
}

/** Asserts that `dir` holds a file for each slice of `family`, 1 to `count`, no other, each registering its own. */
export const assertSliceFiles = (dir: string, family: string, count: number): void => {
  const files = readdirSync(dir).filter((f) => f.startsWith(`${family}-slice-`))
  assert.deepEqual(
    files.toSorted(),
    Array.from({ length: count }, (_, k) => `${family}-slice-${k + 1}.map-test.ts`).toSorted(),
  )
  for (const f of files)
    assert.match(readFileSync(join(dir, f), "utf8"), /^\w+\(import\.meta\.url\)$/m, f)
}
