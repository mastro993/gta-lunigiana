// The cut on disk (cut-files.ts), as build-cut.ts leaves it for the bakes.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { cutHash, writeCut } from "../cut-files.ts"
import { type BuiltMap, cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"
import { tempDir } from "./git-repo.ts"

// Regression: the hash took in V8's bytes of the whole map's vectors, which two builds of one cut
// write differently, so no build found the tables baked before on the same cut.
test("a cut's hash is of what the cut holds, whichever way V8 writes its vectors, and moves with a vertex of them or a value of the global map", () => {
  const map = withVectors(built(data)),
    barrier = map.barriers[0]!
  const cut = (pts: ReadonlyArray<number>, more: Partial<BuiltMap> = {}) => {
    const dir = tempDir("cut-")
    writeCut(cutMap({ ...map, barriers: [{ ...barrier, pts }], ...more }, "test"), dir)
    return { hash: cutHash(dir), vectors: readFileSync(join(dir, "vectors.v8")) }
  }
  // The same numbers in a list that had gaps once, which V8 writes with their indices.
  const gappy: Array<number> = []
  gappy.length = barrier.pts.length
  barrier.pts.forEach((v, k) => (gappy[k] = v))
  const [one, same, other] = [cut(barrier.pts), cut(gappy), cut([40, 40, 60, 61])]
  assert.deepEqual(gappy, barrier.pts)
  assert.notDeepEqual(same.vectors, one.vectors)
  assert.equal(same.hash, one.hash)
  assert.notEqual(other.hash, one.hash)
  // In the global file alone, as the graph and the roads' attributes are.
  const graph = { ...map.graph, xy: [1, 2] }
  assert.notEqual(cut(barrier.pts, { graph }).hash, one.hash)
})
