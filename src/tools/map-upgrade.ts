// Reads a build of the format version before today's as one of today's, so `pnpm map-diff`
// compares the build before a format change with one after it (docs/standards/map.md). It reads
// version 8, whose global file's line keyed the lanes' counts and named the parked flags' bits by
// vehicle model, where today's names lane classes: each model's lanes and level bit are its lane
// class's (`laneClass` in src/sim/vehicles.ts), so the sections are today's and only the line is
// renamed. The next format change replaces it with a reader of version 9. It is the one place
// outside src/sim/map/format/ that knows a line other than today's: it lives for one version, and
// the codec's own decoder checks what it reads.
import { decodeMap, type MonzoneMapJson } from "../sim/map/format/global-file.ts"
import { MAP_VERSION, relined } from "../sim/map/format/sections.ts"
import { decodeTile, type TileData } from "../sim/map/format/tile-file.ts"
import type { MonzoneMap } from "../sim/map/index.ts"
import { VEHICLES, type VehicleModel } from "../sim/vehicles.ts"

/** The version before today's, which `decodeUpgraded` reads too. */
const BEFORE = 8

/** The JSON line of a version-8 global file: today's with the lanes' counts and the parked flags' bits by model. */
export type OldLine = Omit<MonzoneMapJson, "lanes" | "spawns"> & {
  readonly lanes: Omit<MonzoneMapJson["lanes"], "counts"> & {
    readonly counts: Readonly<Partial<Record<VehicleModel, number>>>
  }
  readonly spawns: Omit<MonzoneMapJson["spawns"], "parked"> & {
    readonly parked: { readonly spots: number; readonly models: ReadonlyArray<VehicleModel> }
  }
}

/** A file's JSON line, of any version. */
const rawLine = (file: Uint8Array): unknown =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10))))

/**
 * The global map of a global file of today's version or the one before, and the decoder of that
 * build's tiles: a version-8 global file decodes as today's with its line's models named by their
 * lane classes, keys in the same places; a version-8 tile, the same as today's, decodes as one.
 */
export const decodeUpgraded = (
  file: Uint8Array,
): { readonly global: MonzoneMap; readonly decodeTile: (file: Uint8Array) => TileData } => {
  const line = rawLine(file) as OldLine
  if ((line as { readonly version?: unknown }).version !== BEFORE)
    return { global: decodeMap(file), decodeTile }
  const classOf = (model: VehicleModel) => VEHICLES[model].laneClass
  const { spots, models } = line.spawns.parked
  return {
    global: decodeMap(
      relined(file, {
        version: MAP_VERSION,
        lanes: {
          ...line.lanes,
          counts: Object.fromEntries(
            Object.entries(line.lanes.counts).map(([m, n]) => [classOf(m as VehicleModel), n]),
          ),
        },
        spawns: { ...line.spawns, parked: { spots, classes: models.map(classOf) } },
      }),
    ),
    decodeTile: (tile) => decodeTile(relined(tile, { version: MAP_VERSION })),
  }
}
