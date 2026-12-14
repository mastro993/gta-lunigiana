// The differences between two built maps, category by category, for checking that a pipeline
// change moves only what it should. Run: node src/tools/map-diff.ts <a.bin> <b.bin> [--except
// <category,...>]  (pnpm map-diff …). Reads two global map files (monzone.bin), each with its tiles
// in the directory named after the map beside it (copy both to keep a build: `mkdir -p
// .research/before && cp -R src/sim/map/monzone.bin src/sim/map/monzone .research/before/`), prints
// each one's map stamp (map-stamp.ts: the commit it was built from, or that it is unreadable),
// joins each whole (map-file.ts; the decoders throw on another format version) and prints one
// block per category that differs, or "no differences". Exits 0 when the maps are the same or
// differ only in the categories `--except` accepts (still printed, and named as accepted), 1 when
// any other category differs, 2 on bad arguments (a category it does not know among them) or a map
// file it cannot read.
// The build hash is not compared (it changes with anything else); the baked tables are.
// - A key it does not compare, at the top level or inside a part it reads key by key (heightmap,
//   graph, walls, railway, spawns, place), is listed under "unhandled keys" whether or not it differs, so
//   a key a later map adds is never passed over as "no differences".
// - Order is ignored, but for the walls and the trees: lists compare as multisets of their items
//   (wall segments with their levels, trees, areas, barriers, graph nodes and edges), or matched by id where items
//   have one (roads, buildings, water, rail, pois; districts by name), the pieces that share an id
//   in order of occurrence. The walls of each kind and the trees both maps hold must also stand in
//   the same order: the physics resolves contacts in wall order (another order lets a car into a
//   building at a corner), and the trees' order is the trunks' in a query (the birds' trees), so a
//   reorder is a difference of its own, counted as the fewest items that must move (items with a
//   copy added or removed left out). A tree on a spot both maps plant must keep its id there too:
//   the id seeds its look.
// - Buildings equal in every field but their id pair up first, one to one in order of occurrence,
//   and are counted as renumbered (`ids:` under buildings) before the rest are matched by id: a new
//   numbering of the survey's buildings (survey-ids.ts) is that one line, not every building
//   removed and added.
// - Indices into other lists are compared as what they point at: a graph edge as its two nodes'
//   coordinates and its road's id, a level crossing's road as its id, a farm's building as its id
//   (a renumbered one's in the second map) and first vertex, so inserting one road does not
//   renumber every edge into a difference, nor does renumbering the buildings change every farm.
// - The heightmap compares the nodes both grids share (they must line up: one cell size, origins
//   whole cells apart): how many differ, by how much at most and RMS (m), and where; the land cover
//   the cells both share.
import { pathToFileURL } from "node:url"

import { hasBit } from "../sim/bits.ts"
import { offsetAt } from "../sim/map/lane-table.ts"
import type { LaneClass } from "../sim/vehicles.ts"
import {
  addFlat,
  type Bag,
  bagOf,
  type Box,
  boxText,
  canon,
  counts,
  emptyBox,
  fieldChanges,
  flatLine,
  keyedDiff,
  type Renumbered,
  renumbered,
} from "./diff-lists.ts"
import { type Category, exitCodeOf, parseArgs } from "./map-diff-args.ts"
import { diffCoarse, diffCover, diffHeightmap, idLines, orderedLines } from "./map-diff-dense.ts"
import { type JoinedMap, readWholeMap } from "./map-file.ts"
import { stampLine } from "./map-stamp.ts"

/** One category that differs: its name and the report's lines for it. */
interface Block {
  readonly category: Category
  readonly lines: ReadonlyArray<string>
}

/** Items listed per kind of change before "... and n more". */
const LIST = 10
/** Renumbered buildings listed before "... and n more": a new numbering renumbers them all alike. */
const RENUMBERED = 3

type MonzoneMap = JoinedMap

const TOP_FIELDS = ["origin", "mPerDeg", "bounds", "place"] as const
const WALL_KINDS = ["walk", "shore", "drive"] as const
const RAILWAY_PARTS = ["lines", "stations", "crossings", "platforms"] as const

