// A part joining the map far off moves none of the lookups the game draws on round the parts
// before it (#83, #136, #140 each fixed one that did): Lunigiana grown by a synthetic part beyond
// its south-west corner (`farPart`), against Lunigiana as built, read in a process of its own, as a
// process loads one map. The broad phases the build bakes from the lowest corner of their items (the
// buildings', the walls', the rivers' sound's) are the build's, and keep their corners here.
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import { editMap } from "../../sim/map/__tests__/edit-map.ts"
import { farPart, type Lookups, readLookups } from "./far-part.ts"

const LOOKUPS = fileURLToPath(new URL("far-part-lookups.ts", import.meta.url))
const run = promisify(execFile)

editMap(farPart)

test("a part far beyond the south-west corner moves no lookup round Monzone: the roads, parked spots and farms round a point in order, the owls, the ambience and the bells' seeds", async () => {
  const [grown, own] = await Promise.all([
    readLookups(),
    run(process.execPath, [LOOKUPS], { encoding: "utf8", maxBuffer: 1 << 26 }).then(
      ({ stdout }) => JSON.parse(stdout) as Lookups,
    ),
  ])
  const { MAP } = await import("../../sim/map/index.ts")
  assert.ok(MAP.bounds.minX < MAP.heightmap.ax! && MAP.bounds.minY < MAP.heightmap.ay!)
  for (const key of Object.keys(own) as Array<keyof Lookups>) {
    assert.ok(own[key].flat().length > 0, `${key}: none round Monzone, so nothing is compared`)
    assert.deepEqual(grown[key], own[key], key)
  }
})
