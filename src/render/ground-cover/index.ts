/**
 * Ground cover: the grass tufts, flowers and stones a chunk lays on its terrain while the Ground
 * cover switch is on (ADR 0013): where they grow (`lay`), where nothing does (`blockers`), their
 * shapes and meshes (`shapes`) and their material (`material`).
 *
 * @module render/ground-cover
 */
import type { Mesh } from "three"

import type { TileVectors } from "../../sim/map/format/tile-file.ts"
import { chunkCells } from "../chunks.ts"
import { Blockers } from "./blockers.ts"
import { KINDS, layCover } from "./lay.ts"
import { coverMaterial } from "./material.ts"
import { coverMesh } from "./shapes.ts"

export { freeScratch } from "./lay.ts"

/** Chunk `key`'s ground cover, one mesh per kind it grows, from the vectors of the tiles under it (which must be in memory). */
export const chunkCover = (key: number, vectors: ReadonlyArray<TileVectors>): Array<Mesh> => {
  const cells = chunkCells(key),
    laid = layCover(cells, new Blockers(cells, vectors))
  return KINDS.filter((kind) => laid[kind].length > 0).map((kind) =>
    coverMesh(kind, laid[kind], coverMaterial),
  )
}
