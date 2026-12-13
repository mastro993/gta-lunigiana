// The canopy gate (issue #146; docs/map.md, "The trees' canopy"): Meta and WRI's CHMv2, the only
// candidate for Liguria's canopy, against Regione Toscana's 2021 canopy, the reference, on Tuscan
// LiDAR sheets with a valley floor. A candidate fills a region's canopy only once it passes
// (`passes` in canopy-gate-report.ts); until then the region keeps the flat canopy.
// Run: node src/tools/canopy-gate.ts [sheet…]  (default: 23d36, 23c04 and 25b07)
// - Each sheet's frame, in EPSG:3003, comes from the cartoteca's LiDAR index (`rt_cartoteca.lidar2k`,
//   GetFeature filtered on the sheet). Its pixels are the canopy's 2 m pixels whose centres lie in
//   the frame.
// - The reference is the pinned canopy (data/raw/rt/canopy, `fetch-rt`'s), and the woods are the
//   land cover of the built Lunigiana map (`pnpm map` first).
// - The candidate is read at each pixel's four quarter points, nearest, from the CHMv2 tile under
//   them (its zoom-10 quadkey, EPSG:3857, about 1.2 m), as windows of the COG over HTTP with
//   net.ts's User-Agent.
// Prints each sheet's precision and recall, whole and outside the woods, then the verdict; exits 0.
// A sheet the index does not list throws.

import { fromUrl } from "geotiff"

import { coverAt } from "../sim/map/cover.ts"
import { isWood, TILE } from "../sim/map/kinds.ts"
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
import { CANOPY_DIR, NO_CANOPY, PIXEL, SIDE, readCanopy } from "./canopy.ts"
import { RT_WMS, parseGml } from "./cartoteca.ts"
import { gaussBoagaToLatLon, latLonToGaussBoaga } from "./crs.ts"
import { fromLocal, toLocal } from "./geometry.ts"
import { HEADERS, getText } from "./net.ts"

const CHM =
  "https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm"
const ZOOM = 10
/** Web Mercator's sphere, m. */
const EARTH = 6378137

/** A box's west, south, east and north edges. */
type Box = readonly [number, number, number, number]

/** `sheet`'s frame in EPSG:3003. */
const frameOf = async (sheet: string): Promise<Box> => {
  const filter = `<Filter><PropertyIsEqualTo><PropertyName>foglio</PropertyName><Literal>${sheet}</Literal></PropertyIsEqualTo></Filter>`
  const url = `${RT_WMS}?map=wmscartoteca&service=WFS&version=1.0.0&request=GetFeature&typeName=rt_cartoteca.lidar2k&FILTER=${encodeURIComponent(filter)}`
  const [first] = parseGml(await getText(url))
  if (first === undefined) throw new Error(`${sheet}: the LiDAR index lists no such sheet`)
  const { eg_bsw, ng_bsw, eg_bne, ng_bne } = first.attrs
  return [Number(eg_bsw), Number(ng_bsw), Number(eg_bne), Number(ng_bne)]
}

const mercator = (lat: number, lon: number): [number, number] => [
  (EARTH * lon * Math.PI) / 180,
  EARTH * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
]

/** The quadkey of the ZOOM tile holding (lat, lon): CHMv2's tile names. */
const quadkey = (lat: number, lon: number): string => {
  const s = Math.sin((lat * Math.PI) / 180)
  const x = Math.floor(((lon + 180) / 360) * 2 ** ZOOM),
    y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** ZOOM)
  let key = ""
  for (let bit = ZOOM - 1; bit >= 0; bit--) key += String(((x >> bit) & 1) + 2 * ((y >> bit) & 1))
  return key
}

/** A candidate height at a Web Mercator point, m; undefined off the window read. */
type Window = (mx: number, my: number) => number | undefined

/** The window of CHMv2 tile `key` round the Web Mercator box [mx0, my0, mx1, my1]. */
const readWindow = async (key: string, [mx0, my0, mx1, my1]: Box): Promise<Window> => {
  const image = await (await fromUrl(`${CHM}/${key}.tif`, { headers: HEADERS })).getImage()
  const [ox, oy] = image.getOrigin() as [number, number],
    [rx, ry] = image.getResolution() as [number, number]
  const clamp = (v: number, n: number) => Math.min(n, Math.max(0, v))
  const c0 = clamp(Math.floor((mx0 - ox) / rx) - 1, image.getWidth()),
    c1 = clamp(Math.ceil((mx1 - ox) / rx) + 1, image.getWidth()),
    r0 = clamp(Math.floor((my1 - oy) / ry) - 1, image.getHeight()),
    r1 = clamp(Math.ceil((my0 - oy) / ry) + 1, image.getHeight())
  const [band] = await image.readRasters({ window: [c0, r0, c1, r1] })
  const values = band as ArrayLike<number>
  return (mx, my) => {
    const c = Math.floor((mx - ox) / rx),
      r = Math.floor((my - oy) / ry)
    return c < c0 || c >= c1 || r < r0 || r >= r1
      ? undefined
      : values[(r - r0) * (c1 - c0) + c - c0]
  }
}