/**
 * The walls of `kind` as (ax, ay, bx, by, level) tuples, a wall with no level (the shore's, and most
 * others) at −Infinity, so equal walls compare equal: a wall that only took a level differs.
 */
const levelled = (walls: MonzoneMap["walls"], kind: (typeof WALL_KINDS)[number]): Float64Array => {
  const flat = walls[kind],
    levels = kind === "shore" ? undefined : walls.levels[kind],
    out = new Float64Array((flat.length / 4) * 5)
  for (let w = 0; w < flat.length / 4; w++) {
    for (let c = 0; c < 4; c++) out[5 * w + c] = flat[4 * w + c]!
    const level = levels?.[w] ?? NaN
    out[5 * w + 4] = Number.isNaN(level) ? -Infinity : level
  }
  return out
}

/** The keys `diffMaps` compares, per part it reads key by key ("" the top level); any other key is unhandled. */
const COMPARED: ReadonlyArray<readonly [string, (m: MonzoneMap) => object, ReadonlyArray<string>]> =
  [
    [
      "",
      (m) => m,
      [
        // the decoders read one version only, so both maps have the same
        "version",
        // anything else that differs changes it
        "hash",
        "name",
        ...TOP_FIELDS,
        "outline",
        "tiles",
        "place",
        "heightmap",
        "cover",
        "coarse",
        "walls",
        "trees",
        "treeIds",
        "roads",
        "buildings",
        "water",
        "rail",
        "railway",
        "areas",
        "barriers",
        "pois",
        "lifts",
        "districts",
        "spawns",
        "graph",
        "lanes",
        "farmEdges",
        "farms",
        "lamps",
      ] satisfies ReadonlyArray<keyof MonzoneMap>,
    ],
    ["heightmap", (m) => m.heightmap, ["cell", "cols", "rows", "x0", "y0", "ax", "ay", "data"]],
    ["graph", (m) => m.graph, ["xy", "edges", "traffic", "walk"]],
    ["walls", (m) => m.walls, [...WALL_KINDS, "levels", "reach", "lattice", "counts"]],
    ["coarse", (m) => m.coarse, ["cell", "cols", "rows", "x0", "y0", "heights", "cover"]],
    ["railway", (m) => m.railway, RAILWAY_PARTS],
    ["spawns", (m) => m.spawns, ["player", "parked", "police", "carabinieri"]],
    ["place", (m) => m.place, ["floor", "downslope"]],
  ]

/** Each key in either map that `COMPARED` does not list, as `part.key: differs` or `: the same in both`. */
const unhandledKeys = (a: MonzoneMap, b: MonzoneMap): Array<string> =>
  COMPARED.flatMap(([part, of, keys]) => {
    const u: Record<string, unknown> = { ...of(a) },
      v: Record<string, unknown> = { ...of(b) }
    return [...new Set([...Object.keys(u), ...Object.keys(v)])]
      .filter((k) => !keys.includes(k))
      .map(
        (k) =>
          `${part === "" ? k : `${part}.${k}`}: ${canon(u[k]) === canon(v[k]) ? "the same in both" : "differs"}`,
      )
  })

/** Appends up to `limit` entries, indented, then how many more there are. */
const listed = (out: Array<string>, entries: ReadonlyArray<string>, limit = LIST): void => {
  for (const e of entries.slice(0, limit)) out.push(`  ${e}`)
  if (entries.length > limit) out.push(`  ... and ${entries.length - limit} more`)
}

/** Grows `box` round an item's geometry: `pts`, `outer`, `axis`, `rings` or its `x`, `y`. */
const itemBox = (box: Box, item: object): void => {
  const v = item as {
    readonly pts?: ReadonlyArray<number>
    readonly outer?: ReadonlyArray<number>
    readonly axis?: ReadonlyArray<number>
    readonly rings?: ReadonlyArray<ReadonlyArray<number>>
    readonly x?: number
    readonly y?: number
  }
  for (const flat of [v.pts, v.outer, v.axis, ...(v.rings ?? [])])
    if (flat !== undefined) addFlat(box, flat)
  if (v.x !== undefined && v.y !== undefined) addFlat(box, [v.x, v.y])
}

