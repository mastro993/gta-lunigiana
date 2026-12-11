// Per comune, how much of a part's play area each source maps: the runbook's step 2 table (issue
// #3), pasted in the part's PR. Run: node src/tools/coverage.ts <part> [--refresh]
// (pnpm coverage <part>). Needs .research/<part>/index.json (`rt-index`) and the part's manifest,
// data/parts/<part>.json, with its picks (`pick-sheets`, `pick-lidar`): it throws without them, and
// on a mistyped flag. The rows are the comuni, OSM boundary=administrative admin_level=8
// relations meeting the part's box (`osmOver`: the pinned extracts in data/raw/osm where they cover
// the box, the OSM API's /map for the rest, each comune whole from /relation/<id>/full); the
// columns:
// - CTR 2019: the AZR mapped areas of the manifest's sheets (the archives `fetch-rt` caches);
// - LiDAR <lot>: the tiles in fetch-rt's order (every earlier part's manifest's, then the part's), on
//   the index's footprints; a cell takes the lot of the first tile holding it, as `fetch-rt`'s
//   mosaic keeps the first value;
// - no LiDAR: the cells no tile holds, which `fetch-rt` fills through the fallback chain;
// - DSM 2021, 10 m DTM, DTM Liguria, DTM 5x5: the sources `fetch-rt`'s chain took past the LiDAR,
//   read from the terrain it wrote for the part, once it has written every play-area cell's: for a
//   Lunigiana part the files of its tiles (data/raw/rt/dtm/<i>_<j>.bin, `tileSource`), for a test
//   region with terrain of its own its mosaic (`dtm-src.bin`);
// - forest: the UCS 2019 woods (311–313, 324; WFS, box + 500 m), OSM forest (landuse=forest,
//   natural=wood, over the same box, each multipolygon whole), and the share of the woods OSM also
//   marks as forest.
// Measured on 10 m cells, a cell counted when its centre lies in the play area (the part's mask, or
// else its rectangles). Prints the table and the picture's legend; writes .research/<part>/coverage.md
// and coverage.png. The comuni and OSM's forest, in local metres, and the WFS answer are cached in
// .research/<part>/ (coverage-osm.json, ucs.gml), each once it reads as complete; --refresh asks
// again.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { parseArgs } from "node:util"

import { TILE } from "../sim/map/kinds.ts"
import { UCS, ctrUrl, parseGml, wfsUrl } from "./cartoteca.ts"
import {
  LEGEND,
  type Polygon,
  coverageImage,
  coverageTable,
  gridOver,
  mask,
  paint,
  playMask,
  tally,
} from "./coverage-grid.ts"
import { gaussBoagaToLatLon, latLonToGaussBoaga, utm32ToLatLon } from "./crs.ts"
import { CELL, type DtmTile, partTiles, readTile } from "./dtm-tiles.ts"
import { loadDtm } from "./dtm.ts"
import { NONE } from "./fill-chain.ts"
import { fromLocal, gaussBoagaBox, toLocal } from "./geometry.ts"
import { type Manifest, readManifest } from "./manifest.ts"
import { getText, pool } from "./net.ts"
import { bboxOf, osmOver, wholeRelations } from "./osm-box.ts"
import { type Osm, assembleRings } from "./osm.ts"
import { earlierParts } from "./pick-lidar.ts"
import { encodePngRgb } from "./png.ts"
import { type Part, dtmDir, partOf, rectsBox, regionOfPart } from "./region.ts"
import { fetchZip, mustFind } from "./rt-cache.ts"
import { readIndex } from "./rt-index-file.ts"
import { parseShp } from "./shp.ts"
import type { Source } from "./terrain-sources.ts"

/** Cell size, m: 0.01 ha cells keep a 78 km² part under a million cells. */
const RES = 10
/** The fetched terrain's sources past the LiDAR, and their columns' titles: one for every source the chain has. */
const FILLS = {
  dsm2021: "DSM 2021",
  dtm10: "10 m DTM",
  lig: "DTM Liguria",
  rer: "DTM 5x5",
  sea: "Sea",
} as const satisfies Record<Exclude<Source, "lidar">, string>
const FILL_SOURCES: ReadonlyArray<string> = Object.keys(FILLS)
/** UCS 2019 classes that are woods: broadleaf, conifer and mixed woods, and woodland in regrowth. */
const WOODS: ReadonlySet<string> = new Set(["311", "312", "313", "324"])
/** Archives downloaded at once. */
const LIMIT = 4

