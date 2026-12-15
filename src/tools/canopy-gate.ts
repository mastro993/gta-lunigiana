// The canopy gate (issue #146; docs/map.md, "The trees' canopy"): a step of the pinned canopy's
// chain (`canopy-sources.ts`) against Regione Toscana's 2021 canopy, the reference, on Tuscan LiDAR
// sheets with a valley floor. A source passes at `passes` (canopy-gate-report.ts); one that fails
// is read only by the user's choice, as every step after the 2021 surface model is (docs/map.md).
// Run: node src/tools/canopy-gate.ts [--lot <lot>] [sheet…]  (default: 23d36, 23c04 and 25b07)
// - Each sheet's frame, in EPSG:3003, comes from the cartoteca's LiDAR index (`rt_cartoteca.lidar2k`,
//   GetFeature filtered on the sheet). Its pixels are the canopy's 2 m pixels whose centres lie in
//   the frame.
// - The reference is the 2021 surface model's step over every Lunigiana manifest's `canopy`
//   elements, less the terrain of data/raw/rt/dtm; the candidate is CHMv2's step, or with --lot the
//   LiDAR step on that lot's sheet, its archives named by a GetFeatureInfo inside its footprint.
//   Each pixel is as `tileCanopy` pins it, and the woods are the land cover of the built Lunigiana
//   map (`pnpm map` first).
// Prints each sheet's precision and recall, whole and outside the woods, then the verdict; exits 0.
// A sheet the index does not list, or does not list in the lot, throws.
import { join } from "node:path"
import { parseArgs } from "node:util"

import { coverAt } from "../sim/map/cover.ts"
import { TILE, isWood } from "../sim/map/kinds.ts"
import {
  GATE,
  type GatePixel,
  SHEETS,
  type SheetTally,
  type Tally,
  passes,
  precision,
  recall,
  tallySheet,
} from "./canopy-gate-report.ts"
import { type CanopyStep, chmv2, lidarSurfaces, surface2021 } from "./canopy-sources.ts"
import { NO_CANOPY, PIXEL, SIDE } from "./canopy.ts"
import { RT_WMS, askInside, parseGml, parseLidarGfi } from "./cartoteca.ts"
import { gaussBoagaToLatLon, latLonToGaussBoaga } from "./crs.ts"
import { tileCanopy } from "./fetch-canopy.ts"
import { fromLocal, toLocal } from "./geometry.ts"
import { readManifest } from "./manifest.ts"
import { getText } from "./net.ts"
import { PARTS, type Rect, dtmDir, regionFromArgs } from "./region.ts"

const { positionals, values } = parseArgs({
  allowPositionals: true,
  strict: true,
  options: { lot: { type: "string" } },
})
const reference = surface2021(
  [...new Set(PARTS.flatMap((p) => readManifest(p.key).canopy))],
  join(import.meta.dirname, "../..", dtmDir(regionFromArgs([])), "dtm"),
)

/** `sheet`'s features in the LiDAR index, one a lot. */
const featuresOf = async (sheet: string) => {
  const filter = `<Filter><PropertyIsEqualTo><PropertyName>foglio</PropertyName><Literal>${sheet}</Literal></PropertyIsEqualTo></Filter>`
  const url = `${RT_WMS}?map=wmscartoteca&service=WFS&version=1.0.0&request=GetFeature&typeName=rt_cartoteca.lidar2k&FILTER=${encodeURIComponent(filter)}`
  return parseGml(await getText(url))
}

/** The candidate step on `sheet`: CHMv2's, or the LiDAR step on `lot`'s sheet. */
const candidateOf = async (
  sheet: string,
  features: Awaited<ReturnType<typeof featuresOf>>,
  lot: string | undefined,
): Promise<CanopyStep> => {
  if (lot === undefined) return chmv2
  const feature = features.find(
    ({ attrs }) => attrs.lotto === lot && attrs.dsmname !== "-" && attrs.dtmname !== "-",
  )
  if (feature === undefined)
    throw new Error(`${sheet}: the LiDAR index lists no lot ${lot} with both models`)
  const name = feature.attrs.dsmname!
  const info = await askInside("rt_cartoteca.lidar2k", feature.polygons, (html) =>
    parseLidarGfi(html).find((t) => t.dsm?.startsWith(`${name}_`) === true),
  )
  if (info?.dsm === undefined || info.dtm === undefined)
    throw new Error(`${name}: no DSM and DTM archives in GetFeatureInfo`)
  return lidarSurfaces([{ dsm: info.dsm, dtm: info.dtm }])
}

