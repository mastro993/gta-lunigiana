/**
 * The global file, `<name>.bin` (docs/map.md, "The global file"): its line is `MonzoneMapJson`,
 * everything sparse (the roads' attributes, the railway, the tile list, the smaller baked tables);
 * its sections, `GLOBAL_LAYOUT`, hold the coarse grid and the line's bulk arrays and tables, whose
 * counts the line holds in their place, so the line that `JSON.parse` reads at load stays short
 * (issue #5's 8 MB). Decoding is exact: a graph coordinate or a parked spot's is an integer number
 * of decimetres divided by 10 and a spot's angle of milliradians divided by 1000, the same double
 * JSON would give for a one-decimal or three-decimal number, and a lane is its index in the table of
 * doubles. The sections decode as the plain arrays and objects the line gave before them, keys in
 * the same order, so the game reads the same values. The parked spots' fields' places in their
 * sections and those spots built back from them are in `./baked-tables.ts`.
 *
 * @module map/format/global-file
 */
import { type LaneClass, PARKABLE_CLASSES, type ParkableClass } from "../../vehicles.ts"
import type { Coarse, MonzoneMap } from "../index.ts"
import { type LaneSlots, newSlots } from "../lane-table.ts"
import { flagsOf, PARKED_FIELDS, parkedOf } from "./baked-tables.ts"
import {
  decodeFileSteps,
  encodeFile,
  finished,
  fromRowDeltas,
  lineAt,
  type Layout,
  MAP_VERSION,
  offGrid,
  onGrid,
  rowDeltas,
  type Section,
} from "./sections.ts"

/**
 * The JSON line that opens the global file: `MonzoneMap` with its bulk arrays and tables left to
 * the sections after it (the coarse grid's heights and cover, the graph, the lanes, the farm edges and the parked spots), and how many of each those sections hold in their place.
 */
interface MonzoneMapJson extends Omit<
  MonzoneMap,
  "coarse" | "graph" | "lanes" | "farmEdges" | "spawns"
> {
  readonly coarse: Omit<Coarse, "heights" | "cover">
  /** How many values each of the graph's arrays holds. */
  readonly graph: Readonly<Record<keyof MonzoneMap["graph"], number>>
  /** Every distinct lane offset, ascending (a lane is its index here), and how many lanes each lane class has, in the decoded map's order of the classes. */
  readonly lanes: {
    readonly table: ReadonlyArray<number>
    readonly counts: Readonly<Record<LaneClass, number>>
  }
  /** How many bytes of farm bits the farm edges' section holds: one per 8 traffic edges, 0 in a file upgraded from version 12. */
  readonly farmEdges: number
  /** `spawns` with how many parked spots there are in their place, and the parkable classes a spot's flags name, bit by bit. */
  readonly spawns: Omit<MonzoneMap["spawns"], "parked"> & {
    readonly parked: {
      readonly spots: number
      readonly classes: ReadonlyArray<ParkableClass>
    }
  }
}

/** How many distinct lane offsets the table holds at most: an index fits 2 bytes zigzag-coded. */
const LANE_TABLE = 0x8000

/** The lanes' table of offsets: no more than their 2-byte indices hold. */
const laneTable = ({ table }: MonzoneMap["lanes"]): ReadonlyArray<number> => {
  if (table.length > LANE_TABLE)
    throw new Error(
      `lanes: ${table.length} distinct values, past the ${LANE_TABLE} their 2-byte indices hold`,
    )
  return table
}

/** A section's integers as a plain array of their length (a loop: a third of `Array.from`'s time; a pushed array keeps up to half its length again spare, which `slice` drops). */
const listOf = (values: Int32Array): Array<number> => {
  const out: Array<number> = []
  for (let k = 0; k < values.length; k++) out.push(values[k]!)
  return out.slice()
}

