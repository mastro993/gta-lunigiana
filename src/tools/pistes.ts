// The ski pistes: each OSM `piste:type=downhill` way becomes a `piste` area, the way widened to the
// width of the tree-free cut it runs along (`PISTE_WIDTHS`), not the whole `landuse=winter_sports`
// polygon: the woods between runs stay. Uphill, nordic, sled and skitour tracks are not downhill
// runs and are left out. A piste mapped as a closed `area=yes` way is its polygon.
import type { Area } from "../sim/map/index.ts"
import { lineVertices, ringOf } from "./features.ts"
import { clipRing, flatRing, type P, TERRAIN_BOX, type V } from "./geometry.ts"
import type { Osm, OsmWay } from "./osm.ts"
import { band } from "./platform-lines.ts"

/**
 * Each Zum Zeri downhill piste's width (m), by its OSM way id: the median width of the tree-free cut
 * across the way, measured on the Regione Toscana orthophotos of the two summer flights, 2021
 * (`rt_ofc.5k21.32bit`) and 2023 (`rt_ofc.5k23.32bit`, both 20 cm, CC BY 4.0), where the beech and
 * conifer islands between the runs are dark and the cut is bright (the leaf-off 2010 and 2024
 * flights show no such contrast). Transects every 10 m along each way, ±60 m across it, sampled
 * every 0.3 m on the photo's 1.5 m mean luminance, open where it is over the Otsu threshold of the
 * crop (94 and 99), gaps under 2 m bridged: the width is the run of open ground holding the way's
 * point (or within 4 m of it); the two flights' medians are averaged and rounded to the metre. The
 * runs lie in the cut's middle (median offset of the way 1–5 m off its centre), so the band is
 * centred on the way. The way 394 (a 46 m link at the base) and every piste not listed take
 * `PISTE_WIDTH`.
 */
export const PISTE_WIDTHS: Readonly<Record<string, number>> = {
  "49049390": 9,
  "49049391": 15,
  "49049392": 19,
  "49049661": 18,
  "49049664": 19,
  "49049667": 25,
  "49049669": 34,
  "49049670": 6,
  "49050073": 24,
  "49050074": 14,
  "283650351": 16,
  "957148713": 41,
}

/** The width (m) of a downhill piste not in `PISTE_WIDTHS`: the median of the Zum Zeri table's. */
export const PISTE_WIDTH = 18

/** Whether no two edges of the ring `ring` (each a flat xy ring), neighbours aside, cross. */
const isSimple = (ring: ReadonlyArray<number>): boolean => {
  const n = ring.length / 2,
    at = (k: number): P => [ring[2 * (k % n)]!, ring[2 * (k % n) + 1]!]
  const side = (a: P, b: P, c: P) =>
    Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const [a, b, c, d] = [at(i), at(i + 1), at(j), at(j + 1)] as const
      if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return false
    }
  return true
}

/** The twelve corners of a unit circle, every 30° from east (Math.sqrt is exact: the build uses no Math.cos or Math.sin, which round differently on arm64 and x64). */
const CORNERS: ReadonlyArray<P> = (() => {
  const s = Math.sqrt(3) / 2,
    quarter: ReadonlyArray<P> = [
      [1, 0],
      [s, 0.5],
      [0.5, s],
    ]
  return [
    ...quarter,
    ...quarter.map(([x, y]): P => [-y, x]),
    ...quarter.map(([x, y]): P => [-x, -y]),
    ...quarter.map(([x, y]): P => [y, -x]),
  ]
})()

/** A disc of radius `r` about (x, y), 12 sides a little out, as a ring: what closes the wedge a split at a bend leaves outside it. */
const disc = (x: number, y: number, r: number): Array<P> =>
  CORNERS.map(([cx, cy]): P => [x + 1.04 * r * cx, y + 1.04 * r * cy])

/**
 * The rings of the band `half` m either side of `pts`, none crossing itself (the cover fills each
 * ring even-odd, so a crossing would be a hole in the piste): a band that crosses itself is split
 * at its middle vertex into two, and a disc closes the wedge the split leaves outside the bend.
 */
const rings = (pts: ReadonlyArray<V>, half: number): Array<Array<P>> => {
  const ring = band(pts, half)
  if (ring === undefined) return []
  const flat = Array.from({ length: ring.length / 2 }, (_, k): P => [
    ring[2 * k]!,
    ring[2 * k + 1]!,
  ])
  if (pts.length <= 2 || isSimple(ring)) return [flat]
  const m = Math.floor(pts.length / 2)
  return [
    ...rings(pts.slice(0, m + 1), half),
    ...rings(pts.slice(m), half),
    disc(pts[m]!.x, pts[m]!.y, half),
  ]
}

/** `outlines` as piste areas, clipped to the built terrain's box like any area. */
const clipped = (outlines: ReadonlyArray<ReadonlyArray<P>>, name?: string): Array<Area> =>
  outlines.flatMap((outline) => {
    const ring = flatRing(clipRing(outline, TERRAIN_BOX), true)
    return ring === undefined
      ? []
      : [{ kind: "piste" as const, ...(name === undefined ? {} : { name }), rings: [ring] }]
  })

/** The piste areas of a band `width` m wide along `pts`: a piste's run, and the cut under a lift (`liftCuts`). */
export const cutAlong = (pts: ReadonlyArray<V>, width: number, name?: string): Array<Area> =>
  clipped(rings(pts, width / 2), name)

/** The piste areas of a way `w`: its band, or its polygon when it is a closed `area=yes` way. */
const pisteAreas = (osm: Osm, w: OsmWay): Array<Area> => {
  const name = w.tags["piste:name"] ?? w.tags.name,
    closed = w.nds.length > 3 && w.nds[0] === w.nds.at(-1)
  return closed && w.tags.area === "yes"
    ? clipped([ringOf(osm, w.nds)], name)
    : cutAlong(lineVertices(osm, w.nds), PISTE_WIDTHS[w.id] ?? PISTE_WIDTH, name)
}

/** Every downhill piste of `osm` as piste areas, in way order (the Map's insertion order). */
export const extractPistes = (osm: Osm): Array<Area> =>
  [...osm.ways.values()].flatMap((w) =>
    w.tags["piste:type"] === "downhill" ? pisteAreas(osm, w) : [],
  )