const canopies = new Map<string, Uint8Array | undefined>()
/** The pinned canopy's steps at local (x, y), NO_CANOPY where no tile file holds it. */
const referenceAt = (x: number, y: number): number => {
  const i = Math.floor(x / TILE),
    j = Math.floor(y / TILE),
    key = `${i}_${j}`
  if (!canopies.has(key)) canopies.set(key, readCanopy(CANOPY_DIR, i, j))
  const tile = canopies.get(key)
  if (tile === undefined) return NO_CANOPY
  return tile[Math.floor((y - j * TILE) / PIXEL) * SIDE + Math.floor((x - i * TILE) / PIXEL)]!
}

/** `sheet`'s pixels, as the gate counts them. */
const measure = async (sheet: string): Promise<SheetTally> => {
  const [e0, n0, e1, n1] = await frameOf(sheet)
  const corners = [
    [e0, n0],
    [e1, n0],
    [e0, n1],
    [e1, n1],
  ].map(([e, n]) => gaussBoagaToLatLon(e!, n!))
  const local = corners.map(([lat, lon]) => toLocal(lat, lon))
  const x0 = Math.floor(Math.min(...local.map(([x]) => x)) / PIXEL) * PIXEL,
    x1 = Math.ceil(Math.max(...local.map(([x]) => x)) / PIXEL) * PIXEL,
    y0 = Math.floor(Math.min(...local.map(([, y]) => y)) / PIXEL) * PIXEL,
    y1 = Math.ceil(Math.max(...local.map(([, y]) => y)) / PIXEL) * PIXEL
  const box = [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ].map(([x, y]) => fromLocal(x!, y!))
  const ms = box.map(([lat, lon]) => mercator(lat, lon))
  const mbox: Box = [
    Math.min(...ms.map(([x]) => x)),
    Math.min(...ms.map(([, y]) => y)),
    Math.max(...ms.map(([x]) => x)),
    Math.max(...ms.map(([, y]) => y)),
  ]
  const keys = [...new Set(box.map(([lat, lon]) => quadkey(lat, lon)))]
  const windows = await Promise.all(keys.map((key) => readWindow(key, mbox)))
  const candidateAt = (x: number, y: number): number => {
    const [mx, my] = mercator(...fromLocal(x, y))
    for (const at of windows) {
      const h = at(mx, my)
      if (h !== undefined) return h
    }
    throw new Error(`${sheet}: (${x}, ${y}) lies off CHMv2's tiles ${keys.join(", ")}`)
  }
  const half = PIXEL / 2,
    quarter = PIXEL / 4
  function* pixels(): Generator<GatePixel> {
    for (let y = y0 + half; y < y1; y += PIXEL)
      for (let x = x0 + half; x < x1; x += PIXEL) {
        const [e, n] = latLonToGaussBoaga(...fromLocal(x, y))
        if (e < e0 || e >= e1 || n < n0 || n >= n1) continue
        yield {
          reference: referenceAt(x, y),
          quarters: [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([dx, dy]) => candidateAt(x + quarter * dx!, y + quarter * dy!)),
          wood: isWood(coverAt(x, y)),
        }
      }
  }
  return tallySheet(sheet, pixels())
}

const share = (part: number, whole: number) => `${((100 * part) / whole).toFixed(1)}%`
const line = (sheet: string, where: string, t: Tally) =>
  `${sheet} ${where}: ${t.cells} pixels, tree in the reference ${share(t.reference, t.cells)}, in CHMv2 ${share(t.candidate, t.cells)}; precision ${share(precision(t), 1)}, recall ${share(recall(t), 1)}`

const names = process.argv.slice(2)
const sheets: Array<SheetTally> = []
for (const sheet of names.length > 0 ? names : ["23d36", "23c04", "25b07"]) {
  const t = await measure(sheet)
  console.log(line(sheet, "whole sheet", t.whole))
  console.log(line(sheet, "outside the woods", t.open))
  sheets.push(t)
}
console.log(
  `CHMv2 ${passes(sheets) ? "passes" : "fails"} the gate: ${share(GATE, 1)} or more of both, on ${SHEETS} sheets or more, each whole and outside the woods`,
)
