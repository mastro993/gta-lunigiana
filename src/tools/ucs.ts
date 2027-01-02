// The land cover as map areas in local metres, clipped to the built terrain's box: Regione Toscana's
// 1:10 000 of 2019 ("Uso e copertura del suolo", data/raw/rt/ucs.json.gz, written by fetch-rt.ts,
// EPSG:3003) and Regione Liguria's 1:10 000, ed. 2025 ("Uso del Suolo", data/raw/lig/<part>/
// uds.json.gz, written by fetch-lig.ts, EPSG:25832), both in Corine's classes, Liguria's to the
// fourth level, read by the third (the code's first three digits: its 3111 holm oak and maquis and
// 3115 chestnut are broadleaf woods, 311) but where the fourth names another kind (`FOURTH`). Kept:
// the open covers OSM mostly lacks above the woods (in the new mountain area it tags about a fifth
// of the bare rock and half the pastures), the rivers' gravel beds, the water bodies, the woods by
// type, and the olive groves and vineyards OSM mostly lacks on the hills. The woods fill first and
// every other area over them (`FILL` in sim/map/raster.ts), so inside OSM's woods the conifer and
// mixed ones refine its forest, and elsewhere a land-cover wood holds only ground no OSM area
// claims; the olive groves and vineyards draw over OSM's woods, open covers, grassland, fields and
// residential land (the 2023 orthophoto shows them where OSM draws its woods, grassland or fields),
// and under its farmyards, parks, squares and the like. Cesena's is Regione Emilia-Romagna's 1:10 000
// of 2023 (data/raw/cesena/uso-suolo.json.gz, rer-land-use.ts), with its own classes
// (`EMILIA_ROMAGNA`): the fields and the orchards too. Liguria's beaches (Spiagge,
// data/raw/lig/<part>/spiagge.json.gz, fetch-lig.ts, in the same shape) and its forest types
// (tipi.json.gz and tipi-2010.json.gz, the same) are read here too, in local metres with their code
// (`readPolygons`), and the isobaths of its sea floor (data/raw/lig/<part>/isobaths.json.gz,
// fetch-lig.ts) with their depth (`readIsobaths`).
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"

import type { Area } from "../sim/map/index.ts"
import { type AreaKind, isWood } from "../sim/map/kinds.ts"
import { gaussBoagaToLatLon, utm32ToLatLon } from "./crs.ts"
import {
  clipRing,
  flatRing,
  pointInRing,
  ringBox,
  TERRAIN_BOX,
  toLocal,
  type P,
} from "./geometry.ts"
import type { Rect } from "./region.ts"
import type { Isobath } from "./sea-floor.ts"

/** UCS 2019 classes kept, and the area kind each becomes. */
export const UCS_CODES = {
  "131": "quarry", // aree estrattive
  "221": "vineyard", // vigneti
  "223": "olive", // oliveti
  "311": "forest", // boschi di latifoglie
  "312": "conifer", // boschi di conifere
  "313": "mixed", // boschi misti di conifere e latifoglie
  "321": "grassland", // pascoli naturali e praterie
  "322": "scrub", // brughiere e cespuglieti
  "332": "rock", // rocce nude, falesie, rupi, affioramenti
  "333": "sparse", // vegetazione rada
  "331": "pebble", // spiagge, dune e sabbie: inland, the rivers' gravel bars
  "512": "lake", // corpi d'acqua
} as const satisfies Record<string, AreaKind>

/**
 * Liguria's fourth-level codes whose kind is not their third level's: vines mixed with olives are
 * an olive grove, abandoned vines or other permanent crops no kept class. Its abandoned olive groves
 * (2231, "oliveti abbandonati") stay olive groves, as their third level says.
 */
const FOURTH = {
  "2211": "olive", // vigneti misti ad oliveti
  "2212": undefined, // vigneti e/o altri tipi di colture permanenti abbandonate
} as const satisfies Record<string, AreaKind | undefined>

/** The kind a land cover code becomes (`FOURTH`'s, else its third level's in `UCS_CODES`), or undefined for a class not kept. */
export const kindOfCode = (code: string): AreaKind | undefined =>
  Object.hasOwn(FOURTH, code)
    ? FOURTH[code as keyof typeof FOURTH]
    : UCS_CODES[code.slice(0, 3) as keyof typeof UCS_CODES]

/**
 * Emilia-Romagna's classes kept, by their third level, and the area kind each becomes: what its land
 * use of 2023 calls the ground OSM leaves bare round Cesena. An orchard is drawn as vines are, in
 * rows with the grass between them, as Romagna's fruit is grown; its bushes and young woods (3231)
 * and new plantings (3232) are scrub. Left out are what OSM maps better (the built land, the parks,
 * the quarries, the water and the coast's beaches), the nurseries (`RER_NURSERY`) and the mixed
 * plots (24x), kitchen gardens no one cover is.
 */