/** One line per named part that differs, `name: counts, box`. */
const partLines = (parts: ReadonlyArray<readonly [string, string | undefined]>): Array<string> =>
  parts.flatMap(([name, line]) => (line === undefined ? [] : [`${name}: ${line}`]))

/** The counts and box of a multiset diff of items by their content. */
const bagLine = (
  a: ReadonlyArray<object>,
  b: ReadonlyArray<object>,
): readonly [string | undefined, Bag] => {
  const bag = bagOf(a, b)
  if (bag.added.length + bag.removed.length === 0) return [undefined, bag]
  const box = emptyBox()
  for (const i of bag.removed) itemBox(box, a[i]!)
  for (const j of bag.added) itemBox(box, b[j]!)
  return [`${counts(0, bag.added.length, bag.removed.length)}${boxText(box)}`, bag]
}

/** Areas or barriers as a multiset by content, the counts also per kind (`forest +1 -2`). */
const kindLines = (
  a: ReadonlyArray<{ readonly kind: string }>,
  b: ReadonlyArray<{ readonly kind: string }>,
): Array<string> => {
  const [line, bag] = bagLine(a, b)
  if (line === undefined) return []
  const kinds = new Map<string, { plus: number; minus: number }>()
  const count = (kind: string, plus: number, minus: number) => {
    const c = kinds.get(kind) ?? { plus: 0, minus: 0 }
    kinds.set(kind, { plus: c.plus + plus, minus: c.minus + minus })
  }
  for (const j of bag.added) count(b[j]!.kind, 1, 0)
  for (const i of bag.removed) count(a[i]!.kind, 0, 1)
  const per = [...kinds].map(
    ([kind, { plus, minus }]) =>
      `${kind}${plus > 0 ? ` +${plus}` : ""}${minus > 0 ? ` -${minus}` : ""}`,
  )
  return [`${line} (${per.join(", ")})`]
}

interface Named {
  readonly id?: number
  readonly name?: string
}

/** Items matched by `key`: the counts and box, then each changed item with its changed fields, each removed and each added item. */
const keyedLines = <T extends Named>(
  noun: string,
  a: ReadonlyArray<T>,
  b: ReadonlyArray<T>,
  key: (item: T) => string | number,
): Array<string> => {
  const d = keyedDiff(a, b, key)
  if (d.changed.length + d.added.length + d.removed.length === 0) return []
  const label = (t: T) =>
    [noun, t.id === undefined ? "" : String(t.id), t.name === undefined ? "" : `"${t.name}"`]
      .filter((s) => s !== "")
      .join(" ")
  const box = emptyBox()
  for (const t of [...d.removed, ...d.added, ...d.changed.flat()]) itemBox(box, t)
  const out = [`${counts(d.changed.length, d.added.length, d.removed.length)}${boxText(box)}`]
  listed(
    out,
    d.changed.map(([p, q]) => `changed ${label(p)}: ${fieldChanges(p, q).join(", ")}`),
  )
  listed(
    out,
    d.removed.map((t) => `removed ${label(t)}`),
  )
  listed(
    out,
    d.added.map((t) => `added ${label(t)}`),
  )
  return out
}

/**
 * The buildings: those `ids` leaves unpaired matched by id (`keyedLines`), then how many of the
 * buildings both maps hold equal in every field but their id are renumbered, their box and the
 * first few as `a.id -> b.id`.
 */
