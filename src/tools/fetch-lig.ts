// Downloads Regione Liguria's sources over a part (issue #12) and writes them to data/raw/lig/<part>
// (`ligDir`). Run: node src/tools/fetch-lig.ts <part> [tipi | recinzioni]  (pnpm fetch-lig <part>), for a
// Lunigiana part or a test region's (`region.ts`), from its rectangles; `tipi` fetches the forest
// types alone, `recinzioni` the NC5's walls and fences alone, for a part fetched before them. Every answer is CC BY 4.0 (`liguria.ts`),
// and each file's bytes come out the same on every run against the same data: the WFS's per-answer
// `timeStamp` and its page links are dropped, and the WCS gives the same GeoTIFF bytes each time. A
// file whose bytes the lock does not hold is recorded there with its source, for `pnpm pin-raw`
// (`raw-lock.ts`). `fetch-rt` reads the DTM's crops as its chain's step past the 10 m DTMs, so run
// this first.
// - nc5/<layer>.json.gz: the NC5 layers of NC5_LAYERS whose features' bounding boxes meet the
//   part's EPSG:25832 box, sorted by `ogr_fid` (`nc5File`): each feature's attributes as served and
//   its polygons as flat rings [e, n, z, …] on whole centimetres; the mapped area (L6945), one
//   polygon of 942.57 km² over La Spezia's lot, clipped to the box. Each file holds its box and the
//   server's count.
// - nc5/L6883.json.gz and L6881.json.gz: the NC5's walls and fences as lines (`nc5LineFile`).
// - dtm/<i>_<j>.tif: the DTM ed. 2023's native 5 m cells over each 2 km tile the cells fetch-rt
//   fills for the part meet (`dtmTiles`, `dtmCropBox`), as the WCS gives them (a deflated GeoTIFF
//   in EPSG:3003); none for a tile beyond the coverage or without a cell of data (past the regional
//   border), and a crop left from an earlier run that it no longer writes is deleted with its lock
//   entry.
// - uds.json.gz: the land use ed. 2025's polygons of the classes `ucs.ts` keeps, as `ucs.json.gz`
//   holds the Tuscan land cover: {crs, year, polygons: [{id, code, rings}]}, sorted by id (`ID_RLIG`),
//   the code the whole of `COD_USO` (3 or 4 digits), the rings flat [e, n, …] on decimetres; empty
//   where no kept class lies.
// - spiagge.json.gz: the beaches' polygons (Spiagge) whose bounding boxes meet the part's
//   EPSG:25832 box, in the land use's shape: {crs, year, polygons: [{id, code, rings}]}, sorted by
//   id (`ogr_fid`), the code the polygon's physical character (`cod_caratt_fis`: sand, pebbles,
//   rocky shore, fill or a river's course), the rings flat [e, n, …] on decimetres, no other
//   attribute; empty where no beach lies.
// - isobaths.json.gz: the sea floor's isobaths whose bounding boxes meet the part's EPSG:25832 box
//   grown by the floor's reach (`REACH` in sea-floor.ts, so a node by the part's edge reads the
//   contours round it), {crs, lines: [{id, depth, line}]}, sorted by id (`ID1`), the depth in
//   metres under the sea (`VALUE` less its sign), the line flat [e, n, …] on decimetres, no other
//   attribute; empty where no sea lies.
// - tipi.json.gz and tipi-2010.json.gz: the forest types' editions (`FOREST_EDITIONS`), the polygons
//   whose bounding boxes meet the box round the part's 2 km tiles, as its trees stand on the whole of
//   them, in the land use's shape, sorted by id (`ogr_fid`), the code the type's, or a river bed's
//   land use; empty where no wood is mapped.
import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { parseArgs } from "node:util"

import { TILE } from "../sim/map/kinds.ts"
import { forestValue } from "./forest-types.ts"
import { utm32Box } from "./geometry.ts"
import {
  beyondCoverage,
  dtmCropBox,
  dtmCropUrl,
  dtmTiles,
  fetchWfs,
  FOREST_EDITIONS,
  forestPolygons,
  forestQuery,
  isobathLines,
  isobathsQuery,
  NC5_LAYERS,
  nc5File,
  nc5Query,
  spiaggePolygons,
  spiaggeQuery,
  staleCrops,
  udsPolygons,
  udsQuery,
  wfsUrl,
} from "./liguria.ts"
import { NC5_LINES, nc5LineFile } from "./nc5-lines.ts"
import { getText, requestBytes } from "./net.ts"
import { dropRaw, fetchedToday, writeRaw } from "./raw-lock.ts"
import { ligDir, partOf, type Rect, regionOfPart, tilesOf } from "./region.ts"
import { REACH } from "./sea-floor.ts"
import { ENCLOSURES } from "./survey-enclosures.ts"
import { geoTiffRaster } from "./terrain-sources.ts"
import { kindOfCode, UCS_CODES } from "./ucs.ts"