/** An OSM ring of node ids (first id repeated last) as a flat local ring. */
const localRing = (osm: Osm, nds: ReadonlyArray<string>): Array<number> =>
  nds.slice(0, -1).flatMap((id) => {
    const n = osm.nodes.get(id)
    if (n === undefined) throw new Error(`OSM node ${id} missing`)
    return toLocal(n.lat, n.lon)
  })

/** A multipolygon or boundary relation's rings in local metres: the outer rings assembled from its member ways, then the inner ones. */
export const osmPolygon = (osm: Osm, rel: Parameters<typeof assembleRings>[1]): Polygon =>
  ["outer", "inner"].flatMap((role) =>
    assembleRings(osm, rel, role).map((ring) => localRing(osm, ring)),
  )

const isForest = (tags: Readonly<Record<string, string>>): boolean =>
  tags.landuse === "forest" || tags.natural === "wood"
const isComune = (tags: Readonly<Record<string, string>>): boolean =>
  tags.boundary === "administrative" && tags.admin_level === "8"

/** OSM forest: closed ways and multipolygon relations tagged landuse=forest or natural=wood. */
export const forestPolygons = (osm: Osm): Array<Polygon> => [
  ...[...osm.ways.values()]
    .filter((w) => isForest(w.tags) && w.nds.length > 3 && w.nds[0] === w.nds.at(-1))
    .map((w) => [localRing(osm, w.nds)]),
  ...[...osm.relations.values()]
    .filter((r) => isForest(r.tags) && r.tags.type === "multipolygon")
    .map((r) => osmPolygon(osm, r)),
]

/** A comune: its name and rings. */
interface Comune {
  readonly name: string
  readonly polygon: Polygon
}

/** The comuni: admin_level 8 boundary relations, by relation id, each its name and rings. */
const comuniOf = (osm: Osm): Array<Comune> =>
  [...osm.relations.values()]
    .filter((r) => isComune(r.tags))
    .toSorted((a, b) => Number(a.id) - Number(b.id))
    .map((r) => ({ name: r.tags.name ?? `relation ${r.id}`, polygon: osmPolygon(osm, r) }))

/** The text cached at `path`, or `ask()`'s answer (which throws on a bad one), cached, when there is none or `refresh` is set. */
const cached = async (
  path: string,
  refresh: boolean,
  ask: () => Promise<string>,
): Promise<string> => {
  if (!refresh && existsSync(path)) return readFileSync(path, "utf8")
  const name = relative(join(import.meta.dirname, "../.."), path),
    start = performance.now()
  console.log(`asking for ${name}`)
  const text = await ask()
  writeFileSync(path, text)
  console.log(`cached ${name} in ${Math.round((performance.now() - start) / 1000)} s`)
  return text
}

/** The UCS features of the WFS answer at `url`, cached at `path`: an answer that does not parse throws and is never cached. */
export const readUcs = async (
  path: string,
  refresh: boolean,
  url: string,
): Promise<ReturnType<typeof parseGml>> =>
  parseGml(await cached(path, refresh, () => getText(url).then((t) => (parseGml(t), t))))

/**
 * The LiDAR tiles in the order `fetch-rt` mosaics them for `part`, each its index footprint: every
 * earlier part's manifest's (`earlierParts`), whose tiles hold the cells they wrote first (lucido's
 * strip beside Fivizzano's), then the part's own. An earlier part's tile the part's index does not
 * list lies past its box; one of its own throws.
 */
export const mosaicTiles = <T>(
  part: Part,
  footprints: ReadonlyMap<string, T>,
  manifestOf: (p: Part) => Pick<Manifest, "lidar">,
): Array<T> => [
  ...earlierParts(part).flatMap((p) =>
    manifestOf(p).lidar.flatMap((name) => {
      const tile = footprints.get(name)
      return tile === undefined ? [] : [tile]
    }),
  ),
  ...manifestOf(part).lidar.map((name) => {
    const tile = footprints.get(name)
    if (tile === undefined) throw new Error(`${name} not in the index: run rt-index ${part.key}`)
    return tile
  }),
]

/** Part `key`'s `manifest` when it picks CTR sheets or LiDAR tiles (a part without one reads as empty); throws saying to pick them otherwise. */
export const checkPicks = (key: string, manifest: Manifest): Manifest => {
  if (manifest.ctr.length === 0 && manifest.lidar.length === 0)
    throw new Error(
      `no picks in data/parts/${key}.json: run pnpm pick-sheets ${key} --write and pnpm pick-lidar ${key} --write first`,
    )
  return manifest
}

