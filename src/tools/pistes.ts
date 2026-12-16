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
 * `PISTE_WIDTH`. A way whose cut changes along it has `PISTE_LEGS` besides: 49049390's 8 m is
 * its forest track's, the median of its 1,152 m between the legs.
 */
export const PISTE_WIDTHS: Readonly<Record<string, number>> = {
  "49049390": 8,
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

/**
 * The stretches of a way that have a width of their own, by OSM way id: from one of its nodes to a
 * later one (their ids), the width (m) of the tree-free cut there, measured as `PISTE_WIDTHS` is
 * (the same transects, the median of the stations in the stretch of each flight, the two
 * averaged); the rest of the way takes its `PISTE_WIDTHS` entry. 49049390 (1,302 m) starts in the
 * ski area, 69 m of a cut 20 m wide (19.1 m in 2021, 20.3 m in 2023, 8 stations each, down to the
 * chair lift's second pylon), runs 1,152 m on a forest track 6 to 10 m wide south of it (8.0 and
 * 8.7 m, 118 and 122 stations) and ends in the meadow of the Passo dei Due Santi, 80 m of open
 * ground 70 m wide (63.9 and 76.5 m, 9 stations each: a floor, the transect reaches ±60 m). One
 * width a way, the 8 m of its track, would clear a third of the ski area's leg.
 */
export const PISTE_LEGS: Readonly<
  Record<string, ReadonlyArray<readonly [from: string, to: string, width: number]>>
> = {
  "49049390": [
    ["622380868", "622380870", 20],
    ["622380888", "622380890", 70],
  ],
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

/** `pts` cut into the stretches of `legs` (`[from, to, width]`, in the way's order, node ids), each with its width, the rest with `base`; a closing disc where two widths meet. */
const stretches = (
  way: string,
  pts: ReadonlyArray<V>,
  legs: ReadonlyArray<readonly [string, string, number]>,
  base: number,
): Array<{ pts: ReadonlyArray<V>; width: number }> => {
  const indexOf = (id: string) => {
    const k = pts.findIndex((v) => v.id === id)
    if (k < 0) throw new Error(`piste way ${way} has no node ${id}, which its width table names`)
    return k
  }
  const out: Array<{ pts: ReadonlyArray<V>; width: number }> = []
  let at = 0
  for (const [from, to, width] of legs) {
    const i = indexOf(from),
      j = indexOf(to)
    if (i > at) out.push({ pts: pts.slice(at, i + 1), width: base })
    out.push({ pts: pts.slice(i, j + 1), width })
    at = j
  }
  if (at < pts.length - 1) out.push({ pts: pts.slice(at), width: base })
  return out
}

/** The piste areas of a way `w`: its band (a band for each stretch of `legs` with a width of its own, a disc at the node where two meet, so the bend between has no gap), or its polygon when it is a closed `area=yes` way. */
const pisteAreas = (osm: Osm, w: OsmWay, legs: typeof PISTE_LEGS): Array<Area> => {
  const name = w.tags["piste:name"] ?? w.tags.name,
    closed = w.nds.length > 3 && w.nds[0] === w.nds.at(-1)
  if (closed && w.tags.area === "yes") return clipped([ringOf(osm, w.nds)], name)
  const base = PISTE_WIDTHS[w.id] ?? PISTE_WIDTH,
    parts = stretches(w.id, lineVertices(osm, w.nds), legs[w.id] ?? [], base)
  return parts.flatMap(({ pts, width }, k) => {
    const joint = k > 0 ? parts[k - 1]!.width : undefined
    return [
      ...cutAlong(pts, width, name),
      ...(joint === undefined
        ? []
        : clipped([disc(pts[0]!.x, pts[0]!.y, Math.min(width, joint) / 2)], name)),
    ]
  })
}

/** Every downhill piste of `osm` as piste areas, in way order (the Map's insertion order); `legs` are the stretches with a width of their own (`PISTE_LEGS`). */
export const extractPistes = (osm: Osm, legs: typeof PISTE_LEGS = PISTE_LEGS): Array<Area> =>
  [...osm.ways.values()].flatMap((w) =>
    w.tags["piste:type"] === "downhill" ? pisteAreas(osm, w, legs) : [],
  )
