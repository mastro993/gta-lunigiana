// The map's cut on disk: what the build hands from the stage that makes it (build-cut.ts, all but
// the tables baked by the game's own code) to the ones that finish it, each a process of its own.
// `writeCut` leaves in a directory the provisional map, a map like any other whose baked tables are
// empty, for the bakes to read as the game reads its map (bake-worker.ts), and beside it the cut's
// plain data (`CutParts`), which `readCut` opens again. Written with V8's serializer, which keeps
// every double, typed array and shared object as it is, so a map finished from a cut read back holds
// the bytes one finished in the same process did.
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { serialize } from "node:v8"
import { gunzipSync, gzipSync } from "node:zlib"

import { encodeMap } from "../sim/map/format/global-file.ts"
import { readValue } from "./read-value.ts"
import { type CutParts, type MapCut, openCut, PACKED } from "./tile-map.ts"

/** The whole map's vectors, which the bakes that read them all and the overview are given. */
type Vectors = CutParts["vectors"]

const VECTORS = "vectors.v8",
  REST = "cut.v8",
  HASH = "hash"

/** The provisional map's global file in the cut at `dir`, its tiles in the directory named after it beside it. */
export const provisionalMap = (dir: string, name: string): string => join(dir, `${name}.bin`)

/** Writes `cut` into the empty directory `dir`. */
export const writeCut = (cut: MapCut, dir: string): void => {
  const { vectors, ...rest } = cut.parts,
    { name } = rest.header
  mkdirSync(join(dir, name), { recursive: true })
  const hash = createHash("sha256")
  const save = (path: string, bytes: Uint8Array) => {
    hash.update(bytes)
    writeFileSync(path, bytes)
  }
  save(provisionalMap(dir, name), gzipSync(encodeMap({ ...cut.global(), hash: "" }).file, PACKED))
  for (const key of rest.keys) save(join(dir, name, `${key}.bin`), cut.packed(key))
  writeFileSync(join(dir, VECTORS), gzipSync(serialize(vectors), PACKED))
  writeFileSync(join(dir, REST), gzipSync(serialize(rest), PACKED))
  writeFileSync(join(dir, HASH), hash.digest("hex"))
}

/**
 * The SHA-256 of what the bakes read of the cut at `dir`: the provisional map's files, whose tiles
 * hold the whole map's vectors, every one exactly. The vectors' own file is left out: V8 writes equal
 * lists bare or each value with its index, which of the two moves from run to run, and every table
 * was baked again for a cut that held the same.
 */
export const cutHash = (dir: string): string => readFileSync(join(dir, HASH), "utf8")

/** The whole map's vectors of the cut at `dir`; undefined where there is no cut. */
export const readCutVectors = (dir: string): Vectors | undefined =>
  existsSync(join(dir, VECTORS))
    ? (readValue(gunzipSync(readFileSync(join(dir, VECTORS)))) as Vectors)
    : undefined

/** The cut at `dir`, its tiles read from their files as they are asked for. */
export const readCut = (dir: string): MapCut => {
  const rest = readValue(gunzipSync(readFileSync(join(dir, REST)))) as Omit<CutParts, "vectors">
  return openCut({ ...rest, vectors: readCutVectors(dir)! }, (key) =>
    readFileSync(join(dir, rest.header.name, `${key}.bin`)),
  )
}