const ROOT = join(import.meta.dirname, "../..")
const { positionals } = parseArgs({ allowPositionals: true, strict: true })
const [, stage] = positionals
if (
  positionals.length === 0 ||
  positionals.length > 2 ||
  (stage !== undefined && stage !== "tipi" && stage !== ENCLOSURES)
)
  throw new Error(`usage: fetch-lig <part> [tipi | ${ENCLOSURES}]`)
const part = partOf(positionals[0])
const OUT = join(ROOT, ligDir(part))
/** The EPSG:25832 box of `rects`, on whole metres outwards: the WFS's box filter is a superset of it. */
const boxOf = (rects: ReadonlyArray<Rect>) =>
  utm32Box(rects).map((v, k) => (k < 2 ? Math.floor(v) : Math.ceil(v))) as unknown as Rect
const box = boxOf(part.rects)

/** The JSON of `value`, gzipped, as `name` under the part's folder, recorded with `source`. */
const writeJson = (name: string, value: unknown, source: string): void =>
  writeRaw(join(OUT, name), Buffer.from(JSON.stringify(value)), source)

const tiles = tilesOf(part.rects).map(({ i, j }): Rect => [
  i * TILE,
  j * TILE,
  (i + 1) * TILE,
  (j + 1) * TILE,
])
if (stage !== "tipi")
  for (const lines of Object.values(NC5_LINES)) {
    const q = nc5Query(lines.layer, box),
      features = await fetchWfs(q, getText)
    writeJson(
      `nc5/${lines.layer}.json.gz`,
      nc5LineFile(q, lines, box, features),
      fetchedToday(wfsUrl(q, 0)),
    )
    console.log({ layer: lines.layer, features: features.length })
  }
if (stage === ENCLOSURES) process.exit()

for (const edition of FOREST_EDITIONS) {
  const q = forestQuery(edition, boxOf(tiles)),
    polygons = forestPolygons(edition, await fetchWfs(q, getText))
  for (const { code } of polygons) forestValue(code) // throws on one the build has no type for
  writeJson(
    edition.file,
    { crs: "EPSG:25832", year: edition.year, polygons },
    fetchedToday(wfsUrl(q, 0)),
  )
  console.log({ [edition.file]: polygons.length })
}
if (stage === "tipi") process.exit()

for (const layer of Object.values(NC5_LAYERS)) {
  const q = nc5Query(layer, box)
  const features = await fetchWfs(q, getText)
  writeJson(`nc5/${layer}.json.gz`, nc5File(q, box, features), fetchedToday(wfsUrl(q, 0)))
  console.log({ layer, features: features.length })
}

const crops = new Set<string>()
const region = regionOfPart(part)
for (const { i, j } of dtmTiles(part.rects, region.ownTerrain ? undefined : region.bounds)) {
  const url = dtmCropUrl(dtmCropBox(i, j))
  const { status, bytes } = await requestBytes(url)
  if (status !== 200) {
    const body = bytes.toString()
    if (beyondCoverage(status, body)) continue
    throw new Error(`${url}: HTTP ${status} ${body.slice(0, 400)}`)
  }
  if ((await geoTiffRaster(bytes, 3003)).z.every(Number.isNaN)) continue
  const name = `${i}_${j}.tif`
  writeRaw(
    join(OUT, "dtm", name),
    bytes,
    fetchedToday(url),
    (b) => b,
    (b) => b,
  )
  crops.add(name)
}
for (const name of staleCrops(
  existsSync(join(OUT, "dtm")) ? readdirSync(join(OUT, "dtm")) : [],
  crops,
))
  dropRaw(join(OUT, "dtm", name))
console.log({ dtm: crops.size })

const uq = udsQuery(box, Object.keys(UCS_CODES))
// The query asks by the third level; a fourth-level class not kept (`kindOfCode`) is left out.
const uds = udsPolygons(await fetchWfs(uq, getText), Object.keys(UCS_CODES)).filter(
  ({ code }) => kindOfCode(code) !== undefined,
)
writeJson(
  "uds.json.gz",
  { crs: "EPSG:25832", year: 2025, polygons: uds },
  fetchedToday(wfsUrl(uq, 0)),
)
console.log({ uds: uds.length })

const sq = spiaggeQuery(box)
const spiagge = spiaggePolygons(await fetchWfs(sq, getText))
// The year of the orthophoto the beaches were drawn on (AGEA 2022), as the layer's metadata gives it.
writeJson(
  "spiagge.json.gz",
  { crs: "EPSG:25832", year: 2022, polygons: spiagge },
  fetchedToday(wfsUrl(sq, 0)),
)
console.log({ spiagge: spiagge.length })

const [e0, n0, e1, n1] = box
const iq = isobathsQuery([e0 - REACH, n0 - REACH, e1 + REACH, n1 + REACH])
const isobaths = isobathLines(await fetchWfs(iq, getText))
writeJson("isobaths.json.gz", { crs: "EPSG:25832", lines: isobaths }, fetchedToday(wfsUrl(iq, 0)))
console.log({ isobaths: isobaths.length })
