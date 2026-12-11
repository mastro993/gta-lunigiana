// Reads a build of the format version before today's as one of today's, so `pnpm map-diff`
// compares the build before a format change with one after it (docs/standards/map.md). It reads
// version 7, whose global file held the parked spots' rests, the walk edges' residents, the farms,
// their centres and the lamps in sections of their own, and whose tiles held no farms or lamps. The
// next format change replaces it with a reader of version 8. It is the one place
// outside src/sim/map/format/ that knows a layout other than today's: it lives for one version, and
// the codec's own decoder checks what it reads.
import { farmsOf, fromWords, lampsOf, parkedOf } from "../sim/map/format/baked-tables.ts"
import {
  decodeMap,
  GLOBAL_LAYOUT,
  mapFrom,
  type MonzoneMapJson,
} from "../sim/map/format/global-file.ts"
import { decodeFile, MAP_VERSION, relined, type Section } from "../sim/map/format/sections.ts"
import { decodeTile, type TileData } from "../sim/map/format/tile-file.ts"
import type { CarabinieriSpot, MonzoneMap, Rest } from "../sim/map/index.ts"
import { pickCarabinieri } from "../sim/map/parked-spots.ts"
import { bySlot, placement } from "./placement.ts"

/** The version before today's, which `decodeUpgraded` reads too. */
const BEFORE = 7

/** A file's JSON line, of any version. */
const rawLine = (file: Uint8Array): unknown =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10))))

/** The JSON line of a version-7 global file: today's with the counts of the sections that left it. */
export type OldLine = MonzoneMapJson & {
  readonly farms: number
  readonly lamps: number
  readonly spawns: { readonly parked: { readonly rests: number } }
  readonly derived: { readonly residents: number; readonly farms: number }
}

/** A version-7 section only read: its count from the line and how it decodes. */
const old = <D>(
  label: string,
  bytes: 1 | 4,
  stride: number | null,
  count: (line: OldLine) => number,
  decode: (values: Int32Array) => D,
): Section<never, OldLine, D> => ({
  label,
  bytes,
  stride,
  count,
  encode: () => {
    throw new Error("a version 7 file is read, never written")
  },
  decode,
})

/**
 * The sections of a version-7 global file, in its order: today's, with each one that left
 * (`residents`, the rests, the farms, their centres and the lamps) where it stood.
 */
const V7_LAYOUT = {
  heights: GLOBAL_LAYOUT.heights,
  cover: GLOBAL_LAYOUT.cover,
  xy: GLOBAL_LAYOUT.xy,
  edges: GLOBAL_LAYOUT.edges,
  traffic: GLOBAL_LAYOUT.traffic,
  walk: GLOBAL_LAYOUT.walk,
  lanes: GLOBAL_LAYOUT.lanes,
  residents: old(
    "residents",
    4,
    null,
    (line) => line.derived.residents,
    (bits) => bits,
  ),
  parkedXy: GLOBAL_LAYOUT.parkedXy,
  parkedAngles: GLOBAL_LAYOUT.parkedAngles,
  parkedFlags: GLOBAL_LAYOUT.parkedFlags,
  parkedRests: old("parked rests", 4, null, (line) => 6 * line.spawns.parked.rests, fromWords),
  farmBuildings: old(
    "farm buildings",
    4,
    1,
    (line) => line.farms,
    (b) => b,
  ),
  farmFlags: old(
    "farm flags",
    1,
    null,
    (line) => line.farms,
    (f) => f,
  ),
  farmCentres: old("farm centres", 4, null, (line) => 2 * line.derived.farms, fromWords),
  lamps: old("lamps", 4, null, (line) => 10 * line.lamps, fromWords),
  lampKinds: old(
    "lamp kinds",
    1,
    null,
    (line) => line.lamps,
    (k) => k,
  ),
}

/** The rest of the Carabinieri car at each of `spots`, from the rests section (each spot's, model by model, in `models`' order: z, pitch and roll in three runs). */
const carabinieriRests = (
  spots: ReadonlyArray<number>,
  flags: Int32Array,
  models: ReadonlyArray<string>,
  words: ReadonlyArray<number>,
): Array<CarabinieriSpot> => {
  const n = words.length / 3,
    car = models.indexOf("carabinieri"),
    found = new Map<number, Rest>()
  let r = 0
  for (let k = 0; k < flags.length; k++)
    for (let m = 0; m < models.length; m++) {
      if ((flags[k]! & (1 << m)) === 0) continue
      if (m === car && spots.includes(k))
        found.set(k, [words[r]!, words[n + r]!, words[2 * n + r]!])
      r++
    }
  return spots.map((spot) => ({ spot, rest: found.get(spot)! }))
}

/**
 * The global map of a global file of today's version or the one before, and the decoder of that
 * build's tiles: a version-7 file decodes as today's with its parked spots' levels from their flags,
 * the Carabinieri's cars picked as the parked bake picks them, and its farms and lamps handed to the
 * tiles that hold them (`placement`, as the cut places them); a version-7 tile decodes as one with
 * no farms or lamps, and those come to it.
 */
export const decodeUpgraded = (
  file: Uint8Array,
): { readonly global: MonzoneMap; readonly decodeTile: (file: Uint8Array) => TileData } => {
  if ((rawLine(file) as { readonly version?: unknown }).version !== BEFORE)
    return { global: decodeMap(file), decodeTile }
  const { line, values } = decodeFile<OldLine, typeof V7_LAYOUT>(
    relined(file, { version: MAP_VERSION }),
    V7_LAYOUT,
    "the version 7 global file",
  )
  const { farms: _f, lamps: _l, derived, spawns, ...rest } = line
  const { rests: _r, ...parkedLine } = spawns.parked
  const { residents: _re, farms: _df, ...derivedLine } = derived
  const parked = parkedOf(
    values.parkedXy,
    values.parkedAngles,
    values.parkedFlags,
    parkedLine.models,
  )
  const carabinieri = carabinieriRests(
    pickCarabinieri(parked, spawns.police),
    values.parkedFlags,
    parkedLine.models,
    values.parkedRests,
  )
  const global = mapFrom(
    {
      ...rest,
      spawns: { ...spawns, parked: parkedLine, carabinieri },
      derived: derivedLine,
    },
    values,
  )
  const farms = farmsOf(values.farmBuildings, values.farmFlags),
    lamps = lampsOf(values.lamps, values.lampKinds)
  const { slotOf, slotAt } = placement(global.bounds, global.tiles, global.heightmap.cell)
  const farmsAt = bySlot(
      farms.map((_, k) => ({ x: values.farmCentres[2 * k]!, y: values.farmCentres[2 * k + 1]! })),
      slotAt,
    ),
    lampsAt = bySlot(lamps, slotAt)
  return {
    global,
    decodeTile: (tile) => {
      const data = decodeTile(relined(tile, { version: MAP_VERSION, farms: 0, lamps: 0 })),
        slot = slotOf(data.i, data.j),
        lampsHere = lampsAt.get(slot) ?? []
      return {
        ...data,
        farms: (farmsAt.get(slot) ?? []).map((k) => farms[k]!),
        lamps: { ids: lampsHere, items: lampsHere.map((k) => lamps[k]!) },
      }
    },
  }
}
