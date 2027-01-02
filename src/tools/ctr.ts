// Regione Toscana's surveys of the ground, in local metres, each read into one record (`Survey`):
// buildings with their surveyed eave elevation or height, road surfaces with their street names,
// and the area the source maps. Adapter (a) reads the CTR 1:2000 of 2019 (data/raw/rt/ctr:
// `readCtr`), adapter (b) the old schema of the CTR 1:2000 of 2009 and the CTR 1:10 000 of 2010
// (rt/ctr2009, rt/ctr10k: `readOldCtr`); dbt.ts holds adapter (c), the DBT 1:2000, and surveys.ts
// merges them by priority. `fitRoads` fits the roads to the road surfaces. The rail layers are
// `ctr-rail.ts`'s; `fetch-rt.ts` writes the files.
import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { staticGrid } from "../sim/collide.ts"
import type { Area } from "../sim/map/index.ts"
import { type EnclosureKind, isBored } from "../sim/map/kinds.ts"
import { inRing } from "../sim/map/outline.ts"
import { ctrClaim, type SurveyClaim } from "./building-evidence.ts"
import { utm32ToLatLon } from "./crs.ts"
import {
  arcLengths,
  centroid,
  clipRing,
  flatRing,
  pointAt,
  pointInRing,
  ringBox,
  signedArea,
  TERRAIN_BOX,
  toLocal,
  type P,
  type V,
} from "./geometry.ts"
import { apartFrom } from "./overlap.ts"
import type { Reach } from "./reach.ts"
import type { Rect } from "./region.ts"
import { type DbfEncoding, readShp, type ShpRecord } from "./shp.ts"
import { localOf, section10k, sheet2k, type SurveySource, surveyId } from "./survey-ids.ts"

/** A surveyed building, as every survey source is read into it. */
export interface SurveyBuilding extends SurveyClaim {
  /** Negative, so it never collides with an OSM id, and unique over every source and section (survey-ids.ts). */
  readonly id: number
  /** The building record its unit belongs to, where the source names one (`Evidence.record`). */
  readonly record?: string
  /**
   * Surveyed eave elevation (highest eave), m a.s.l. Its ground elevation is not used: on units
   * standing on other units it is their base, and the LiDAR terrain decides where walls start.
   */
  readonly eave?: number
  /** Surveyed wall height, for a building with no plausible eave elevation over the terrain, m. */
  readonly height?: number
  readonly outer: ReadonlyArray<number>
  readonly holes?: ReadonlyArray<ReadonlyArray<number>>
}

/** A road surface polygon: `rings[0]` outer (counter-clockwise), then holes; `paved` = asphalt (else dirt). */
export interface RoadArea {
  readonly name?: string
  readonly paved: boolean
  /** Inside a tunnel (the 2019 CTR's `Sede` 054; the other surveys leave theirs out): no ground to pave, and only a road in a tunnel runs on it. */
  readonly tunnel?: true
  readonly rings: ReadonlyArray<ReadonlyArray<number>>
}

/** A wall, a fence or a hedge a survey draws, a flat line (x, y) in local metres on 0.1 m, cut to the play area. */
export interface SurveyEnclosure {
  readonly kind: EnclosureKind
  readonly pts: ReadonlyArray<number>
}

/** The `Sede` of a road surface in a tunnel, in both CTR schemas (`ctr-rail.ts` reads the rail's the same way). */
const IN_TUNNEL = "054"

/** The ground the survey's asphalt surfaces pave (squares, lay-bys): none in a tunnel, which has no ground over it to pave. */
export const pavedAreas = (areas: ReadonlyArray<RoadArea>): Array<Area> =>
  areas.filter((a) => a.paved && a.tunnel !== true).map((a) => ({ kind: "paved", rings: a.rings }))

