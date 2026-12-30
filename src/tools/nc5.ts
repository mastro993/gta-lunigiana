// Adapter (c) on Regione Liguria's NC5 (DB Geotopografico National Core 1:5000, La Spezia's lot,
// CC BY 4.0; `liguria.ts`): the national schema of DM 10/11/2011, as the DBT 1:2000 (dbt.ts), in
// EPSG:25832, 3D, read into the survey record of ctr.ts from the files `fetch-lig` writes
// (data/raw/lig/<part>/nc5/<layer>.json.gz). A building or a carriageway on two parts' boxes is in
// both their files and read once, by its source reference (`classref`, `subregid`); the mapped area,
// which fetch-lig clips to each part's box, is read from every part's file.
// - Buildings: the footprints of L6871 ("Edificio", ingombro al suolo) and L6870 (minor buildings),
//   what they are from `edifc_*` or `edi_min_*` through the DBT's `dbtClaim`, each feature the record
//   its polygons share. A footprint's Z is its eave
//   (the restitution draws it at the eave): flat on 2,092 of the town's 2,098 L6871 footprints, each
//   part of a multipolygon at its own (five, stepped eaves), so each polygon is a building with the
//   highest Z of its rings as the eave; a minor building's Z is its eave too (on the sheds with a
//   spot height at their foot, 0.63–5.42 m over it). NC5 has no height field, no names and no
//   monument flag set.
// - Structures: the greenhouses, silos and transformer cabins of L6872 (the national schema's
//   `mn_ind`, by the DBT's ARTEFACTS) that stand above ground (`mn_ind_so` 01). Their Z is the
//   ground's, not a top, and the layer has no `mn_ind_qe`, so they have no eave and take their
//   type's typical height.
// - Road surfaces: the carriageways of L6858 ("Area di circolazione veicolare"), but those in a
//   tunnel (`ac_vei_sed` 03), all paved (no field gives the surface) and unnamed. They leave out the
//   sidewalks (L6859), as the CTR's road surfaces do; the road areas (L6861) are not read, so a road
//   with no carriageway has no surface here, where the DBT falls back on its road areas.
// - The mapped area: L6945, the lot's restitution ("Porzione di territorio restituito").
// Ids (survey-ids.ts): the source `nc5`, the section its 1:5000 element (`classref`'s prefix,
// `element5k`) and the local number its serial and the polygon's place in the feature.
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { gunzipSync } from "node:zlib"

import { ARTEFACTS, type DbtAttrs, dbtClaim } from "./building-evidence.ts"
import { buildingsOf, local, type Survey } from "./ctr.ts"
import { clipRing, flatRing, type P, TERRAIN_BOX } from "./geometry.ts"
import { NC5_LAYERS, type Nc5LayerFile } from "./liguria.ts"
import type { Rect } from "./region.ts"
import { element5k, localOf, surveyId } from "./survey-ids.ts"

/** A source reference ("248082_1707522"): its 1:5000 element's code and its serial. */
export const referenceOf = (ref: string): { readonly section: number; readonly serial: number } => {
  const m = /^(\d{6})_(\d{7})$/.exec(ref)
  if (m === null) throw new Error(`not an NC5 reference: ${ref}`)
  return { section: element5k(m[1]!), serial: Number(m[2]) }
}

/** The minor buildings' local ids start here, after the buildings'. */
const MINOR_FROM = 1e9
/** The structures' local ids start here, after the minor buildings'. */
const STRUCTURES_FROM = 2e9

/**
 * One polygon of a feature in local metres, clipped to `box`: its first ring the outline and the
 * rest its holes, as GeoJSON orders them; none when the outline lies beyond the box. A hole may
 * touch the outline at a vertex, which a test of its first vertex against the outline (the
 * shapefiles' `polygonsOf`, whose rings come in no order) takes for a second outline: the ruined
 * castle of Trebiano (248083_1704235), whose courtyard's ring starts on the outline's corner.
 */
