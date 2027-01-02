import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

/** Every module `from` loads, itself too: its imports and re-exports followed, type-only ones left out. */
const loadedBy = (from: URL, seen = new Set<string>()): ReadonlySet<string> => {
  if (seen.has(from.href)) return seen
  seen.add(from.href)
  for (const [, to] of readFileSync(from, "utf8").matchAll(
    /^(?:import|export) (?!type )(?:[^"'=]*?from )?"(\.[^"]+\.ts)"/gm,
  ))
    loadedBy(new URL(to!, from), seen)
  return seen
}

// Regression: the page loads no map, and an import that reached one threw before it built a single panel.
test("the audition page loads no module that needs the map", () => {
  const loaded = [...loadedBy(new URL("../lab.ts", import.meta.url))]
  assert.ok(loaded.some((url) => url.endsWith("/audio/lab-heard.ts")))
  assert.deepEqual(
    loaded.filter((url) => url.includes("/sim/map/global.ts")),
    [],
  )
})
