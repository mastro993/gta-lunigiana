import assert from "node:assert/strict"
import { test } from "node:test"

import { utm32ToLatLon } from "../crs.ts"
import { rerLandUse } from "../rer-land-use.ts"

const BOX = [749000, 4868058, 779432, 4903213] as const
/** A land use feature as the WFS gives it: a multipolygon of a triangle a code. */
const feature = (id: number, code: number) => ({
  type: "Feature",
  geometry: {
    type: "MultiPolygon",
    coordinates: [
      [
        [
          [12.25008456, 44.12089119],
          [12.25020248, 44.1209149],
          [12.2503, 44.122],
          [12.25008456, 44.12089119],
        ],
      ],
    ],
  },
  properties: { OBJECTID: id, SIGLA: "Se", COD_TOT: code, DESCR: "…", HECTARES: 0.57 },
})
/** A server of `pages`, each from its startIndex, then an empty one. */
const serve = (pages: ReadonlyArray<ReadonlyArray<ReturnType<typeof feature>>>) => {
  const starts: Array<number> = []
  return {
    starts,
    get: (url: string): Promise<string> => {
      const start = Number(new URL(url).searchParams.get("startIndex"))
      starts.push(start)
      let at = 0
      const page = pages.find((p) => {
        const here = at === start
        at += p.length
        return here
      })
      return Promise.resolve(JSON.stringify({ type: "FeatureCollection", features: page ?? [] }))
    },
  }
}

test("rerLandUse reads page after page until an empty one, and keeps the classes the build reads with their id, code and rings alone", async () => {
  const { get, starts } = serve([
    [feature(3, 2121), feature(5, 1112)],
    [feature(8, 2122), feature(9, 2220), feature(12, 3231)],
  ])
  const file = await rerLandUse(BOX, get)
  assert.deepEqual(starts, [0, 2, 5])
  assert.deepEqual(
    file.polygons.map(({ id, code }) => [id, code]),
    [
      [3, "2121"],
      [9, "2220"],
      [12, "3231"],
    ],
  )
  // In UTM 32N on decimetres: back in lon/lat, the first point served.
  assert.equal(file.crs, "EPSG:25832")
  const ring = file.polygons[0]!.rings[0]!,
    [lat, lon] = utm32ToLatLon(ring[0]!, ring[1]!)
  assert.equal(ring.length, 8)
  assert.ok(ring.every((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-6))
  assert.ok(Math.abs(lon - 12.25008456) < 1e-6 && Math.abs(lat - 44.12089119) < 1e-6)
})

test("rerLandUse refuses pages that repeat or reorder features, and an answer that is no GeoJSON", async () => {
  await assert.rejects(
    rerLandUse(BOX, serve([[feature(3, 2121), feature(5, 2110)], [feature(5, 2110)]]).get),
    /id 5 after 5/,
  )
  await assert.rejects(rerLandUse(BOX, () => Promise.resolve("<ExceptionReport/>")))
})