const RER_CODES = {
  "211": "farmland", // seminativi non irrigui
  "212": "farmland", // seminativi irrigui e colture orticole
  "221": "vineyard", // vigneti
  "222": "vineyard", // frutteti
  "223": "olive", // oliveti
  "224": "forest", // pioppeti e altre colture da legno
  "231": "grassland", // prati stabili
  "311": "forest", // boschi di latifoglie
  "312": "conifer", // boschi di conifere
  "313": "mixed", // boschi misti di conifere e latifoglie
  "321": "grassland", // praterie e brughiere di alta quota
  "322": "scrub", // cespuglieti e arbusteti
  "323": "scrub", // vegetazione arbustiva e arborea in evoluzione
  "332": "rock", // rocce nude, falesie e affioramenti
  "333": "sparse", // aree calanchive e con vegetazione rada
} as const satisfies Record<string, AreaKind>

/** Emilia-Romagna's nurseries (vivai), half of them greenhouses round Cesena: no field. */
const RER_NURSERY = "2122"

/** How a region's land cover is read: the kind each class code becomes (undefined: not kept), and which kinds are cut on the `CUT` m squares. */
interface Survey {
  readonly kindOf: (code: string) => AreaKind | undefined
  readonly cut: (kind: AreaKind) => boolean
}

/** Regione Toscana's and Regione Liguria's land cover. */
const TUSCANY_LIGURIA: Survey = { kindOf: kindOfCode, cut: isWood }

/** Regione Emilia-Romagna's: every kind is cut, as one field of the plain runs over many tiles. */
export const EMILIA_ROMAGNA: Survey = {
  kindOf: (code) =>
    code === RER_NURSERY ? undefined : RER_CODES[code.slice(0, 3) as keyof typeof RER_CODES],
  cut: () => true,
}

/** A land cover file: its CRS and its polygons, each an id, a class code and its rings (outer first, flat). */
export interface UcsFile {
  readonly crs: string
  /** The year surveyed; the build reads none. */
  readonly year?: number
  readonly polygons: ReadonlyArray<{
    readonly id: number
    readonly code: string
    readonly rings: ReadonlyArray<ReadonlyArray<number>>
  }>
}

/** Each land cover file's CRS, to lat/lon. */
const PROJECTIONS: Readonly<Record<string, (e: number, n: number) => [number, number]>> = {
  "EPSG:3003": (e, n) => gaussBoagaToLatLon(e, n),
  "EPSG:25832": utm32ToLatLon,
}

/**
 * The side of the squares the woods are cut on, m (on the local origin, so on the tiles' seams too):
 * an area lies whole in every tile its outer ring's box comes within HALO of, and one wood across
 * the valley, 10,254 vertices, lay whole in 19 tiles.
 */
const CUT = 500
/** How far a wood's piece reaches past its square, m: neighbours overlap, so the maps paint no seam between them (the minimap draws 0.9 px a metre). */
const OVERLAP = 4

/** The boxes `outer` is cut to: `box`, or where it is `cut` each `CUT` m square its box meets, grown by `OVERLAP` and cut to `box`. */
const piecesOf = (outer: ReadonlyArray<P>, cut: boolean, box: Rect): Array<Rect> => {
  if (!cut) return [box]
  const [X0, Y0, X1, Y1] = box
  const [x0, y0, x1, y1] = ringBox(outer.flat())
  const boxes: Array<Rect> = []
  for (let j = Math.floor(y0 / CUT); j * CUT < y1; j++)
    for (let i = Math.floor(x0 / CUT); i * CUT < x1; i++) {
      const piece: Rect = [
        Math.max(X0, i * CUT - OVERLAP),
        Math.max(Y0, j * CUT - OVERLAP),
        Math.min(X1, (i + 1) * CUT + OVERLAP),
        Math.min(Y1, (j + 1) * CUT + OVERLAP),
      ]
      if (piece[0] < piece[2] && piece[1] < piece[3]) boxes.push(piece)
    }
  return boxes
}

/**
 * A land-cover polygon of `kind` (its outer ring and holes in local metres) as areas, outer ring
 * first, then the holes inside it, cut to `box`; in pieces (`piecesOf`) where it is `cut`, as a wood is.
 */
export const ucsAreas = (
  kind: AreaKind,
  outer: ReadonlyArray<P>,
  holes: ReadonlyArray<ReadonlyArray<P>>,
  box: Rect = TERRAIN_BOX,
  cut = isWood(kind),
): Array<Area> => {
  // The holes inside the outer ring, tested before any cut: a cut hole may keep no vertex off the
  // box's edges (a clearing wider than a piece), where a test of its first vertex could go either way.
  const flat = outer.flat()
  const inside = holes.filter((h) => pointInRing(h[0]![0], h[0]![1], flat))
  return piecesOf(outer, cut, box).flatMap((piece) => {
    const o = flatRing(clipRing(outer, piece), true)
    if (o === undefined) return []
    const hs = inside
      .map((h) => flatRing(clipRing(h, piece), false))
      .filter((h): h is Array<number> => h !== undefined)
    return [{ kind, rings: [o, ...hs] }]
  })
}

