// The steps of the pinned canopy's chain (`fetch-canopy.ts`, docs/map.md, "The trees' canopy"), in
// order: Regione Toscana's 2021 surface model less the tile's terrain; the LiDAR surface models
// of 2008–12 (Regione Toscana's and MATTM's) less the terrain of their own survey; Meta and WRI's
// CHMv2. Each reads a tile's square as heights over the ground at local points, NaN where it has
// none, downloading its archives the first time a tile needs them. A point's place in each source's
// frame comes from exact transforms of local metres on a lattice every PROJ_STEP m, bilinear
// between, as `dtm.ts` places the map's points.
import { closeSync, openSync, readFileSync, readSync } from "node:fs"
import { join, relative } from "node:path"

import { PIXEL } from "./canopy.ts"
import { dsm2021Url, lidarDsmUrl, lidarUrl } from "./cartoteca.ts"
import { CHM_URL, chmTiles, chmWindow, mercator } from "./chm.ts"
import { latLonToGaussBoaga, latLonToUtm32 } from "./crs.ts"
import { ascHeader } from "./dtm-mosaic.ts"
import { CELL, type DtmTile, readTile, tilePath } from "./dtm-tiles.ts"
import { NONE } from "./fill-chain.ts"
import { fromLocal } from "./geometry.ts"
import type { LidarPair } from "./manifest.ts"
import { pool } from "./net.ts"
import type { Rect } from "./region.ts"
import { fetchZip, mustFind } from "./rt-cache.ts"
import { type Raster, ascWindow } from "./terrain-sources.ts"

const ROOT = join(import.meta.dirname, "../..")
/** Lattice step of the local → source transforms, m: bilinear between exact nodes is good to well under 1 mm. */
const PROJ_STEP = 50

/** What a step reads over a tile's square: the height at a local point, and what the lock says it read. */
interface Read {
  readonly height: (x: number, y: number) => number
  readonly source: string
}

/** One step of the chain: its name in the log, and what it reads over tile (i, j)'s `rect` (local metres). */
export interface CanopyStep {
  readonly name: string
  readonly read: (i: number, j: number, rect: Rect) => Promise<Read>
}

/** `to` of local points round `rect` (a pixel's margin), exact on a lattice every PROJ_STEP m from its corner, bilinear between, written to `out`. */
const projected = (rect: Rect, to: (lat: number, lon: number) => readonly [number, number]) => {
  const x0 = rect[0] - PIXEL,
    y0 = rect[1] - PIXEL,
    ni = Math.ceil((rect[2] + PIXEL - x0) / PROJ_STEP) + 1,
    nj = Math.ceil((rect[3] + PIXEL - y0) / PROJ_STEP) + 1,
    lattice = new Float64Array(2 * ni * nj)
  for (let b = 0; b < nj; b++)
    for (let a = 0; a < ni; a++)
      lattice.set(to(...fromLocal(x0 + a * PROJ_STEP, y0 + b * PROJ_STEP)), 2 * (b * ni + a))
  return (x: number, y: number, out: Float64Array) => {
    const fx = (x - x0) / PROJ_STEP,
      fy = (y - y0) / PROJ_STEP,
      a = Math.floor(fx),
      b = Math.floor(fy),
      tx = fx - a,
      ty = fy - b,
      p = 2 * (b * ni + a),
      q = p + 2 * ni
    for (let e = 0; e < 2; e++)
      out[e] =
        (lattice[p + e]! * (1 - tx) + lattice[p + 2 + e]! * tx) * (1 - ty) +
        (lattice[q + e]! * (1 - tx) + lattice[q + 2 + e]! * tx) * ty
  }
}