/**
 * The comuni and OSM's forest over `part`'s box, in local metres: what `osmOver` reads there, with
 * each relation's member ways it holds, and each comune and forest multipolygon among them made
 * whole (`wholeRelations`), as Overpass's recursion down gave them.
 */
const areasOver = async (
  part: Part,
): Promise<{ readonly comuni: Array<Comune>; readonly forest: Array<Polygon> }> => {
  const osm = await osmOver(bboxOf(rectsBox(part.rects)), { members: true })
  const areas = [...osm.relations.values()].filter(
    (r) => isComune(r.tags) || (isForest(r.tags) && r.tags.type === "multipolygon"),
  )
  const whole = await wholeRelations(
    osm,
    areas.map((r) => r.id),
  )
  return { comuni: comuniOf(whole), forest: forestPolygons(whole) }
}

/** The mapped area (AZR) of each 2019 CTR sheet, EPSG:6707, as local polygons. */
const ctrMapped = async (sheets: ReadonlyArray<string>): Promise<Array<Polygon>> =>
  (
    await pool(sheets, LIMIT, async (sheet) => {
      const dir = await fetchZip(ctrUrl(sheet))
      const file = (ext: string) => readFileSync(mustFind(dir, `S_${sheet}_2019_AZR.${ext}`))
      return parseShp(file("shp"), file("dbf"), `${sheet} AZR`).map((rec) =>
        rec.parts.map((part) => part.flatMap(([e, n]) => toLocal(...utm32ToLatLon(e, n)))),
      )
    })
  ).flat()

/**
 * Each play-area cell's source past the LiDAR (`source` at its centre), 1-based into FILLS' columns;
 * 0 = the LiDAR, or outside the play area (`play` 0), which is never asked. Undefined when `source`
 * has none for a play-area cell: its terrain is not fetched yet. Throws on a source with no column,
 * which would otherwise count as LiDAR.
 */
export const fillLayer = (
  grid: ReturnType<typeof gridOver>,
  play: Uint16Array,
  source: (x: number, y: number) => string | undefined,
): Uint16Array | undefined => {
  const out = new Uint16Array(grid.cols * grid.rows)
  for (let row = 0; row < grid.rows; row++)
    for (let col = 0; col < grid.cols; col++) {
      if (play[row * grid.cols + col] === 0) continue
      const name = source(grid.x0 + (col + 0.5) * grid.res, grid.y0 + (row + 0.5) * grid.res)
      if (name === undefined) return undefined
      if (name === "lidar") continue
      const code = FILL_SOURCES.indexOf(name) + 1
      if (code === 0) throw new Error(`no coverage column for terrain source ${name}`)
      out[row * grid.cols + col] = code
    }
  return out
}

/**
 * The terrain source at a local point from the tile files of a part's tiles (`files`, as `readTile`
 * reads them): the source of the lattice cell nearest the point, in the file of the tile whose square
 * holds it, which reaches HALO past it. Undefined where that tile has no file, or its file holds no
 * height there: its part's fetch has not written it.
 */
export const tileSource = (
  files: ReadonlyArray<{ readonly i: number; readonly j: number; readonly tile: DtmTile }>,
): ((x: number, y: number) => string | undefined) => {
  const byKey = new Map(files.map(({ i, j, tile }) => [`${i}_${j}`, tile]))
  return (x, y) => {
    const t = byKey.get(`${Math.floor(x / TILE)}_${Math.floor(y / TILE)}`)
    if (t === undefined) return undefined
    const [e, n] = latLonToGaussBoaga(...fromLocal(x, y))
    const code = t.codes[Math.round((n - t.n0) / CELL) * t.cols + Math.round((e - t.e0) / CELL)]!
    return code === NONE ? undefined : t.names[code]
  }
}

/** An EPSG:3003 polygon (flat rings) in local metres. */
const gbPolygon = (rings: ReadonlyArray<ReadonlyArray<number>>): Polygon =>
  rings.map((ring) =>
    ring.flatMap((v, i) => (i % 2 === 1 ? [] : toLocal(...gaussBoagaToLatLon(v, ring[i + 1]!)))),
  )