/** What a survey source maps: its buildings, road surfaces and mapped area. */
export interface Survey {
  readonly buildings: ReadonlyArray<SurveyBuilding>
  readonly roadAreas: ReadonlyArray<RoadArea>
  /** Outer rings of the area each sheet, section or zone maps (counter-clockwise). */
  readonly mapped: ReadonlyArray<ReadonlyArray<number>>
  /** The walls, fences and hedges it draws in play (survey-enclosures.ts). */
  readonly enclosures?: ReadonlyArray<SurveyEnclosure>
}

/** A CTR coordinate (EPSG:6707 easting, northing) in local metres. */
export const local = ([e, n]: readonly [number, number]): P => toLocal(...utm32ToLatLon(e, n))

/** One record of a survey layer: its sheet, section or comune ("23D19"), its place in that file (from 0) and its shape. */
export interface CtrRecord {
  readonly sheet: string
  readonly index: number
  readonly rec: ShpRecord
}

/**
 * Every record of a layer over the sheets that have it (a sheet with no garages has no AGE), sheets
 * in name order, records in file order: the files `<sheet>_<layer>.shp.gz` in `dir`, none when it
 * does not exist.
 */
export const ctrRecords = (
  dir: string,
  layer: string,
  encoding: DbfEncoding = "latin1",
): Array<CtrRecord> =>
  sheetsOf(dir, layer).flatMap((sheet) =>
    readShp(join(dir, `${sheet}_${layer}`), encoding).map((rec, index) => ({ sheet, index, rec })),
  )

/** The sheets, sections or comuni with a file of `layer` in `dir`, in name order: none when it does not exist. */
export const sheetsOf = (dir: string, layer: string): Array<string> =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(`_${layer}.shp.gz`))
        .sort()
        .map((f) => f.slice(0, -`_${layer}.shp.gz`.length))
    : []

/**
 * A record's polygons, each as flat outer (counter-clockwise) plus holes (clockwise), in local metres
 * through `project` (the CTR's EPSG:6707 by default) and clipped to `box` (the built terrain's,
 * `TERRAIN_BOX`, by default). Rings are sorted by size: one inside an earlier outer ring is its hole,
 * otherwise it starts a polygon (so the file's ring order and winding do not matter).
 */
export const polygonsOf = (
  r: ShpRecord,
  project: (en: readonly [number, number]) => P = local,
  box = TERRAIN_BOX,
): Array<Array<Array<number>>> => {
  const rings = r.parts
    .map((part) => part.map(project))
    .sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)))
  const polys: Array<{ outer: Array<P>; flat: Array<number>; holes: Array<Array<P>> }> = []
  for (const ring of rings) {
    const host = polys.find((p) => pointInRing(ring[0]![0], ring[0]![1], p.flat))
    if (host === undefined) {
      polys.push({ outer: ring, flat: ring.flatMap(([x, y]) => [x, y]), holes: [] })
    } else {
      host.holes.push(ring)
    }
  }
  return polys.flatMap((p) => {
    const outer = flatRing(clipRing(p.outer, box), true)
    if (outer === undefined) return []
    return [
      [
        outer,
        ...p.holes.map((h) => flatRing(clipRing(h, box), false)).filter((h) => h !== undefined),
      ],
    ]
  })
}

/** What a survey's record gives each building its polygons make. */
type SurveyRecord = Pick<SurveyBuilding, "claim" | "sign" | "disused" | "record" | "height">

/** The buildings a record's polygons make, polygon `k` numbered `id(k)`, each with what `record` says and the eave elevation when one is surveyed (positive). */
export const buildingsOf = (
  polygons: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>,
  record: SurveyRecord,
  eave: number,
  id: (k: number) => number,
): Array<SurveyBuilding> =>
  polygons.map(([outer, ...holes], k) => ({
    id: id(k),
    ...record,
    ...(eave > 0 ? { eave } : {}),
    outer: outer!,
    ...(holes.length > 0 ? { holes } : {}),
  }))