/**
 * The kept polygons of the land cover files at `paths` as areas, clipped to `box` (`ucsAreas`). A
 * polygon in two files (two parts' files hold the polygons across their edge) is read from the
 * first that holds its id (in its CRS), so a later part's fetch, which may see it edited since,
 * never moves an earlier part's cover; within a file, a polygon twice (the same id and outer ring)
 * is read once, while the pieces of one multipolygon share its id.
 */
export const readUcs = (
  paths: ReadonlyArray<string>,
  box: Rect = TERRAIN_BOX,
  survey = TUSCANY_LIGURIA,
): Array<Area> => {
  const seen = new Set<string>()
  return paths.flatMap((path) => {
    const file = readUcsFile(path),
      ids = file.polygons.map(({ id }) => `${file.crs} ${id}`)
    const areas = readOne(path, file, seen, box, survey)
    for (const id of ids) seen.add(id)
    return areas
  })
}

/** A land cover file as `fetch-rt`, `fetch-lig` and `fetch-rer` write it. */
export const readUcsFile = (path: string): UcsFile =>
  JSON.parse(gunzipSync(readFileSync(path)).toString()) as UcsFile

const readOne = (
  path: string,
  file: UcsFile,
  seen: ReadonlySet<string>,
  box: Rect,
  { kindOf, cut }: Survey,
): Array<Area> => {
  const project = projectionOf(path, file)
  const twice = new Set<string>()
  return file.polygons.flatMap(({ id, code, rings }) => {
    const key = `${id} ${rings[0]!.join(",")}`,
      kind = kindOf(code)
    if (seen.has(`${file.crs} ${id}`) || twice.has(key) || kind === undefined) return []
    twice.add(key)
    const [outer, ...holes] = localRings(project, rings)
    return ucsAreas(kind, outer!, holes, box, cut(kind))
  })
}

/** The projection to lat/lon of a land cover or contour file's CRS; throws for a CRS it has none of. */
const projectionOf = (path: string, file: { readonly crs: string }) => {
  const project = PROJECTIONS[file.crs]
  if (project === undefined) throw new Error(`${path}: land cover in ${file.crs}`)
  return project
}

/** A polygon's rings as a file holds them (flat in its CRS, the first point repeated) in local metres, each open. */
const localRings = (
  project: (e: number, n: number) => [number, number],
  rings: ReadonlyArray<ReadonlyArray<number>>,
): Array<Array<P>> =>
  rings.map((r) => {
    const ring: Array<P> = []
    for (let i = 0; i + 1 < r.length; i += 2) ring.push(toLocal(...project(r[i]!, r[i + 1]!)))
    return ring.slice(0, -1) // gml and GeoJSON repeat the first point
  })

/** A polygon of Liguria's beaches (Spiagge) or forest types in local metres: its id, its code and its rings, outer first, each open. */
export interface LocalPolygon {
  readonly id: number
  /** A beach's `cod_caratt_fis`: 102 sand, 103 pebbles, 104 rocky shore, 106 fill, 301 and 302 a river's course; a wood's type (src/tools/forest-types.ts). */
  readonly code: string
  readonly rings: ReadonlyArray<ReadonlyArray<P>>
}

/**
 * The polygons of the files at `paths` (`fetch-lig`'s spiagge.json.gz, tipi.json.gz or
 * tipi-2010.json.gz, in the land use's shape) in local metres, unclipped, in the files' order: a
 * polygon two parts' files hold is read from the first, while the pieces of one multipolygon share
 * its id.
 */
export const readPolygons = (paths: ReadonlyArray<string>): Array<LocalPolygon> => {
  const seen = new Set<number>()
  return paths.flatMap((path) => {
    const file = readUcsFile(path),
      project = projectionOf(path, file)
    const polygons = file.polygons.flatMap(({ id, code, rings }) =>
      seen.has(id) ? [] : [{ id, code, rings: localRings(project, rings) }],
    )
    for (const { id } of file.polygons) seen.add(id)
    return polygons
  })
}

/** A contour file as `fetch-lig` writes it (isobaths.json.gz): its CRS and its lines, each an id, a depth (m) and its points flat. */
interface ContourFile {
  readonly crs: string
  readonly lines: ReadonlyArray<{
    readonly id: number
    readonly depth: number
    readonly line: ReadonlyArray<number>
  }>
}

/**
 * The isobaths of the contour files at `paths` (`fetch-lig`'s isobaths.json.gz) in local metres,
 * in the files' order: a line two parts' files hold is read from the first, while the pieces of one
 * multi-line share its id.
 */
export const readIsobaths = (paths: ReadonlyArray<string>): Array<Isobath> => {
  const seen = new Set<number>()
  return paths.flatMap((path) => {
    const file = JSON.parse(gunzipSync(readFileSync(path)).toString()) as ContourFile,
      project = projectionOf(path, file)
    const lines = file.lines.flatMap(({ id, depth, line }) => {
      if (seen.has(id)) return []
      const pts: Array<P> = []
      for (let i = 0; i + 1 < line.length; i += 2)
        pts.push(toLocal(...project(line[i]!, line[i + 1]!)))
      return [{ id, depth, pts }]
    })
    for (const { id } of file.lines) seen.add(id)
    return lines
  })
}