/** The box round `rect`'s corners (a metre out) in a source's frame, [e0, n0, e1, n1]. */
const boxOf = (rect: Rect, to: ReturnType<typeof projected>): [number, number, number, number] => {
  const p = new Float64Array(2),
    es: Array<number> = [],
    ns: Array<number> = []
  for (const [x, y] of [
    [rect[0] - 1, rect[1] - 1],
    [rect[2] + 1, rect[1] - 1],
    [rect[0] - 1, rect[3] + 1],
    [rect[2] + 1, rect[3] + 1],
  ] as const) {
    to(x, y, p)
    es.push(p[0]!)
    ns.push(p[1]!)
  }
  return [Math.min(...es), Math.min(...ns), Math.max(...es), Math.max(...ns)]
}

/** The height of the cell of the first of `rasters` holding (e, n) with data, m; NaN where none does. */
const nearest = (rasters: ReadonlyArray<Raster>, e: number, n: number): number => {
  for (const { x0, y0, cell, cols, rows, z } of rasters) {
    const c = Math.round((e - x0) / cell),
      r = Math.round((n - y0) / cell)
    if (c < 0 || r < 0 || c >= cols || r >= rows) continue
    const v = z[r * cols + c]!
    if (!Number.isNaN(v)) return v
  }
  return Number.NaN
}

/** Tile `t`'s terrain at (e, n) in EPSG:3003, m: bilinear between its 2 m cells' centres, NaN beside a cell it does not hold. */
const terrainAt = (t: DtmTile, e: number, n: number): number => {
  const fx = (e - t.e0) / CELL,
    fy = (n - t.n0) / CELL,
    c = Math.floor(fx),
    r = Math.floor(fy)
  if (c < 0 || r < 0 || c + 1 >= t.cols || r + 1 >= t.rows) return Number.NaN
  const k = r * t.cols + c,
    tx = fx - c,
    ty = fy - r
  for (const q of [k, k + 1, k + t.cols, k + t.cols + 1]) if (t.codes[q] === NONE) return Number.NaN
  return (
    ((t.dm[k]! * (1 - tx) + t.dm[k + 1]! * tx) * (1 - ty) +
      (t.dm[k + t.cols]! * (1 - tx) + t.dm[k + t.cols + 1]! * tx) * ty) /
    10
  )
}

/** The box of an ESRI ASCII grid's cells in its own frame, from its header alone (the file is not read whole). */
const gridBox = (file: string): readonly [number, number, number, number] => {
  const fd = openSync(file, "r"),
    head = Buffer.alloc(1024)
  readSync(fd, head, 0, head.length, 0)
  closeSync(fd)
  const h = ascHeader(head.toString("latin1").split("\n")),
    cell = h.cellsize!,
    x0 = h.xllcorner ?? h.xllcenter! - cell / 2,
    y0 = h.yllcorner ?? h.yllcenter! - cell / 2
  return [x0, y0, x0 + h.ncols! * cell, y0 + h.nrows! * cell]
}

/** ESRI ASCII grids downloaded once, with their boxes. */
const grids = (urls: ReadonlyArray<string>) => {
  let got: Promise<Array<{ readonly file: string; readonly box: ReturnType<typeof gridBox> }>>
  return () =>
    (got ??= pool(urls, 4, async (url) => {
      const file = mustFind(await fetchZip(url), "*.asc")
      return { file, box: gridBox(file) }
    }))
}

/** The window over `box` of each grid whose box meets it, in their order, undefined for one that does not. */
const windows = (
  got: ReadonlyArray<{ readonly file: string; readonly box: ReturnType<typeof gridBox> }>,
  box: readonly [number, number, number, number],
  names: ReadonlyArray<string>,
): Array<Raster | undefined> =>
  got.map(({ file, box: [bx0, by0, bx1, by1] }, k) =>
    bx1 < box[0] || bx0 > box[2] || by1 < box[1] || by0 > box[3]
      ? undefined
      : ascWindow(readFileSync(file), box, names[k]!),
  )

/**
 * Regione Toscana's 2021 surface model (DSM_autocorrelazione_2021, CC BY 4.0): `elements` (the
 * manifest's `canopy`, which `pick-lidar` writes), in EPSG:7791, less the terrain the tile's file in
 * `dtm` holds (EPSG:3003); throws for a tile with no terrain file, which would read as unmeasured.
 */