const polygonOf = (
  rings: ReadonlyArray<ReadonlyArray<number>>,
  box: Rect,
): Array<Array<number>> => {
  const [outline, ...holes] = rings.map((ring) => {
    const points: Array<P> = []
    for (let i = 0; i + 2 < ring.length; i += 3) points.push(local([ring[i]!, ring[i + 1]!]))
    return clipRing(points, box)
  })
  const outer = outline === undefined ? undefined : flatRing(outline, true)
  if (outer === undefined) return []
  return [outer, ...holes.map((hole) => flatRing(hole, false)).filter((h) => h !== undefined)]
}

/** The highest Z of a polygon's rings, m. */
const topOf = (rings: ReadonlyArray<ReadonlyArray<number>>): number =>
  Math.max(...rings.flatMap((ring) => ring.filter((_, k) => k % 3 === 2)))

/** The NC5 in the parts' folders `dirs` (data/raw/lig/<part>/nc5), clipped to `box`: see the module header. */
export const readNc5 = (dirs: ReadonlyArray<string>, box: Rect = TERRAIN_BOX): Survey => {
  /**
   * Every feature of `layer` over the folders, attributes as strings: each once by its reference
   * `key`, or every folder's own when `key` is undefined.
   */
  const layer = (name: string, key?: string) => {
    const seen = new Set<string>()
    return dirs.flatMap((dir) => {
      const path = join(dir, `${name}.json.gz`)
      if (!existsSync(path)) return []
      const file = JSON.parse(gunzipSync(readFileSync(path)).toString()) as Nc5LayerFile
      return file.features.flatMap(({ properties, polygons }) => {
        const attrs: DbtAttrs = Object.fromEntries(
          Object.entries(properties).map(([k, v]) => [k, v === null ? "" : String(v)]),
        )
        if (key === undefined) return [{ ref: "", attrs, polygons }]
        const ref = attrs[key] ?? ""
        if (ref === "") throw new Error(`${name}: a feature without its ${key}`)
        if (seen.has(ref)) return []
        seen.add(ref)
        return [{ ref, attrs, polygons }]
      })
    })
  }
  /**
   * The buildings of a footprint layer, their local ids from `base`: what `claimOf` makes of a
   * feature, none where undefined, and each polygon at the eave `eaveOf` reads, 0 for none.
   */
  const footprints = (
    name: string,
    base: number,
    claimOf: (a: DbtAttrs) => ReturnType<typeof dbtClaim>,
    eaveOf: (rings: ReadonlyArray<ReadonlyArray<number>>) => number,
  ) =>
    layer(name, "classref").flatMap(({ ref, attrs, polygons }) => {
      const claim = claimOf(attrs)
      if (claim === undefined) return []
      const { section, serial } = referenceOf(ref)
      return polygons.flatMap((rings, k) => {
        const polygon = polygonOf(rings, box)
        return buildingsOf(
          polygon.length === 0 ? [] : [polygon],
          { ...claim, record: ref },
          eaveOf(rings),
          () => surveyId("nc5", section, base + localOf(serial, k)),
        )
      })
    })
  const buildings = [
    ...footprints(NC5_LAYERS.buildings, 0, dbtClaim, topOf),
    // A minor building's type and state, in the codes of the DBT's.
    ...footprints(
      NC5_LAYERS.minor,
      MINOR_FROM,
      (a) => dbtClaim({ edi_min_ty: a.edi_min_ty ?? "", edifc_stat: a.edi_min_st ?? "" }),
      topOf,
    ),
    ...footprints(
      NC5_LAYERS.structures,
      STRUCTURES_FROM,
      (a) => {
        const claim = a.mn_ind_so === "01" ? ARTEFACTS[a.mn_ind_ty ?? ""] : undefined
        return claim === undefined ? undefined : { claim }
      },
      () => 0,
    ),
  ]
  const roadAreas = layer(NC5_LAYERS.carriageways, "subregid").flatMap(({ attrs, polygons }) =>
    attrs.ac_vei_sed === "03"
      ? []
      : polygons.flatMap((rings) => {
          const polygon = polygonOf(rings, box)
          return polygon.length === 0 ? [] : [{ paved: true, rings: polygon }]
        }),
  )
  // Each part's own piece of the lot: one feature, clipped to that part's box.
  const mapped = layer(NC5_LAYERS.mapped).flatMap(({ polygons }) =>
    polygons.flatMap((rings) => polygonOf(rings, box).slice(0, 1)),
  )
  return { buildings, roadAreas, mapped }
}
