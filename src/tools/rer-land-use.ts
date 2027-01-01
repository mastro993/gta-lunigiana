// Regione Emilia-Romagna's land use of 2023 (Uso del suolo di dettaglio, ed. 2025, 1:10 000, CC BY
// 4.0), from its WFS, as `fetch-rer` pins it for Cesena: the polygons of the classes the build reads
// (`EMILIA_ROMAGNA` in ucs.ts), their id, code and rings alone, in the shape and the projection of
// Liguria's (EPSG:25832, on decimetres). The service gives GeoJSON in lon/lat whatever CRS is asked,
// but takes the box's CRS from `srsName`; its count (`resultType=hits`) reads "unknown" on some
// answers and it sorts by no field, so the pages are read until one comes back empty, and their ids
// must rise all the way.
import { latLonToUtm32 } from "./crs.ts"
import { polygonsAsServed, type WfsFeature } from "./liguria.ts"
import type { Rect } from "./region.ts"
import { EMILIA_ROMAGNA, type UcsFile } from "./ucs.ts"

const WFS = "https://servizigis.regione.emilia-romagna.it/wfs/uso_del_suolo"
const LAYER = "portale_uso_del_suolo:_023_uso_suolo_ed2025"
/** Features asked a page. */
const PAGE = 5000

/** The URL of the page of the land use over the EPSG:25832 `box` that starts at feature `start`. */
export const pageUrl = (box: Rect, start: number): string =>
  `${WFS}?${new URLSearchParams({
    service: "WFS",
    version: "2.0.0",
    request: "GetFeature",
    typeNames: LAYER,
    srsName: "EPSG:25832",
    outputFormat: "GEOJSON",
    bbox: `${box.join(",")},urn:ogc:def:crs:EPSG::25832`,
    count: String(PAGE),
    startIndex: String(start),
  }).toString()}`

/** A ring's points, lon/lat, flat [e, n, …] in EPSG:25832 on decimetres. */
const utm32Ring = (ring: ReadonlyArray<ReadonlyArray<number>>): Array<number> =>
  ring.flatMap(([lon, lat]) => latLonToUtm32(lat!, lon!).map((v) => Math.round(v * 10) / 10))

/**
 * The land use file over the EPSG:25832 `box`: every kept polygon whose bounding box meets it, by
 * its `OBJECTID`, the rings flat (`utm32Ring`). `get` is the text of a 2xx answer (`getText`).
 * Throws on a page whose ids do not rise past the one before, which a shifted or repeated page gives.
 */
export const rerLandUse = async (
  box: Rect,
  get: (url: string) => Promise<string>,
): Promise<UcsFile> => {
  const polygons: Array<UcsFile["polygons"][number]> = []
  let last = -Infinity
  for (let start = 0; ;) {
    const { features } = JSON.parse(await get(pageUrl(box, start))) as {
      readonly features: ReadonlyArray<WfsFeature>
    }
    if (features.length === 0) return { crs: "EPSG:25832", year: 2023, polygons }
    for (const f of features) {
      const id = Number(f.properties.OBJECTID),
        code = String(f.properties.COD_TOT)
      if (!(id > last)) throw new Error(`land use: id ${id} after ${last}, its pages moved`)
      last = id
      if (EMILIA_ROMAGNA.kindOf(code) === undefined) continue
      for (const rings of polygonsAsServed(f))
        polygons.push({ id, code, rings: rings.map(utm32Ring) })
    }
    start += features.length
  }
}