const SMALL_WORDS: ReadonlySet<string> = new Set([
  "A",
  "AL",
  "ALLA",
  "DA",
  "DEGLI",
  "DEI",
  "DEL",
  "DELLA",
  "DELLE",
  "DELLO",
  "DI",
  "E",
  "IL",
  "LA",
  "LE",
])
/** Articles and prepositions that elide before a vowel: "dell'Aquila", "d'Italia". */
const ELIDED: ReadonlySet<string> = new Set(["ALL", "D", "DALL", "DELL", "L", "NELL", "SULL"])
/** The accented vowel a final vowel and apostrophe stand for in the CTR's and the DBT's ASCII: "UNITA'" is "Unità". */
const GRAVE: Readonly<Record<string, string>> = { A: "À", E: "È", I: "Ì", O: "Ò", U: "Ù" }
const title = (w: string) => w[0] + w.slice(1).toLowerCase()
/** One word of a street name: a final apostrophe the accent, articles lower-case (elided ones too), Roman numerals and initials ("G.B.") upper-case, the rest title-cased, both sides of an elision ("Sant'Antonio"). */
const streetWord = (raw: string, i: number): string => {
  const w = raw.replace(/([AEIOU])'$/, (_, v: string) => GRAVE[v]!)
  if (i > 0 && SMALL_WORDS.has(w)) return w.toLowerCase()
  if (i > 0 && /^[IVXLC]+$/.test(w)) return w
  if (/^([A-Z]\.)+$/.test(w)) return w
  const elided = /^([A-Z]+)'(.+)$/.exec(w)
  if (elided === null) return title(w)
  const head = elided[1]!
  return `${ELIDED.has(head) ? head.toLowerCase() : title(head)}'${title(elided[2]!)}`
}
/** "VIA CASTEL DELL'AQUILA" -> "Via Castel dell'Aquila", "PIAZZA UNITA' D'ITALIA" -> "Piazza Unità d'Italia". Abbreviated road kinds (S.P., S.C., S.V.) and localities are not street names. */
export const streetName = (toponym: string): string | undefined => {
  if (!/^(VIA|VIALE|PIAZZA|PIAZZALE|PIAZZETTA|VICOLO|LARGO|SALITA) /.test(toponym)) return undefined
  return toponym.split(/\s+/).map(streetWord).join(" ")
}

/** A 1:2000 sheet's records are numbered under this in each layer: AED's and AE_a's from 0, AGE's and ML_l's from it. */
const LAYER = 5e4

/** The local number of record `index` of sheet `sheet`'s layer from `base` (as the 2019 ids always were). */
const sheetUnit = (sheet: number, base: number, index: number): number => {
  if (index >= LAYER) throw new Error(`sheet ${sheet}: record ${index} past ${LAYER} in a layer`)
  return sheet * 1e5 + base + index
}

/**
 * Adapter (a), the CTR 1:2000 of 2019 in `dir`: buildings (`AED` volumetric units, `AGE` garages
 * and ruins; `Cod_CTR` and `Dest_uso`, the use, through `ctrClaim`, `Qt_grmax` the eave), road surfaces (`AVI`,
 * 0101 asphalt, 0102 dirt, `Toponimo`) and the mapped area (`AZR`), clipped to `box`.
 */
export const readCtr = (dir: string, box = TERRAIN_BOX): Survey => {
  const buildings: Array<SurveyBuilding> = []
  for (const [layer, base] of [
    ["AED", 0],
    ["AGE", LAYER],
  ] as const)
    for (const { sheet, index, rec } of ctrRecords(dir, layer)) {
      const claim = ctrClaim(rec.attrs.Cod_CTR!, rec.attrs.Dest_uso)
      if (claim === undefined) continue
      const { section, sheet: n } = sheet2k(sheet),
        unit = sheetUnit(n, base, index)
      buildings.push(
        ...buildingsOf(polygonsOf(rec, local, box), claim, Number(rec.attrs.Qt_grmax), (k) =>
          surveyId("ctr2019", section, localOf(unit, k)),
        ),
      )
    }
  const roadAreas = ctrRecords(dir, "AVI").flatMap(({ rec }) => {
    const name = streetName(rec.attrs.Toponimo ?? "")
    return polygonsOf(rec, local, box).map((rings) => ({
      ...(name === undefined ? {} : { name }),
      paved: rec.attrs.Cod_CTR === "0101",
      ...(rec.attrs.Sede === IN_TUNNEL ? { tunnel: true as const } : {}),
      rings,
    }))
  })
  const mapped = ctrRecords(dir, "AZR").flatMap(({ rec }) =>
    polygonsOf(rec, local, box).map((rings) => rings[0]!),
  )
  return { buildings, roadAreas, mapped }
}

/** The old schema's road surfaces: 0101 asphalt, 0102 dirt (not 0114, track in a tunnel, nor 0140, the rail bed). */
const OLD_ROAD_CODES: ReadonlySet<string> = new Set(["0101", "0102"])
/** The old schema's code of a ruin, a line in `ML_l`: a closed one outlines its walls. */
const RUIN = "0205"
/** A 1:10 000 section's records are numbered under this in each layer: AE_a's from 0, ML_l's from it. */
const SECTION_LAYER = 5e6

/** Whether a line closes on itself: its first vertex is its last. */
const closed = (line: ReadonlyArray<readonly [number, number]>): boolean =>
  line[0]![0] === line.at(-1)![0] && line[0]![1] === line.at(-1)![1]

/**
 * The polygons of `rec` clipped to `box` and, with a `reach`, to the rectangles it holds for `key` (a
 * 1:10 000 section or a DBT comune: a key it lacks applies nowhere).
 */
export const clippedTo = (
  reach: Reach | undefined,
  key: string,
  rec: ShpRecord,
  project: (en: readonly [number, number]) => P,
  box: Rect,
): Array<Array<Array<number>>> =>
  reach === undefined
    ? polygonsOf(rec, project, box)
    : (reach.get(key) ?? []).flatMap((r) =>
        polygonsOf(rec, project, [
          Math.max(box[0], r[0]),
          Math.max(box[1], r[1]),
          Math.min(box[2], r[2]),
          Math.min(box[3], r[3]),
        ]),
      )

/** Whether a building stands in the reach of `key`: its outline's centroid lies in a rectangle (always, with no reach). */
export const inReachOf = (reach: Reach | undefined, key: string, b: SurveyBuilding): boolean => {
  if (reach === undefined) return true
  const [x, y] = centroid(b.outer)
  return (reach.get(key) ?? []).some((r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3])
}

/**
 * Adapter (b), the CTR's old schema in `dir`, as the CTR 1:2000 of 2009 (`ctr2009`, files by sheet,
 * `22D04_AE_a`) and the CTR 1:10 000 of 2010 (`ctr10k`, files by section, `249020_AE_a`) share it:
 * buildings (`AE_a`, `Codice` and `Dest_uso` through `ctrClaim`, `Quota_gr` the eave), ruins (the
 * closed `ML_l` lines of code 0205, with no eave: an open wall stub makes no
 * footprint; but a ring sharing half the smaller one's area with a unit of its sheet, which then
 * draws one building twice: `apartFrom`), road surfaces (`AV_a`, 0101 asphalt and 0102 dirt,
 * `Toponimo`, none in a tunnel) and the mapped area (`AC_a`), clipped to `box`. The schema has no
 * garage code (0244). With a `reach`, a section (the file's name) applies only inside its
 * rectangles: a building is kept whole where its outline's centroid lies in one, a road surface
 * and the mapped area are clipped to them, and a section the reach lacks applies nowhere.
 */
export const readOldCtr = (
  dir: string,
  source: Extract<SurveySource, "ctr2009" | "ctr10k">,
  box = TERRAIN_BOX,
  reach?: Reach,
): Survey => {
  const clipped = (section: string, rec: ShpRecord) => clippedTo(reach, section, rec, local, box)
  const inReach = (section: string, b: SurveyBuilding) => inReachOf(reach, section, b)
  /** Record `index` of layer `layer` (AE_a 0, ML_l 1) of `key`: its section and local number. */
  const unitOf = (key: string, layer: 0 | 1, index: number) => {
    if (source === "ctr10k") {
      if (index >= SECTION_LAYER)
        throw new Error(`section ${key}: record ${index} past ${SECTION_LAYER} in a layer`)
      return { section: section10k(key), unit: layer * SECTION_LAYER + index }
    }
    const { section, sheet } = sheet2k(key)
    return { section, unit: sheetUnit(sheet, layer * LAYER, index) }
  }
  /** The buildings `make` reads from layer `layer`'s records (AE_a 0, ML_l 1), by sheet or section, in file order. */
  const bySheet = (
    layer: 0 | 1,
    make: (rec: ShpRecord, id: (k: number) => number) => Array<SurveyBuilding>,
  ) => {
    const of = new Map<string, Array<SurveyBuilding>>()
    for (const { sheet, index, rec } of ctrRecords(dir, layer === 0 ? "AE_a" : "ML_l")) {
      const made = make(rec, (k) => {
        const { section, unit } = unitOf(sheet, layer, index)
        return surveyId(source, section, localOf(unit, k))
      })
      if (made.length === 0) continue
      const kept = of.get(sheet)
      if (kept === undefined) of.set(sheet, made)
      else kept.push(...made)
    }
    return of
  }
  const units = bySheet(0, (rec, id) => {
    const claim = ctrClaim(rec.attrs.Codice!, rec.attrs.Dest_uso)
    return claim === undefined
      ? []
      : buildingsOf(polygonsOf(rec, local, box), claim, Number(rec.attrs.Quota_gr), id)
  })
  const ruins = bySheet(1, (rec, id) =>
    rec.attrs.Codice === RUIN
      ? buildingsOf(
          polygonsOf({ ...rec, parts: rec.parts.filter(closed) }, local, box),
          ctrClaim(RUIN)!,
          0,
          id,
        )
      : [],
  )
  const buildings = [
    ...[...units].flatMap(([sheet, list]) => list.filter((b) => inReach(sheet, b))),
    ...[...ruins].flatMap(([sheet, rings]) =>
      apartFrom(units.get(sheet) ?? [], rings).filter((b) => inReach(sheet, b)),
    ),
  ]
  const roadAreas = ctrRecords(dir, "AV_a").flatMap(({ sheet, rec }) => {
    if (!OLD_ROAD_CODES.has(rec.attrs.Codice!) || rec.attrs.Sede === IN_TUNNEL) return []
    const name = streetName(rec.attrs.Toponimo ?? "")
    return clipped(sheet, rec).map((rings) => ({
      ...(name === undefined ? {} : { name }),
      paved: rec.attrs.Codice === "0101",
      rings,
    }))
  })
  const mapped = ctrRecords(dir, "AC_a").flatMap(({ sheet, rec }) =>
    clipped(sheet, rec).map((rings) => rings[0]!),
  )
  return { buildings, roadAreas, mapped }
}

/** Road classes whose width and name come from the road surfaces they run over. */
const SURFACED: ReadonlySet<string> = new Set([
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
  "service",
  "track",
])
const STATION = 4 // m between width stations along a road
const END = 6 // m at each end without stations: junctions widen the surface there
const MARCH = 0.2 // m per step when walking out to the surface edge
const REACH = 10 // m: wider than this on either side is a square or a car park, not the road
const WIDTH = { min: 3, max: 12 } // m, for the clamp (the marble truck is 2.45 m wide)

/** OSM surfaces the CTR may correct: the class defaults (an untagged road gets one of them). */
const GENERIC_SURFACES: ReadonlySet<string> = new Set(["asphalt", "unpaved"])

/**
 * Width, surface and name of each road from the CTR road surfaces under it: the median width
 * across the surface (perpendicular to the centreline) at stations every STATION m that lie on a
 * surface, asphalt or dirt by most stations, and the street name most of them share. A road takes
 * the width and surface when at least half its stations, and three or more, are on a surface. It
 * takes the name when that holds for its stations inside the area the sheets map (`mapped`): a
 * road that runs on into the unmapped mountains keeps the name its village stretch shows. OSM
 * names and specific OSM surfaces (cobblestone, gravel...) stay. A surface in a tunnel is measured
 * only by a road in a tunnel (not a building passage), at the stations where it lies under the
 * road's line; such a road's other stations measure the surfaces at grade, as the surveys map an
 * underpass under its bridge. So a road over a tunnel never takes the tunnel's surface.
 */
export const fitRoads = (
  roads: ReadonlyArray<{
    readonly cls: string
    name?: string
    w: number
    surface: string
    readonly tunnel?: true
    readonly passage?: true
    readonly pts: ReadonlyArray<V>
  }>,
  areas: ReadonlyArray<RoadArea>,
  mapped: ReadonlyArray<ReadonlyArray<number>>,
): void => {
  const box = areas.map((a) => ringBox(a.rings[0]!))
  const grid = staticGrid(areas.length, (k) => box[k]!, 32)
  const mappedIn = staticGrid(mapped.length, (k) => ringBox(mapped[k]!), 64)
  const inMapped = (x: number, y: number): boolean => {
    let hit = false
    mappedIn(x, y, x, y, (k) => (hit ||= pointInRing(x, y, mapped[k]!)))
    return hit
  }
  /** The surface under (x, y) in a tunnel (`tunnel`) or not, the first by index on an overlap, or -1. */
  const under = (x: number, y: number, tunnel: boolean): number => {
    let hit = -1
    grid(x, y, x, y, (k) => {
      const [x0, y0, x1, y1] = box[k]!,
        [outer, ...holes] = areas[k]!.rings
      if (
        hit < 0 &&
        (areas[k]!.tunnel === true) === tunnel &&
        x >= x0 &&
        x <= x1 &&
        y >= y0 &&
        y <= y1 &&
        inRing(x, y, outer!) &&
        !holes.some((h) => inRing(x, y, h))
      )
        hit = k
    })
    return hit
  }
  const edge = (x: number, y: number, dx: number, dy: number, tunnel: boolean) => {
    let d = 0
    while (d < REACH && under(x + dx * (d + MARCH), y + dy * (d + MARCH), tunnel) >= 0) d += MARCH
    return d
  }
  for (const road of roads) {
    if (!SURFACED.has(road.cls)) continue
    const bored = isBored(road),
      arc = arcLengths(road.pts),
      length = arc.at(-1)!
    const widths: Array<number> = [],
      names = new Map<string, number>()
    let stations = 0,
      surveyed = 0,
      paved = 0
    for (let at = END; at <= length - END; at += STATION, stations++) {
      const { x, y, tx, ty } = pointAt(road.pts, arc, at),
        inTunnel = bored ? under(x, y, true) : -1,
        tunnel = inTunnel >= 0,
        k = tunnel ? inTunnel : under(x, y, false)
      if (k >= 0 || inMapped(x, y)) surveyed++
      if (k < 0) continue
      const left = edge(x, y, -ty, tx, tunnel),
        right = edge(x, y, ty, -tx, tunnel)
      if (left >= REACH || right >= REACH) continue
      widths.push(left + right + MARCH)
      if (areas[k]!.paved) paved++
      const name = areas[k]!.name
      if (name !== undefined) names.set(name, (names.get(name) ?? 0) + 1)
    }
    if (widths.length < 3) continue
    const [best] = [...names].sort((p, q) => q[1] - p[1] || (p[0] < q[0] ? -1 : 1))
    if (
      road.name === undefined &&
      widths.length * 2 >= surveyed &&
      best !== undefined &&
      best[1] * 2 >= widths.length
    )
      road.name = best[0]
    if (widths.length * 2 < stations) continue
    widths.sort((p, q) => p - q)
    road.w =
      Math.round(
        Math.min(WIDTH.max, Math.max(WIDTH.min, widths[Math.floor(widths.length / 2)]!)) * 10,
      ) / 10
    if (GENERIC_SURFACES.has(road.surface))
      road.surface = paved * 2 >= widths.length ? "asphalt" : "unpaved"
  }
}
