// A worker of the bake (bake-pool.ts): a process that loads a map as the game loads its own, then
// runs the pieces of bakes it is sent and answers each with its value. A process each, as a process
// loads one map (docs/adr/0002-one-map-per-process.md). Run by the pool alone:
// node src/tools/bake-worker.ts <global file> --region <key>
import { dirname } from "node:path"
import { pathToFileURL } from "node:url"

import { setTileSource, tileFromDisk, useDiskMap } from "../sim/map/source.ts"
import type { Bakes } from "./bake-landings.ts"
import { RUNS } from "./bake.ts"
import type { BakeRun, WholeVectors } from "./bakes/run.ts"
import { readCutVectors } from "./cut-files.ts"
import { readWholeMap } from "./map-file.ts"

/** What the pool asks for: piece `piece` of `of` of a bake, or the bake joined from its `pieces`; a bake of one piece is joined at once. */
export type BakeTask =
  | { readonly bake: keyof Bakes; readonly piece: number; readonly of: number }
  | { readonly bake: keyof Bakes; readonly pieces: ReadonlyArray<unknown> }

/** Decoded tiles a worker keeps at once: past them the first read goes, and is read again if needed. */
const RESIDENT = 16

if (import.meta.main) {
  const file = process.argv[2]!,
    url = pathToFileURL(file)
  useDiskMap(url)
  const { dropTile } = await import("../sim/map/tiles.ts")
  const resident: Array<string> = []
  setTileSource((key) => {
    resident.push(key)
    if (resident.length > RESIDENT) dropTile(resident.shift()!)
    return tileFromDisk(key)
  })
  let read: WholeVectors | undefined
  // A cut keeps the whole map's vectors beside its provisional map; a built map's are joined from its tiles.
  const whole = () => (read ??= readCutVectors(dirname(file)) ?? readWholeMap(url))
  const answer = async (task: BakeTask): Promise<unknown> => {
    const { piece, join } = (await RUNS[task.bake]()) as BakeRun<keyof Bakes, unknown>
    if ("pieces" in task) return join(task.pieces)
    const value = piece(whole, task.piece, task.of)
    return task.of === 1 ? join([value]) : value
  }
  process.on("message", (task: BakeTask) => {
    void answer(task).then((value) => process.send!(value))
  })
}