/** A graph array's section: its integers as they are, ascending or (a, b, road) per edge. */
const graphList = (
  name: "edges" | "traffic" | "walk",
  stride: number,
): Section<MonzoneMap, MonzoneMapJson, Array<number>> => ({
  label: `graph ${name}`,
  bytes: 4,
  stride,
  count: (line) => line.graph[name],
  encode: (map) => map.graph[name],
  decode: listOf,
})

/** A section of flags or codes under 128, a byte each as they are (no stride), decoded as its integers. */
const byteSection = (
  label: string,
  count: (line: MonzoneMapJson) => number,
  encode: (map: MonzoneMap, line: MonzoneMapJson, what: string) => ArrayLike<number>,
): Section<MonzoneMap, MonzoneMapJson, Int32Array> => ({
  label,
  bytes: 1,
  stride: null,
  count,
  encode,
  decode: (values) => values,
})

/** The global file's sections, in file order (docs/map.md, "The global file"). */
export const GLOBAL_LAYOUT = {
  /** The coarse grid's nodes, decimetres, each row delta-coded from its first node, then from the node to the south. */
  heights: {
    label: "coarse heights",
    bytes: 2,
    stride: (line) => line.coarse.cols,
    count: (line) => line.coarse.cols * line.coarse.rows,
    encode: (map, line, what) => rowDeltas(map.coarse.heights, line.coarse.cols, what),
    decode: (deltas, line) => fromRowDeltas(deltas, line.coarse.cols),
  },
  /** The land cover of the 4 m cell north-east of each coarse node, from the node to the south. */
  cover: {
    label: "coarse cover",
    bytes: 1,
    stride: (line) => line.coarse.cols,
    count: (line) => line.coarse.cols * line.coarse.rows,
    encode: (map) => map.coarse.cover,
    decode: (cover) => Uint8Array.from(cover),
  },
  /** The graph's node coordinates in decimetres (the build rounds the map to 0.1 m), each from the previous x or y. */
  xy: {
    label: "graph xy",
    bytes: 4,
    stride: 2,
    count: (line) => line.graph.xy,
    encode: (map, _, what) => onGrid(map.graph.xy, 10, "decimetres", what),
    decode: (dm) => offGrid(dm, 10),
  },
  edges: graphList("edges", 3),
  traffic: graphList("traffic", 1),
  walk: graphList("walk", 1),
  /** Each lane class's lanes, class by class in the line's order: each lane's index in the line's table. */
  lanes: {
    label: "lanes",
    bytes: 2,
    stride: null,
    count: (line) => Object.values(line.lanes.counts).reduce((sum, n) => sum + n, 0),
    encode: (map) => Object.values(map.lanes.slots).flatMap((slots) => Array.from(slots)),
    decode: (indices, line): MonzoneMap["lanes"] => {
      const { table, counts } = line.lanes,
        slots: Partial<Record<LaneClass, LaneSlots>> = {}
      let at = 0
      for (const [cls, n] of Object.entries(counts) as Array<[LaneClass, number]>) {
        const of = newSlots(table, n)
        of.set(indices.subarray(at, at + n))
        slots[cls] = of
        at += n
      }
      return { table, slots: slots as MonzoneMap["lanes"]["slots"] }
    },
  },
  /** The farm edges' bits, a byte of 8 traffic edges' each (2 bytes in the file: a byte's zigzag code holds no value over 127). */
  farmEdges: {
    label: "farm edges",
    bytes: 2,
    stride: null,
    count: (line) => line.farmEdges,
    encode: (map) => map.farmEdges,
    decode: (bits) => Uint8Array.from(bits),
  },
  /** Each parked spot's (x, y) in decimetres (the build rounds them to 0.1 m), each from the previous x or y; a spot's key not in `PARKED_FIELDS` throws. */
  parkedXy: {
    label: "parked xy",
    bytes: 4,
    stride: 2,
    count: (line) => 2 * line.spawns.parked.spots,
    encode: (map, _, what) =>
      onGrid(
        map.spawns.parked.flatMap((s, k) => {
          const other = Object.keys(s).find((key) => !Object.hasOwn(PARKED_FIELDS, key))
          if (other !== undefined)
            throw new Error(`${what}: spot ${k}'s ${other} has no place in the file`)
          return [s.x, s.y]
        }),
        10,
        "decimetres",
        what,
      ),
    decode: (dm) => dm,
  },
  /** Each parked spot's angle in milliradians (the build rounds them so). */
  parkedAngles: {
    label: "parked angles",
    bytes: 2,
    stride: null,
    count: (line) => line.spawns.parked.spots,
    encode: (map, _, what) =>
      onGrid(
        map.spawns.parked.map((s) => s.angle),
        1000,
        "milliradians",
        what,
      ),
    decode: (mrad) => mrad,
  },
  /** Each parked spot's flags: bit k where the line's k-th parkable class stands level there, `TRUCK` where a truck fits. */
  parkedFlags: byteSection(
    "parked flags",
    (line) => line.spawns.parked.spots,
    (map, line, what) => flagsOf(map.spawns.parked, line.spawns.parked.classes, what),
  ),
} satisfies Layout<MonzoneMap, MonzoneMapJson>

