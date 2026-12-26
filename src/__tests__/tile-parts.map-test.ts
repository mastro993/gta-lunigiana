import assert from "node:assert/strict"
import { readdirSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"

import { readMapFile } from "../sim/map/source.ts"
import { checkSame } from "./tile-same.ts"

const ROOT = join(import.meta.dirname, "../..")

for (const dir of ["src/sim/map/monzone", "src/sim/map/cesena", "test-maps/lunigiana-l"])
  test(`every tile of ${dir} put together from the worker's parts is the one decodeTile gives, to the bit and key for key`, () => {
    const files = readdirSync(join(ROOT, dir)).filter((name) => name.endsWith(".bin"))
    assert.ok(files.length > 0)
    for (const name of files) checkSame(readMapFile(pathToFileURL(join(ROOT, dir, name))), name)
  })