export const surface2021 = (elements: ReadonlyArray<string>, dtm: string): CanopyStep => {
  const got = grids(elements.map(dsm2021Url))
  return {
    name: "the 2021 surface model",
    read: async (i, j, rect) => {
      const terrain = readTile(dtm, i, j)
      if (terrain === undefined)
        throw new Error(
          `${tilePath(dtm, i, j)} is missing: fetch the part's terrain first (pnpm fetch-rt <part>)`,
        )
      const utm = projected(rect, latLonToUtm32),
        gb = projected(rect, latLonToGaussBoaga),
        p = new Float64Array(2)
      const read = windows(await got(), boxOf(rect, utm), elements).filter((r) => r !== undefined)
      return {
        height: (x, y) => {
          utm(x, y, p)
          const surface = nearest(read, p[0]!, p[1]!)
          gb(x, y, p)
          return surface - terrainAt(terrain, p[0]!, p[1]!)
        },
        source: `Regione Toscana's 2021 surface model, elements ${elements.join(", ")} (${dsm2021Url("<element>")}), the highest of each 2 m pixel's four 1 m cells less the terrain of ${relative(ROOT, tilePath(dtm, i, j))}`,
      }
    },
  }
}

/**
 * The LiDAR surface models of `pairs` (the manifest's `canopyLidar`, which `pick-canopy` writes, in
 * priority order: Regione Toscana's lots, CC BY 4.0, then MATTM's, CC BY-SA 3.0 IT, newest first),
 * each less the terrain of its own survey, in EPSG:3003: a point's height is the first pair's that
 * holds both there.
 */
export const lidarSurfaces = (pairs: ReadonlyArray<LidarPair>): CanopyStep => {
  const dsms = grids(pairs.map(({ dsm }) => lidarDsmUrl(dsm))),
    dtms = grids(pairs.map(({ dtm }) => lidarUrl(dtm)))
  return {
    name: "the LiDAR sheets",
    read: async (i, j, rect) => {
      const gb = projected(rect, latLonToGaussBoaga),
        box = boxOf(rect, gb),
        p = new Float64Array(2)
      const surfaces = windows(
          await dsms(),
          box,
          pairs.map((q) => q.dsm),
        ),
        terrains = windows(
          await dtms(),
          box,
          pairs.map((q) => q.dtm),
        )
      const read = surfaces.flatMap((dsm, k) => {
        const dtm = terrains[k]
        return dsm === undefined || dtm === undefined ? [] : [{ dsm, dtm, name: pairs[k]!.dsm }]
      })
      return {
        height: (x, y) => {
          gb(x, y, p)
          for (const { dsm, dtm } of read) {
            const h = nearest([dsm], p[0]!, p[1]!) - nearest([dtm], p[0]!, p[1]!)
            if (!Number.isNaN(h)) return h
          }
          return Number.NaN
        },
        source: `the LiDAR surface models ${read.map((r) => r.name).join(", ")} (${lidarDsmUrl("<name>")}; Regione Toscana's CC BY 4.0, MATTM's lots 006 and 007 CC BY-SA 3.0 IT), the first holding both, each less its own survey's terrain (${lidarUrl("<name>")}), the highest of the nearest cells at each 2 m pixel's four points 0.5 m in from its corners`,
      }
    },
  }
}

/** Meta and WRI's canopy height map v2 (`chm.ts`, CC BY 4.0): the height itself, the nearest of its pixels at each point. */
export const chmv2: CanopyStep = {
  name: "CHMv2",
  read: async (_i, _j, rect) => {
    const to = projected(rect, mercator),
      box = boxOf(rect, to),
      at = await chmWindow(box),
      p = new Float64Array(2)
    return {
      height: (x, y) => {
        to(x, y, p)
        return at(p[0]!, p[1]!)
      },
      source: `Meta and WRI's canopy height map v2, tiles ${chmTiles(box).join(", ")} (${CHM_URL}/<quadkey>.tif), the highest of the nearest pixels at each 2 m pixel's four points 0.5 m in from its corners`,
    }
  },
}