/** The gunzipped global file `decodeMap` reads back into `map`, and the bytes of its line (`json`) and of each section. */
export const encodeMap = (
  map: MonzoneMap,
): { readonly file: Uint8Array; readonly sizes: Readonly<Record<string, number>> } => {
  const {
    coarse: { heights: _, cover: __, ...coarse },
    graph,
    lanes,
    farmEdges,
    spawns,
  } = map
  const line: MonzoneMapJson = {
    ...map,
    version: MAP_VERSION,
    coarse,
    graph: {
      xy: graph.xy.length,
      edges: graph.edges.length,
      traffic: graph.traffic.length,
      walk: graph.walk.length,
    },
    lanes: {
      table: laneTable(lanes),
      counts: Object.fromEntries(
        Object.entries(lanes.slots).map(([cls, slots]) => [cls, slots.length]),
      ) as MonzoneMapJson["lanes"]["counts"],
    },
    farmEdges: farmEdges.length,
    spawns: {
      ...spawns,
      parked: { spots: spawns.parked.length, classes: PARKABLE_CLASSES },
    },
  }
  return encodeFile(GLOBAL_LAYOUT, line, map, "")
}

/** What the global file's line says before anything else is decoded (`globalHeadOf`): the line, and where its sections start. */
export interface GlobalHead {
  readonly line: MonzoneMapJson
  readonly at: number
}

const WHAT = "the global map file"

/** The global file's line, which must be of today's version: what a host that starts downloading tiles before the map is decoded reads. */
export const globalHeadOf = (file: Uint8Array): GlobalHead => lineAt(file, WHAT) as GlobalHead

/**
 * The global map from its gunzipped file, yielding after its line and after each section (`decodeFileSteps`), the last step
 * building the map; `head` is the file's line, if the host read it already (`globalHeadOf`).
 */
export function* decodeMapSteps(file: Uint8Array, head?: GlobalHead): Generator<void, MonzoneMap> {
  const { line, values } = yield* decodeFileSteps<MonzoneMapJson, typeof GLOBAL_LAYOUT>(
    file,
    GLOBAL_LAYOUT,
    WHAT,
    head,
  )
  return {
    ...line,
    coarse: { ...line.coarse, heights: values.heights, cover: values.cover },
    graph: { xy: values.xy, edges: values.edges, traffic: values.traffic, walk: values.walk },
    lanes: values.lanes,
    farmEdges: values.farmEdges,
    spawns: {
      ...line.spawns,
      parked: parkedOf(
        values.parkedXy,
        values.parkedAngles,
        values.parkedFlags,
        line.spawns.parked.classes,
      ),
    },
  }
}

/** The global map from its gunzipped file. */
export const decodeMap = (file: Uint8Array): MonzoneMap => finished(decodeMapSteps(file))
