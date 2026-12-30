// The NC5's line layers the build reads (issue #166): its walls (`L6883`, "Muro o divisione in
// spessore") and its dividers (`L6881`, "Elemento divisorio", every one a fence). `fetch-lig` writes
// each as data/raw/lig/<part>/nc5/<layer>.json.gz (`nc5LineFile`): the features whose bounding box
// meets the part's, sorted by `ogr_fid`, each with its reference, its type and its lines on whole
// centimetres. Their Z is left out: it stands 0.1–0.5 m off the ground at the median, no height.
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { gunzipSync } from "node:zlib"

import type { P } from "./geometry.ts"
import type { WfsFeature, WfsQuery } from "./liguria.ts"
import type { Rect } from "./region.ts"

/** The NC5's line layers `fetch-lig` pins, and the field of each that names a feature. */
export const NC5_LINES = {
  walls: { layer: "L6883", key: "classref", type: "mu_div_ty" },
  dividers: { layer: "L6881", key: "classid", type: "el_div_ty" },
} as const
type Nc5Lines = (typeof NC5_LINES)[keyof typeof NC5_LINES]

/** A line layer's file. */
interface Nc5LineFile {
  readonly layer: string
  readonly crs: "EPSG:25832"
  readonly box: Rect
  readonly numberMatched: number
  readonly features: ReadonlyArray<{
    readonly properties: Readonly<Record<string, string>>
    /** Each of its lines, flat [e0, n0, e1, …]. */
    readonly lines: ReadonlyArray<ReadonlyArray<number>>
  }>
}

/** `v` rounded to the centimetre. */
const cm = (v: number): number => Math.round(v * 100) / 100

/** The file of line layer `lines`' `features`, asked with `q` over `box`. */
export const nc5LineFile = (
  q: WfsQuery,
  { key, type }: Nc5Lines,
  box: Rect,
  features: ReadonlyArray<WfsFeature>,
): Nc5LineFile => ({
  layer: `${q.map}:${q.layer}`,
  crs: "EPSG:25832",
  box,
  numberMatched: features.length,
  features: features.flatMap(({ properties, geometry }) => {
    if (geometry === null) return []
    if (geometry.type !== "LineString" && geometry.type !== "MultiLineString")
      throw new Error(`not a line: ${geometry.type}`)
    const lines = (
      geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates
    ) as ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>
    return [
      {
        properties: { [key]: String(properties[key]), [type]: String(properties[type]) },
        lines: lines.map((line) => line.flatMap(([e, n]) => [cm(e!), cm(n!)])),
      },
    ]
  }),
})

/** The lines of layer `lines` in the parts' folders `dirs`, each feature once by its reference. */
export const readNc5Lines = (
  dirs: ReadonlyArray<string>,
  { layer, key }: Nc5Lines,
): Array<{ readonly properties: Readonly<Record<string, string>>; readonly line: Array<P> }> => {
  const seen = new Set<string>()
  return dirs.flatMap((dir) => {
    const path = join(dir, `${layer}.json.gz`)
    if (!existsSync(path)) return []
    const file = JSON.parse(gunzipSync(readFileSync(path)).toString()) as Nc5LineFile
    return file.features.flatMap(({ properties, lines }) => {
      const ref = properties[key]!
      if (seen.has(ref)) return []
      seen.add(ref)
      return lines.map((flat) => ({
        properties,
        line: Array.from({ length: flat.length / 2 }, (_, k): P => [
          flat[2 * k]!,
          flat[2 * k + 1]!,
        ]),
      }))
    })
  })
}