const main = async (): Promise<void> => {
  const { values, positionals } = parseArgs({
    strict: true,
    allowPositionals: true,
    options: { refresh: { type: "boolean" } },
  })
  const part = partOf(positionals[0])
  const refresh = values.refresh === true
  const manifest = checkPicks(part.key, readManifest(part.key)),
    index = readIndex(part.key)
  const dir = join(import.meta.dirname, "../../.research", part.key)
  mkdirSync(dir, { recursive: true })

  const footprints = new Map(index.lidar.flatMap((t) => (t.dtm === undefined ? [] : [[t.dtm, t]])))
  const tiles = mosaicTiles(part, footprints, (p) => readManifest(p.key))
  const lots = [...new Set(tiles.map((t) => t.lot))]

  const { comuni, forest } = JSON.parse(
    await cached(join(dir, "coverage-osm.json"), refresh, async () =>
      JSON.stringify(await areasOver(part)),
    ),
  ) as Awaited<ReturnType<typeof areasOver>>
  const ucs = await readUcs(
    join(dir, "ucs.gml"),
    refresh,
    wfsUrl(UCS.map, UCS.layer, gaussBoagaBox(part.rects, UCS.pad)),
  )

  const woods = ucs.flatMap(({ attrs, polygons }) =>
    WOODS.has(attrs.ucs2019 ?? "") ? polygons.map(gbPolygon) : [],
  )
  const grid = gridOver(part.rects, RES),
    play = playMask(grid, part)
  // The terrain fetch-rt wrote for the part, once it has: each play-area cell's source past the
  // LiDAR, from the files of the part's tiles, or a test region's own mosaic.
  const region = regionOfPart(part),
    root = join(import.meta.dirname, "../.."),
    terrainDir = join(root, dtmDir(region))
  const terrain = region.ownTerrain
    ? `${relative(root, terrainDir)}/dtm-src.bin`
    : `the files of its tiles in ${relative(root, terrainDir)}/dtm`
  const source = region.ownTerrain
    ? existsSync(join(terrainDir, "dtm-src.bin"))
      ? loadDtm(terrainDir, region).source!
      : undefined
    : tileSource(
        partTiles(part.rects, region.bounds).flatMap(({ i, j }) => {
          const tile = readTile(join(terrainDir, "dtm"), i, j)
          return tile === undefined ? [] : [{ i, j, tile }]
        }),
      )
  const fill = source === undefined ? undefined : fillLayer(grid, play, source),
    fetched = fill !== undefined
  const layers = {
    play,
    comune: paint(
      grid,
      comuni.map((c, i) => ({ value: i + 1, polygons: [c.polygon] })),
    ),
    ctr: mask(grid, await ctrMapped(manifest.ctr)),
    lot: paint(
      grid,
      tiles.map((t) => ({ value: lots.indexOf(t.lot) + 1, polygons: t.polygons.map(gbPolygon) })),
    ),
    ucs: mask(grid, woods),
    osm: mask(grid, forest),
    ...(fill === undefined ? {} : { fill }),
  }
  const rows = tally(
    layers,
    comuni.map((c) => c.name),
    lots.length,
    fetched ? FILL_SOURCES.length : 0,
  )
  const table = coverageTable(rows, lots, RES * RES, fetched ? Object.values(FILLS) : [])
  console.log(`${table}\n\n${LEGEND}`)
  const legend = LEGEND.split("\n")
    .map((l) => `- ${l}`)
    .join("\n")
  const notes = [
    `${RES} m cells, counted when their centre lies in the play area (${part.mask === undefined ? "the part's rectangles" : "the part's mask"}).`,
    `CTR 2019: the AZR of ${manifest.ctr.length} sheets. LiDAR: ${tiles.length} tiles, first wins in lot order ${lots.join(", ")}.`,
    fetched
      ? `no LiDAR: the fallback chain of ${terrain}, the terrain fetch-rt wrote: ${Object.values(FILLS).join(", ")}.`
      : `no LiDAR: the fallback chain's sources show once fetch-rt has written the part's terrain (${terrain}) over its play area.`,
    "Source columns: km² (share of the comune's play area).",
  ]
  const md = [
    `# Coverage of ${part.key} (${part.title})`,
    notes.join(" "),
    table,
    `coverage.png:\n\n${legend}`,
  ]
  writeFileSync(join(dir, "coverage.md"), `${md.join("\n\n")}\n`)
  writeFileSync(
    join(dir, "coverage.png"),
    encodePngRgb(grid.cols, grid.rows, coverageImage(grid, layers, lots)),
  )
  console.log(
    `wrote .research/${part.key}/coverage.md, coverage.png (${grid.cols} × ${grid.rows} px, ${RES} m per px)`,
  )
}

if (import.meta.main) await main()
