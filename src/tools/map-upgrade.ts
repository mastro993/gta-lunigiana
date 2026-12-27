// Reads a build of the format version before today's as one of today's, so `pnpm map-diff`
// compares the build before a format change with one after it (docs/standards/map.md). It reads
// version 14, whose files are today's but for the buildings, on the tiles' lines and among the
// global file's stations: each held the class its source gave it (`kind`), a facade style, a ruin
// flag and a tint in place of its type and the facts baked with it. It takes the type from the style
// and the class, and gives no sign, shared walls, front or annex link, which `pnpm map-diff` counts
// as added. The next format change replaces it with a reader of version 15. It is the one place
// outside src/sim/map/format/ that knows a format other than today's: it lives for one version, and
// the codec's own decoder checks what it reads.
import type { BuildingType } from "../sim/map/building-types.ts"
import { decodeMap } from "../sim/map/format/global-file.ts"
import { MAP_VERSION, relined } from "../sim/map/format/sections.ts"
import { decodeTile, type TileData } from "../sim/map/format/tile-file.ts"
import type { MonzoneMap } from "../sim/map/index.ts"

/** The version before today's, which `decodeUpgraded` reads too. */
const BEFORE = 14

/** A building as version 14 wrote it. */
interface Building14 {
  readonly id: number
  readonly kind: string
  readonly style: string
  readonly ruins?: boolean
  readonly tint: number
}

/** The type each of version 14's facade styles stands for, but the homes' two, which the class tells apart. */
const BY_STYLE: Readonly<Record<string, BuildingType>> = {
  church: "church",
  tower: "tower",
  industrial: "industrial",
  station: "station",
  ruin: "ruin",
}
/** The type each class stands for; any other is a home's. */
const BY_KIND: Readonly<Record<string, BuildingType>> = {
  greenhouse: "greenhouse",
  substation: "substation",
  silo: "silo",
  barn: "barn",
  farm_auxiliary: "barn",
  shed: "shed",
  garage: "garage",
  construction: "construction",
}

/** A version-14 building as one of today's. */
const upgraded = (building: Building14) => {
  const { kind, style, ruins, tint: _, ...b } = building
  return {
    ...b,
    type:
      ruins === true
        ? "ruin"
        : (BY_KIND[kind] ?? BY_STYLE[style] ?? (style === "stone" ? "borgo" : "villetta")),
  }
}

/** A file's JSON line, of any version. */
const rawLine = (file: Uint8Array): unknown =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10))))

/** What the upgrader reads of a version-14 global file's line. */
interface Global14 {
  readonly version?: unknown
  readonly derived: { readonly stations: ReadonlyArray<Building14 | null> }
}
/** What the upgrader reads of a version-14 tile's line. */
interface Tile14 {
  readonly vectors: { readonly buildings: { readonly items: ReadonlyArray<Building14> } }
}

/** A version-14 tile file as one of today's. */
const upgradedTile = (file: Uint8Array): Uint8Array => {
  const { vectors } = rawLine(file) as Tile14,
    { buildings } = vectors
  return relined(file, {
    version: MAP_VERSION,
    vectors: { ...vectors, buildings: { ...buildings, items: buildings.items.map(upgraded) } },
  })
}

/** The global map of a global file of today's version or the one before, and the decoder of that build's tiles. */
export const decodeUpgraded = (
  file: Uint8Array,
): { readonly global: MonzoneMap; readonly decodeTile: (file: Uint8Array) => TileData } => {
  const { version, derived } = rawLine(file) as Global14
  if (version !== BEFORE) return { global: decodeMap(file), decodeTile }
  return {
    global: decodeMap(
      relined(file, {
        version: MAP_VERSION,
        derived: { ...derived, stations: derived.stations.map((b) => b && upgraded(b)) },
      }),
    ),
    decodeTile: (tile) => decodeTile(upgradedTile(tile)),
  }
}
