// Reads a build of the format version before today's as one of today's, so `pnpm map-diff`
// compares the build before a format change with one after it (docs/standards/map.md). It reads
// version 16, whose files are today's but for the walls: a tile held a list of them for walkers, one
// for vehicles and one for the shore, each with its own indices, and the global file counted the
// first two. The reader puts the three one after another, so a wall that stops both stands twice in
// its list, once a flag, and each kind's walls come out as they were. The next format change
// replaces it with a reader of version 17. It is the one place outside src/sim/map/format/ that
// knows a format other than today's: it lives for one version, and the codec's own decoder checks
// what it reads.
import { decodeMap } from "../sim/map/format/global-file.ts"
import {
  decodeFile,
  lineOf,
  MAP_VERSION,
  relined,
  type Section,
} from "../sim/map/format/sections.ts"
import { decodeTile, TILE_LAYOUT, type TileData, tileOf } from "../sim/map/format/tile-file.ts"
import { placeTrees } from "../sim/map/format/tree-guess.ts"
import type { MonzoneMap } from "../sim/map/index.ts"
import { WALL } from "../sim/map/wall-list.ts"

/** The version before today's, which `decodeUpgraded` reads too. */
const BEFORE = 16

/** The version a file's JSON line names. */
const versionOf = (file: Uint8Array): unknown =>
  (
    JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as {
      readonly version?: unknown
    }
  ).version

type Line = Parameters<typeof tileOf>[0]
/** A tile's line as version 16 wrote it. */
type OldLine = Omit<Line, "walls"> & {
  readonly walls: Readonly<Record<"walk" | "shore" | "drive", number>>
}

const { coordinates, heightmap, walls, wallIds, wallFlags: _, wallLevels, ...after } = TILE_LAYOUT
const { trees, ids, cover, forest, ...placed } = after

/** Today's wall section `section` as version 16 laid it out for the walls of `kind`. */
const ofKind = <D>(section: Section<never, Line, D>, kind: keyof OldLine["walls"]) => {
  const today = (line: OldLine): Line => ({ ...line, walls: line.walls[kind] })
  return {
    label: `${kind} ${section.label}`,
    bytes: section.bytes,
    stride: section.stride as number,
    count: (line: OldLine) => section.count(today(line)),
    encode: () => {
      throw new Error("map: version 16 is read, never written")
    },
    decode: (values: Int32Array, line: OldLine) => section.decode(values, today(line)),
  }
}

/** Version 16's sections of a tile file, in file order. */
const TILE_LAYOUT_BEFORE = {
  coordinates,
  heightmap,
  walk: ofKind(walls, "walk"),
  shore: ofKind(walls, "shore"),
  drive: ofKind(walls, "drive"),
  walkIds: ofKind(wallIds, "walk"),
  shoreIds: ofKind(wallIds, "shore"),
  driveIds: ofKind(wallIds, "drive"),
  trees,
  ids,
  cover,
  forest,
  walkLevels: ofKind(wallLevels, "walk"),
  driveLevels: ofKind(wallLevels, "drive"),
  ...placed,
} as unknown as Readonly<Record<string, Section<never, OldLine, unknown>>>

/** The values of version 16's wall sections. */
type OldWalls = Readonly<
  Record<"walk" | "shore" | "drive" | "walkLevels" | "driveLevels", Float64Array> &
    Record<"walkIds" | "shoreIds" | "driveIds", Int32Array>
>

/** The arrays `parts` one after another. */
const joined = (parts: ReadonlyArray<Float64Array>) => {
  const out = new Float64Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** The global map of a global file of today's version or the one before, and the decoder of that build's tiles. */
export const decodeUpgraded = (
  file: Uint8Array,
): { readonly global: MonzoneMap; readonly decodeTile: (file: Uint8Array) => TileData } => {
  if (versionOf(file) !== BEFORE) return { global: decodeMap(file), decodeTile }
  const { counts, ...facts } = (
    lineOf(relined(file, { version: MAP_VERSION }), "the global map file") as {
      readonly walls: MonzoneMap["walls"] & {
        readonly counts: { readonly walk: number; readonly drive: number }
      }
    }
  ).walls
  return {
    global: decodeMap(relined(file, { version: MAP_VERSION, walls: facts })),
    decodeTile: (tile) => {
      const { line, values } = decodeFile<OldLine, typeof TILE_LAYOUT_BEFORE>(
        relined(tile, { version: MAP_VERSION }),
        TILE_LAYOUT_BEFORE,
        "a tile file",
      )
      const old = values as unknown as OldWalls & Parameters<typeof tileOf>[1],
        kinds = [
          { of: old.walkIds, first: 0, flag: WALL.walk },
          { of: old.driveIds, first: counts.walk, flag: WALL.drive },
          { of: old.shoreIds, first: counts.walk + counts.drive, flag: WALL.shore },
        ]
      return tileOf(
        { ...line, walls: old.walk.length / 4 + old.drive.length / 4 + old.shore.length / 4 },
        {
          ...old,
          trees: placeTrees(old.ids, old.trees as unknown as Int32Array),
          walls: joined([old.walk, old.drive, old.shore]),
          wallIds: Int32Array.from(
            kinds.flatMap(({ of, first }) => Array.from(of, (id) => first + id)),
          ),
          wallFlags: Uint8Array.from(kinds.flatMap(({ of, flag }) => Array.from(of, () => flag))),
          wallLevels: joined([
            old.walkLevels,
            old.driveLevels,
            new Float64Array(old.shoreIds.length).fill(Number.NaN),
          ]),
        },
      )
    },
  }
}