const buildingLines = (
  a: MonzoneMap["buildings"],
  b: MonzoneMap["buildings"],
  ids: Renumbered,
): Array<string> => {
  const inA = new Set(ids.pairs.map(([i]) => i)),
    inB = new Set(ids.pairs.map(([, j]) => j))
  const out = keyedLines(
    "building",
    a.filter((_, i) => !inA.has(i)),
    b.filter((_, j) => !inB.has(j)),
    (t) => t.id,
  )
  if (ids.pairs.length === 0) return out
  const box = emptyBox()
  for (const [i] of ids.pairs) itemBox(box, a[i]!)
  out.push(
    `ids: ${ids.pairs.length} of ${ids.shared} buildings both maps hold renumbered${boxText(box)}`,
  )
  listed(
    out,
    ids.pairs.map(([i, j]) => `renumbered building ${a[i]!.id} -> ${b[j]!.id}`),
    RENUMBERED,
  )
  return out
}

/** `list[k]`, or an error naming the list when an index points past it (the map's parts disagree). */
const at = <T>(list: ReadonlyArray<T>, k: number, what: string): T => {
  const item = list[k]
  if (item === undefined) throw new Error(`an index points at ${what} ${k} of ${list.length}`)
  return item
}

/** Graph node `n`'s coordinates. */
const nodeXy = (m: MonzoneMap, n: number): [number, number] => [
  at(m.graph.xy, 2 * n, "graph coordinate"),
  at(m.graph.xy, 2 * n + 1, "graph coordinate"),
]

/** The graph with its indices resolved: nodes (x, y), edges and the traffic and walk sets as (ax, ay, bx, by, road id). */
const graphTuples = (m: MonzoneMap) => {
  const { edges } = m.graph
  const all = Array.from({ length: edges.length / 3 }, (_, e) => [
    ...nodeXy(m, edges[3 * e]!),
    ...nodeXy(m, edges[3 * e + 1]!),
    at(m.roads, edges[3 * e + 2]!, "road").id,
  ])
  return {
    nodes: m.graph.xy,
    edges: all.flat(),
    traffic: m.graph.traffic.flatMap((e) => at(all, e, "graph edge")),
    walk: m.graph.walk.flatMap((e) => at(all, e, "graph edge")),
  }
}

/** The railway with its indices resolved: a rail piece as its id and first vertex, a road as its id, graph nodes as coordinates, an area as its kind and first vertex. */
const railwayParts = (m: MonzoneMap) => {
  const railRef = (r: number) => {
    const piece = at(m.rail, r, "rail piece")
    return `${piece.id}@${piece.pts[0]},${piece.pts[1]}`
  }
  const areaRef = (k: number) => {
    const area = at(m.areas, k, "area")
    return `${area.kind}@${area.rings[0]?.[0]},${area.rings[0]?.[1]}`
  }
  const { lines, stations, crossings, platforms } = m.railway
  return {
    lines: lines.map((l) => ({
      ...l,
      pieces: l.pieces.map((p) => ({ rail: railRef(p.rail), rev: p.rev })),
    })),
    stations,
    crossings: crossings.map((c) => ({
      ...c,
      road: at(m.roads, c.road, "road").id,
      nodes: c.nodes.map((n) => nodeXy(m, n)),
    })),
    platforms: platforms.map((p) => ({ ...p, area: areaRef(p.area) })),
  }
}

/**
 * The baked tables with their indices resolved: each lane class's lanes per traffic edge (its two ends
 * and road id, then the two sides), the farm edges each by its two ends and road id (none in a build
 * upgraded from version 12), each farm by its building's id and first vertex; a building
 * `renamed` holds (by its index) goes by the id it gives, the other map's.
 */
const bakedParts = (
  m: MonzoneMap,
  edges: ReadonlyArray<number>,
  renamed: ReadonlyMap<number, number> = new Map(),
) => {
  const traffic = m.graph.traffic.map((_, k) => edges.slice(5 * k, 5 * k + 5))
  return {
    lanes: Object.fromEntries(
      (Object.keys(m.lanes.slots) as Array<LaneClass>).map((cls) => [
        cls,
        traffic.map((edge, k) => ({
          edge,
          sides: [offsetAt(m.lanes, cls, 2 * k), offsetAt(m.lanes, cls, 2 * k + 1)],
        })),
      ]),
    ),
    farmEdges: traffic
      .filter((_, k) => hasBit(m.farmEdges, k))
      .map((edge) => ({ pts: edge.slice(0, 4), road: edge[4] })),
    farms: m.farms.map((f) => {
      const b = at(m.buildings, f.building, "building")
      return { ...f, building: `${renamed.get(f.building) ?? b.id}@${b.outer[0]},${b.outer[1]}` }
    }),
  }
}