/** `sheet`'s pixels, as the gate counts them, and how many the candidate left unmeasured. */
const measure = async (sheet: string): Promise<SheetTally & { readonly unmeasured: number }> => {
  const features = await featuresOf(sheet)
  if (features[0] === undefined) throw new Error(`${sheet}: the LiDAR index lists no such sheet`)
  const { eg_bsw, ng_bsw, eg_bne, ng_bne } = features[0].attrs
  const [e0, n0, e1, n1] = [eg_bsw, ng_bsw, eg_bne, ng_bne].map(Number) as [
    number,
    number,
    number,
    number,
  ]
  const local = [
    [e0, n0],
    [e1, n0],
    [e0, n1],
    [e1, n1],
  ].map(([e, n]) => toLocal(...gaussBoagaToLatLon(e!, n!)))
  const snap = (v: number, round: (v: number) => number) => round(v / PIXEL) * PIXEL
  const box: Rect = [
    snap(Math.min(...local.map(([x]) => x)), Math.floor),
    snap(Math.min(...local.map(([, y]) => y)), Math.floor),
    snap(Math.max(...local.map(([x]) => x)), Math.ceil),
    snap(Math.max(...local.map(([, y]) => y)), Math.ceil),
  ]
  const candidate = await candidateOf(sheet, features, values.lot)
  const pixels: Array<GatePixel> = []
  let unmeasured = 0
  for (let j = Math.floor(box[1] / TILE); j * TILE < box[3]; j++)
    for (let i = Math.floor(box[0] / TILE); i * TILE < box[2]; i++) {
      const rect: Rect = [
        Math.max(box[0], i * TILE),
        Math.max(box[1], j * TILE),
        Math.min(box[2], (i + 1) * TILE),
        Math.min(box[3], (j + 1) * TILE),
      ]
      const pin = async (step: CanopyStep) =>
        tileCanopy(i, j, rect, undefined, (await step.read(i, j, rect)).height).cells
      const [ref, cand] = [await pin(reference), await pin(candidate)]
      for (let y = rect[1] + PIXEL / 2; y < rect[3]; y += PIXEL)
        for (let x = rect[0] + PIXEL / 2; x < rect[2]; x += PIXEL) {
          const [e, n] = latLonToGaussBoaga(...fromLocal(x, y))
          if (e < e0 || e >= e1 || n < n0 || n >= n1) continue
          const k = Math.floor((y - j * TILE) / PIXEL) * SIDE + Math.floor((x - i * TILE) / PIXEL)
          if (cand[k] === NO_CANOPY) unmeasured++
          pixels.push({ reference: ref[k]!, candidate: cand[k]!, wood: isWood(coverAt(x, y)) })
        }
    }
  return { ...tallySheet(sheet, pixels), unmeasured }
}

const name = values.lot === undefined ? "CHMv2" : `lot ${values.lot}`
const share = (part: number, whole: number) => `${((100 * part) / whole).toFixed(1)}%`
const line = (sheet: string, where: string, t: Tally) =>
  `${sheet} ${where}: ${t.cells} pixels, tree in the reference ${share(t.reference, t.cells)}, in ${name} ${share(t.candidate, t.cells)}; precision ${share(precision(t), 1)}, recall ${share(recall(t), 1)}`

const sheets: Array<SheetTally> = []
for (const sheet of positionals.length > 0 ? positionals : ["23d36", "23c04", "25b07"]) {
  const t = await measure(sheet)
  if (t.unmeasured > 0) console.log(`${sheet}: ${t.unmeasured} pixels ${name} does not measure`)
  console.log(line(sheet, "whole sheet", t.whole))
  console.log(line(sheet, "outside the woods", t.open))
  sheets.push(t)
}
console.log(
  `${name} ${passes(sheets) ? "passes" : "fails"} the gate: ${share(GATE, 1)} or more of both, on ${SHEETS} sheets or more, each whole and outside the woods`,
)
