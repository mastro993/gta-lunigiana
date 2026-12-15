// Meta and WRI's canopy height map v2 (CHMv2, CC BY 4.0; docs/map.md, "Canopy height where no LiDAR flew"):
// the last step of the pinned canopy's chain (`fetch-canopy.ts`) and the candidate the canopy gate
// measured (`canopy-gate.ts`). One Cloud Optimized GeoTIFF a zoom-10 quadkey in Web Mercator
// (EPSG:3857), about 1.2 m pixels holding the height in whole metres, read as windows over HTTP
// with net.ts's User-Agent; a tile's read that fails is tried again, 2, 4, 8… s apart (TRIES).
import { setTimeout as sleep } from "node:timers/promises"

import { type GeoTIFFImage, fromUrl } from "geotiff"

import { HEADERS } from "./net.ts"

/** The folder of CHMv2's tiles, `<quadkey>.tif`. */
export const CHM_URL =
  "https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm"
const ZOOM = 10
/** Web Mercator's sphere, m. */
const EARTH = 6378137

/** (lat, lon) in Web Mercator metres, [x, y]. */
export const mercator = (lat: number, lon: number): [number, number] => [
  (EARTH * lon * Math.PI) / 180,
  EARTH * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
]

/** The ZOOM tile column and row holding Web Mercator (x, y). */
const tileOf = (x: number, y: number): [number, number] => {
  const n = 2 ** ZOOM,
    side = 2 * Math.PI * EARTH
  return [Math.floor((x / side + 0.5) * n), Math.floor((0.5 - y / side) * n)]
}

/** The quadkey of ZOOM tile (tx, ty): CHMv2's tile names. */
const quadkey = (tx: number, ty: number): string => {
  let key = ""
  for (let bit = ZOOM - 1; bit >= 0; bit--) key += String(((tx >> bit) & 1) + 2 * ((ty >> bit) & 1))
  return key
}

const images = new Map<string, Promise<GeoTIFFImage>>()
const imageOf = (key: string): Promise<GeoTIFFImage> => {
  if (!images.has(key))
    images.set(
      key,
      fromUrl(`${CHM_URL}/${key}.tif`, { headers: HEADERS }).then((tiff) => tiff.getImage()),
    )
  return images.get(key)!
}

/** The quadkeys of the tiles over the Web Mercator box [x0, y0, x1, y1]. */
export const chmTiles = ([x0, y0, x1, y1]: ReadonlyArray<number>): Array<string> => {
  const [tx0, ty0] = tileOf(x0!, y1!),
    [tx1, ty1] = tileOf(x1!, y0!)
  const keys: Array<string> = []
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) keys.push(quadkey(tx, ty))
  return keys
}

/** One tile's window: its pixel (0, 0)'s top-left corner, the pixel's size (y negative), its size and its heights. */
interface Window {
  readonly ox: number
  readonly oy: number
  readonly rx: number
  readonly ry: number
  readonly cols: number
  readonly rows: number
  readonly z: ArrayLike<number>
}

/** How many times a tile's window is read before its error is thrown, 2, 4, 8… s apart. */
const TRIES = 5

/** Tile `key`'s window over the Web Mercator box [x0, y0, x1, y1], a pixel's margin round it. */
const windowOf = async (key: string, box: ReadonlyArray<number>): Promise<Window> => {
  const [x0, y0, x1, y1] = box as [number, number, number, number]
  const image = await imageOf(key)
  const [ox, oy] = image.getOrigin() as [number, number],
    [rx, ry] = image.getResolution() as [number, number]
  const clamp = (v: number, n: number) => Math.min(n, Math.max(0, v))
  const c0 = clamp(Math.floor((x0 - ox) / rx) - 1, image.getWidth()),
    c1 = clamp(Math.ceil((x1 - ox) / rx) + 1, image.getWidth()),
    r0 = clamp(Math.floor((y1 - oy) / ry) - 1, image.getHeight()),
    r1 = clamp(Math.ceil((y0 - oy) / ry) + 1, image.getHeight())
  const [band] = await image.readRasters({ window: [c0, r0, c1, r1] })
  return {
    ox: ox + c0 * rx,
    oy: oy + r0 * ry,
    rx,
    ry,
    cols: c1 - c0,
    rows: r1 - r0,
    z: band as ArrayLike<number>,
  }
}

/**
 * CHMv2's heights over the Web Mercator box [x0, y0, x1, y1] (a pixel's margin round it), read from
 * every tile it meets: the height of the pixel holding (x, y), m, NaN off the box.
 */
export const chmWindow = async (
  box: ReadonlyArray<number>,
): Promise<(x: number, y: number) => number> => {
  const windows = await Promise.all(
    chmTiles(box).map(async (key): Promise<Window> => {
      for (let attempt = 1; ; attempt++) {
        try {
          return await windowOf(key, box)
        } catch (error) {
          images.delete(key)
          if (attempt >= TRIES) throw error
        }
        await sleep(1000 * 2 ** attempt)
      }
    }),
  )
  return (x, y) => {
    for (const { ox, oy, rx, ry, cols, rows, z } of windows) {
      const c = Math.floor((x - ox) / rx),
        r = Math.floor((y - oy) / ry)
      if (c >= 0 && r >= 0 && c < cols && r < rows) return z[r * cols + c]!
    }
    return Number.NaN
  }
}