/** The Carabinieri's cars' parking with each spot resolved to its pose and level, so a renumbered spot is no difference. */
const carabinieri = (m: MonzoneMap) =>
  m.spawns.carabinieri.map(({ spot, rest }) => ({
    ...at(m.spawns.parked, spot, "parked spot"),
    rest,
  }))

/** The name, origin, metres per degree, bounds and place. */
const diffTop = (a: MonzoneMap, b: MonzoneMap): Array<string> => [
  ...(a.name === b.name ? [] : [`name: ${a.name} -> ${b.name}`]),
  ...TOP_FIELDS.flatMap((k) => {
    const changes = fieldChanges(a[k], b[k])
    return changes.length > 0 ? [`${k}: ${changes.join(", ")}`] : []
  }),
]

/**
 * The play area's outline rings as a multiset by content, with the box of the rings only one map
 * has; a map built before the outline (issue #7) has none.
 */
const diffOutline = (a: MonzoneMap, b: MonzoneMap): Array<string> => {
  const ra = a.outline ?? [],
    rb = b.outline ?? []
  const bag = bagOf(ra, rb)
  if (bag.added.length + bag.removed.length === 0) return []
  const box = emptyBox()
  for (const i of bag.removed) addFlat(box, ra[i]!)
  for (const j of bag.added) addFlat(box, rb[j]!)
  return [`rings: ${counts(0, bag.added.length, bag.removed.length)}${boxText(box)}`]
}

