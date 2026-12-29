// The map build's last stage: the baked tables landed in the cut (cut-files.ts), every file stamped
// with the build hash (stamp-map.ts), gzipped at level 9 and written. Run by build-map.ts:
// node src/tools/finish-map.ts --region <key> --cut <directory> --bakes <file> --out <directory>
import { readFileSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import { parseArgs } from "node:util"
import { deserialize } from "node:v8"

import type { Bakes } from "./bake-landings.ts"
import { readCut } from "./cut-files.ts"
import { REGION } from "./region.ts"
import { stampMap } from "./stamp-map.ts"
import type { MapCut } from "./tile-map.ts"
import { writeGzipped } from "./write-gzipped.ts"

const kb = (bytes: number) => `${(bytes / 1024).toFixed(0)} KB`

/**
 * Writes the map of `cut` with `bakes`: the global file `out` and the tiles into `dir`. Returns the
 * build hash, the bytes written and the largest tile, and the bytes of each part before gzip.
 */
const writeMap = async (cut: MapCut, bakes: Bakes, out: string, dir: string) => {
  const { files, sizes: vectorSizes, placed } = cut.tiles(bakes)
  const stamped = stampMap(cut.global(bakes), files.values())
  mkdirSync(dir, { recursive: true })
  let json = 0,
    all = 0
  const [global, ...tiles] = await writeGzipped(
    (function* () {
      yield [out, stamped.file] as const
      for (const [key, file] of files) {
        const tile = stamped.tile(file)
        json += tile.indexOf(10) + 1
        all += tile.length
        yield [join(dir, `${key}.bin`), tile] as const
      }
    })(),
  )
  // the cut packed the dense layers with no vectors and no farms or lamps: the coordinates are what the files hold past them and the lines
  const placedBytes = Object.values(placed).reduce((sum, n) => sum + n, 0)
  const dense = Object.entries(cut.sizes).reduce(
    (sum, [part, n]) => sum + (part === "json" ? 0 : n),
    0,
  )
  const sizes: Record<string, number> = {}
  for (const [part, n] of Object.entries(stamped.sizes)) sizes[`global ${part}`] = n
  for (const [part, n] of Object.entries(cut.sizes))
    sizes[`tile ${part}`] =
      part === "json" ? json : part === "coordinates" ? all - json - dense - placedBytes : n
  for (const [layer, n] of Object.entries(vectorSizes)) sizes[`tile ${layer}`] = n
  for (const [section, n] of Object.entries(placed)) sizes[`tile ${section}`] = n
  return {
    global: stamped.global,
    tiles: files.size,
    bytes: tiles.reduce((sum, n) => sum + n, global!),
    largest: Math.max(...tiles),
    sizes,
  }
}

const { values } = parseArgs({
  options: {
    region: { type: "string" },
    cut: { type: "string" },
    bakes: { type: "string" },
    out: { type: "string" },
  },
})
const written = await writeMap(
  readCut(values.cut!),
  deserialize(readFileSync(values.bakes!)) as Bakes,
  join(values.out!, `${REGION.file}.bin`),
  join(values.out!, REGION.file),
)
// A line of its own, as text: build-map.ts reads it, and a printed object can carry colours (FORCE_COLOR).
console.log(`hash ${written.global.hash}`)
const jsonKb = (v: unknown) => kb(JSON.stringify(v).length)
console.log({
  tiles: written.tiles,
  bytes: written.bytes,
  largestTile: written.largest,
  // the files' parts before gzip (the global JSON line and its sections, the tiles' lines and sections summed, and each layer of the tiles' vectors, its JSON on their lines and its coordinates), and the JSON line's two biggest fields
  sizes: {
    ...Object.fromEntries(Object.entries(written.sizes).map(([part, n]) => [part, kb(n)])),
    roads: jsonKb(written.global.roads),
    pois: jsonKb(written.global.pois),
  },
})