/** Every category in which `a` and `b` differ, in a fixed order; none when the maps are the same. */
export const diffMaps = (a: MonzoneMap, b: MonzoneMap): ReadonlyArray<Block> => {
  const ga = graphTuples(a),
    gb = graphTuples(b)
  const ra = railwayParts(a),
    rb = railwayParts(b)
  const player = fieldChanges(a.spawns.player, b.spawns.player)
  const pa = a.spawns.police,
    pb = b.spawns.police
  const police =
    pb === undefined
      ? pa === undefined
        ? []
        : ["removed"]
      : pa === undefined
        ? [`added at ${pb.x}, ${pb.y}`]
        : fieldChanges(pa, pb)
  const ids = renumbered(a.buildings, b.buildings)
  const ba = bakedParts(a, ga.traffic, new Map(ids.pairs.map(([i, j]) => [i, b.buildings[j]!.id]))),
    bb = bakedParts(b, gb.traffic)
  const classes = [...new Set([...Object.keys(ba.lanes), ...Object.keys(bb.lanes)])].sort()
  const blocks: ReadonlyArray<Block> = [
    { category: "unhandled keys", lines: unhandledKeys(a, b) },
    { category: "top level", lines: diffTop(a, b) },
    { category: "outline", lines: diffOutline(a, b) },
    { category: "tiles", lines: [bagLine(a.tiles, b.tiles)[0] ?? []].flat() },
    { category: "heightmap", lines: diffHeightmap(a.heightmap, b.heightmap) },
    { category: "cover", lines: diffCover(a, b) },
    {
      category: "walls",
      lines: [
        ...WALL_KINDS.flatMap((k) =>
          orderedLines(k, "segments", levelled(a.walls, k), levelled(b.walls, k), 5, 4),
        ),
        ...(a.walls.reach === b.walls.reach ? [] : [`reach: ${a.walls.reach} -> ${b.walls.reach}`]),
        ...(["lattice", "counts"] as const).flatMap((k) => {
          const changes = fieldChanges(a.walls[k], b.walls[k])
          return changes.length > 0 ? [`${k}: ${changes.join(", ")}`] : []
        }),
      ],
    },
    { category: "coarse", lines: diffCoarse(a.coarse, b.coarse) },
    {
      category: "trees",
      lines: [...orderedLines("", "trees", a.trees, b.trees, 3, 2), ...idLines(a, b)],
    },
    { category: "roads", lines: keyedLines("road", a.roads, b.roads, (r) => r.id) },
    { category: "buildings", lines: buildingLines(a.buildings, b.buildings, ids) },
    { category: "water", lines: keyedLines("water", a.water, b.water, (r) => r.id) },
    { category: "rail", lines: keyedLines("rail", a.rail, b.rail, (r) => r.id) },
    {
      category: "railway",
      lines: partLines(RAILWAY_PARTS.map((k) => [k, bagLine(ra[k], rb[k])[0]])),
    },
    { category: "areas", lines: kindLines(a.areas, b.areas) },
    { category: "barriers", lines: kindLines(a.barriers, b.barriers) },
    { category: "pois", lines: keyedLines("poi", a.pois, b.pois, (p) => p.id) },
    { category: "lifts", lines: keyedLines("lift", a.lifts ?? [], b.lifts ?? [], (l) => l.id) },
    {
      category: "districts",
      lines: keyedLines("district", a.districts, b.districts, (d) => d.name),
    },
    {
      category: "spawns",
      lines: [
        ...(player.length > 0 ? [`player: ${player.join(", ")}`] : []),
        ...(police.length > 0 ? [`police: ${police.join(", ")}`] : []),
        ...partLines([
          ["parked", bagLine(a.spawns.parked, b.spawns.parked)[0]],
          ["carabinieri", bagLine(carabinieri(a), carabinieri(b))[0]],
        ]),
      ],
    },
    {
      category: "graph",
      lines: partLines([
        ["nodes", flatLine(ga.nodes, gb.nodes, 2, 2)],
        ["edges", flatLine(ga.edges, gb.edges, 5, 4)],
        ["traffic", flatLine(ga.traffic, gb.traffic, 5, 4)],
        ["walk", flatLine(ga.walk, gb.walk, 5, 4)],
      ]),
    },
    {
      category: "lanes",
      lines: partLines(
        classes.map((cls) => [cls, bagLine(ba.lanes[cls] ?? [], bb.lanes[cls] ?? [])[0]]),
      ),
    },
    { category: "farm edges", lines: [bagLine(ba.farmEdges, bb.farmEdges)[0] ?? []].flat() },
    { category: "farms", lines: [bagLine(ba.farms, bb.farms)[0] ?? []].flat() },
    { category: "lamps", lines: [bagLine(a.lamps, b.lamps)[0] ?? []].flat() },
  ]
  return blocks.filter((block) => block.lines.length > 0)
}

/**
 * The report: each block's category, then its lines indented, then which categories differ and which of them `accepted`
 * holds; "no differences" when there are no blocks.
 */
export const formatDiff = (
  blocks: ReadonlyArray<Block>,
  accepted: ReadonlySet<Category> = new Set(),
): string => {
  if (blocks.length === 0) return "no differences"
  const taken = blocks.filter((block) => accepted.has(block.category))
  return [
    ...blocks.flatMap((block) => [`${block.category}:`, ...block.lines.map((line) => `  ${line}`)]),
    `${blocks.length} ${blocks.length === 1 ? "category differs" : "categories differ"}: ${blocks.map((block) => block.category).join(", ")}${taken.length > 0 ? `; accepted (--except): ${taken.map((block) => block.category).join(", ")}` : ""}`,
  ].join("\n")
}

/** The whole map whose global file is at `path` (its tiles beside it); errors name the file. */
const readMap = (path: string): MonzoneMap => {
  try {
    return readWholeMap(pathToFileURL(path))
  } catch (error) {
    throw new Error(`${path}: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    })
  }
}

if (import.meta.main) {
  try {
    const { a, b, except } = parseArgs(process.argv.slice(2))
    console.log(`${stampLine(a)}\n${stampLine(b)}`)
    const blocks = diffMaps(readMap(a), readMap(b))
    console.log(formatDiff(blocks, except))
    process.exitCode = exitCodeOf(blocks, except)
  } catch (error) {
    console.error(`map-diff: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 2
  }
}
