// The DTMs the map build reads, sampled in local metres: Regione Toscana's LiDAR DTM as fetch-rt
// writes it, a file a tile (`dtm-tiles.ts`) or a test region's own mosaic (`loadDtm`), or a
// geographic GeoTIFF (`loadGeoDtm`, Cesena's). Each gives the height at
// a point and windows of the terrain grid's nodes (terrain.ts), each node the mean of the heights
// round it.
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { inflateSync } from "node:zlib"

import { latLonToGaussBoaga } from "./crs.ts"
import {
  assembleTiles,
  decodeTile,
  drawEdgesOn,
  tileGrid,
  tileNeed,
  tilePath,
} from "./dtm-tiles.ts"
import { NONE } from "./fill-chain.ts"
import { BOUNDS, fromLocal } from "./geometry.ts"
import { REGION, type Region } from "./region.ts"
import {
  boxMeans,
  cellOf,
  fractionOf,
  type Grid,
  gridLattice,
  type Ground,
  type Span,
} from "./terrain.ts"

/** Lattice step, m, on which local -> Gauss-Boaga is computed exactly; bilinear in between is exact to well under 1 mm. */
const PROJ_STEP = 50

/**
 * The uncarved terrain: m a.s.l. at a local point (`at`), and a window of the grid's nodes, each
 * the mean of `at` over the square `boxMeans` averages (`grid`); where the DTM says which source
 * each cell came from (`fetch-rt`'s chain, issue #10), the source of the cell nearest a point.
 */
export interface Dem {
  readonly at: (x: number, y: number) => number
  readonly grid: (span: Span, into?: Float64Array) => Grid
  readonly source?: (x: number, y: number) => string
  /** What another thread opens the same terrain by (`openDem`); none on a test's. */
  readonly shared?: SharedDem
}

/** A terrain's samples and what places them, plain data whose arrays lie in shared memory: any thread reads them where they are. */
export type SharedDem =
  | ({ readonly kind: "dtm"; readonly lattice: Float64Array } & Heights)
  | ({ readonly kind: "geo" } & GeoSamples)

/** The terrain `shared` holds, its windows bit for bit those of the `Dem` it came from. */
export const openDem = (shared: SharedDem): Pick<Dem, "at" | "grid"> =>
  shared.kind === "dtm" ? sampler(shared, shared.lattice, REGION) : geoDem(shared)

/** `values` in shared memory. */
const inShared = <T extends Float32Array | Float64Array>(values: T): T => {
  const Kind = values.constructor as new (buffer: SharedArrayBuffer) => T,
    out = new Kind(new SharedArrayBuffer(values.byteLength))
  out.set(values)
  return out
}

/** A geographic GeoTIFF's samples, row 0 its northmost, and the box of its pixels, degrees. */
interface GeoSamples {
  readonly west: number
  readonly south: number
  readonly east: number
  readonly north: number
  readonly cols: number
  readonly rows: number
  readonly samples: Float32Array | Float64Array
}

/** Samples a geographic GeoTIFF at pixel centres, rejecting missing terrain rather than inventing heights. */
export const loadGeoDtm = async (file: string): Promise<Dem> => {
  const { fromArrayBuffer } = await import("geotiff")
  const bytes = readFileSync(file)
  const tiff = await fromArrayBuffer(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  )
  const image = await tiff.getImage()
  const keys = image.getGeoKeys()
  if (
    keys === null ||
    keys.GeographicTypeGeoKey !== 4326 ||
    keys.ProjectedCSTypeGeoKey !== undefined
  )
    throw new Error("DTM must use EPSG:4326")
  const [west, south, east, north] = image.getBoundingBox()
  const cols = image.getWidth(),
    rows = image.getHeight()
  if (cols < 2 || rows < 2 || image.getSamplesPerPixel() !== 1)
    throw new Error("Invalid DTM dimensions")
  for (const [x, y] of [
    [BOUNDS.minX - 4, BOUNDS.minY - 4],
    [BOUNDS.maxX + 4, BOUNDS.maxY + 4],
  ]) {
    const [lat, lon] = fromLocal(x!, y!)
    if (lon < west! || lon > east! || lat < south! || lat > north!)
      throw new Error("DTM does not cover the play area")
  }
  const samples = await image.readRasters({ interleave: true })
  if (!(samples instanceof Float32Array || samples instanceof Float64Array))
    throw new Error("DTM heights are not floating-point samples")
  const noData = image.getGDALNoData()
  if (samples.some((z) => !Number.isFinite(z) || z === noData || z < -500 || z > 3000))
    throw new Error("DTM contains missing or invalid heights")
  return geoDem({
    west: west!,
    south: south!,
    east: east!,
    north: north!,
    cols,
    rows,
    samples: inShared(samples),
  })
}

/**
 * The sampler of a geographic GeoTIFF's `samples`, bilinear between pixel centres. Its rows run
 * along parallels, as the local axes do, so a grid window works out each sample column's pixels and
 * weight once, and each row's.
 */
const geoDem = (geo: GeoSamples): Dem => {
  const { west, south, east, north, cols, rows, samples } = geo
  /** The fractional column of pixel centres at a longitude, and the row at a latitude. */
  const colAt = (lon: number) => ((lon - west) / (east - west)) * cols - 0.5,
    rowAt = (lat: number) => ((north - lat) / (north - south)) * rows - 0.5
  /** The height `tx` and `ty` of the way from sample `k` to the next column and row. */
  const between = (k: number, tx: number, ty: number) =>
    (samples[k]! * (1 - tx) + samples[k + 1]! * tx) * (1 - ty) +
    (samples[k + cols]! * (1 - tx) + samples[k + cols + 1]! * tx) * ty
  const at = (x: number, y: number) => {
    const [lat, lon] = fromLocal(x, y)
    const fx = colAt(lon),
      fy = rowAt(lat)
    const col = cellOf(fx, 0, cols),
      row = cellOf(fy, 0, rows)
    return between(row * cols + col, fractionOf(fx, 0, col), fractionOf(fy, 0, row))
  }
  const columnsAt = (xs: Float64Array) => {
    const col = new Int32Array(xs.length),
      tx = new Float64Array(xs.length)
    for (let q = 0; q < xs.length; q++) {
      const fx = colAt(fromLocal(xs[q]!, 0)[1])
      col[q] = cellOf(fx, 0, cols)
      tx[q] = fractionOf(fx, 0, col[q]!)
    }
    return { col, tx }
  }
  const heightsAlong = (
    { col, tx }: ReturnType<typeof columnsAt>,
    y: number,
    heights: Float64Array,
  ) => {
    const fy = rowAt(fromLocal(0, y)[0])
    const row = cellOf(fy, 0, rows),
      ty = fractionOf(fy, 0, row)
    for (let q = 0; q < heights.length; q++) heights[q] = between(row * cols + col[q]!, tx[q]!, ty)
  }
  return {
    at,
    grid: (span, into) => boxMeans(gridLattice(), span, into, columnsAt, heightsAlong),
    shared: { kind: "geo", ...geo },
  }
}

/**
 * Where each row of a DTM's cells lies in its arrays: row r holds columns `lo[r]` … `hi[r]`, cell
 * (c, r) at index `base[r] + c`.
 */
export interface Spans {
  readonly base: Int32Array
  readonly lo: Int32Array
  readonly hi: Int32Array
}

/** Every row of a `cols` × `rows` block whole, row-major: a mosaic's. */
export const wholeRows = (cols: number, rows: number): Spans => ({
  base: Int32Array.from({ length: rows }, (_, r) => r * cols),
  lo: new Int32Array(rows),
  hi: new Int32Array(rows).fill(cols - 1),
})

/** What of a DTM its heights are read from (`DtmData`): the lattice of its cells, and the rows' spans as drawn on. */
interface Heights {
  readonly e0: number
  readonly n0: number
  readonly cols: number
  readonly rows: number
  readonly cell: number
  readonly drawn: Spans
  readonly dm: Int16Array
}

/**
 * The LiDAR DTM as `fetch-rt.ts` writes it: heights, dm, on `cols` × `rows` cells of `cell` m in
 * EPSG:3003 (Gauss-Boaga west), row 0 south from the cell centred on (`e0`, `n0`). Kept in
 * decimetres, as the files hold them: half the memory of metres in a Float32Array (405 MB of
 * Lunigiana's 810), and `METRES` gives each one's height as that Float32Array held it. Each row
 * holds only its `spans` (a mosaic's rows whole; the tiles' the cells their files span in it,
 * `assembleTiles`), the heights read through `drawn`: the same spans, but a row holding no height
 * reads the nearest row that holds some (`drawEdgesOn`). A height past its row's span is the
 * span's nearest (`dtmHeight` clamps to it), and a source there NONE (`codeAt`).
 */
export interface DtmData extends Heights {
  readonly spans: Spans
  /** Each cell's source, an index into `names` (`terrain-sources.ts`), laid out as `dm`. */
  readonly sources: { readonly names: ReadonlyArray<string>; readonly codes: Uint8Array }
}

/** The source code of cell (c, r) of `dtm`, NONE past its row's span. */
export const codeAt = (
  { spans: { base, lo, hi }, sources }: Pick<DtmData, "spans" | "sources">,
  c: number,
  r: number,
): number => (c < lo[r]! || c > hi[r]! ? NONE : sources.codes[base[r]! + c]!)

/**
 * Bilinear easting (`c` 0) or northing (1) at fractional cell (fx, fy) past node (ox, oy) of the
 * projection lattice `a` (`cols` × `rows` nodes, two values each), clamped to its edge.
 */
const bilinear = (
  a: Float64Array,
  cols: number,
  rows: number,
  fx: number,
  fy: number,
  c: number,
  ox: number,
  oy: number,
) => {
  const i = cellOf(fx, ox, cols),
    j = cellOf(fy, oy, rows)
  const tx = fractionOf(fx, ox, i),
    ty = fractionOf(fy, oy, j)
  const v = (di: number, dj: number) => a[((j + dj) * cols + i + di) * 2 + c]!
  return (v(0, 0) * (1 - tx) + v(1, 0) * tx) * (1 - ty) + (v(0, 1) * (1 - tx) + v(1, 1) * tx) * ty
}

/**
 * A height in decimetres (an Int16 + 32768) in metres, rounded to a float32: what a cell of the
 * DTM was when it was held in metres. Read from a table: within 5% of a Float32Array of metres on
 * the grid's samples (a division a read took a third longer).
 */
const METRES = Float32Array.from({ length: 65536 }, (_, i) => (i - 32768) / 10)

/**
 * Bilinear height, m, at fractional cell (fx, fy) of the DTM's `cols` × `rows` heights `dm`, read
 * through its spans `base`, `lo` and `hi` (a cell past its row's span is the span's nearest),
 * clamped to its edge: `bilinear`'s sum from the raster's first node. Kept apart from `bilinear` so
 * V8 inlines it into the grid's 25 samples a node (through `bilinear`'s offsets it did not, and the
 * grid stage took 2.0 s of lucido's build rather than 0.85 s).
 */
const dtmHeight = (
  dm: Int16Array,
  base: Int32Array,
  lo: Int32Array,
  hi: Int32Array,
  cols: number,
  rows: number,
  fx: number,
  fy: number,
) => {
  const i = Math.min(cols - 2, Math.max(0, Math.floor(fx))),
    j = Math.min(rows - 2, Math.max(0, Math.floor(fy)))
  const tx = Math.min(1, Math.max(0, fx - i)),
    ty = Math.min(1, Math.max(0, fy - j))
  const a = base[j]!,
    al = lo[j]!,
    ah = hi[j]!,
    b = base[j + 1]!,
    bl = lo[j + 1]!,
    bh = hi[j + 1]!
  return (
    (METRES[dm[a + Math.min(ah, Math.max(al, i))]! + 32768]! * (1 - tx) +
      METRES[dm[a + Math.min(ah, Math.max(al, i + 1))]! + 32768]! * tx) *
      (1 - ty) +
    (METRES[dm[b + Math.min(bh, Math.max(bl, i))]! + 32768]! * (1 - tx) +
      METRES[dm[b + Math.min(bh, Math.max(bl, i + 1))]! + 32768]! * tx) *
      ty
  )
}

/** The DTM that `fetch-rt.ts` writes to `dir`: dtm.json, dtm.bin and dtm-src.bin (EPSG:3003, 2 m cells). */
export const readDtm = (dir: string): DtmData => {
  const meta = JSON.parse(readFileSync(join(dir, "dtm.json"), "utf8")) as Omit<
    DtmData,
    "dm" | "sources" | "spans" | "drawn"
  > & { readonly sources: ReadonlyArray<string> }
  const raw = inflateSync(readFileSync(join(dir, "dtm.bin")))
  const dm = new Int16Array(meta.cols * meta.rows)
  for (let k = 0, acc = 0; k < dm.length; k++) {
    acc = (k % meta.cols === 0 ? 0 : acc) + raw.readInt16LE(2 * k)
    if (acc < -32768 || acc > 32767) throw new Error(`${dir}/dtm.bin: cell ${k} is ${acc} dm`)
    dm[k] = acc
  }
  const codes = new Uint8Array(inflateSync(readFileSync(join(dir, "dtm-src.bin"))))
  if (codes.length !== dm.length)
    throw new Error(`${dir}/dtm-src.bin: ${codes.length} cells, not ${dm.length}`)
  const spans = wholeRows(meta.cols, meta.rows)
  return { ...meta, spans, drawn: spans, dm, sources: { names: meta.sources, codes } }
}

/** What of a region its terrain's files depend on: whether it has its own mosaic, its tiles, its box and anchor, and whether the game ships it. */
type TerrainOf = Pick<Region, "ownTerrain" | "test" | "tiles" | "bounds" | "anchor">

/**
 * The terrain `fetch-rt.ts` writes to `dir` for `region`, sampled in local metres (`dtmDem`): the
 * mosaic of a test region with terrain of its own (`ownTerrain`), or else the tile files of its
 * listed tiles in `dir`/dtm (`readTiles`).
 */
export const loadDtm = (dir: string, region: TerrainOf = REGION): Dem =>
  dtmDem(region.ownTerrain ? readDtm(dir) : readTiles(join(dir, "dtm"), region), region)

/**
 * The tile files in `dir` of `region`'s listed tiles as one DTM (`assembleTiles`), each cell no
 * file holds drawn on from the edge (`drawEdgesOn`). The shipped map (not a test region) throws when
 * a listed tile has no file, or its file leaves a cell empty that a fetch for the region's box
 * writes (`tileNeed`: the tile's square cut to the box, HALO round it), naming the tile: the fetch of
 * the part it belongs to has not run since a part grew the box. A test region builds on what there
 * is, the rest the edge drawn on.
 */
export const readTiles = (dir: string, region: TerrainOf): DtmData => {
  const tiles = region.tiles.flatMap(({ i, j }) => {
    const path = tilePath(dir, i, j)
    if (!existsSync(path)) {
      if (!region.test)
        throw new Error(`no terrain for tile ${i}_${j}: run fetch-rt for the part it belongs to`)
      return []
    }
    const read = () => decodeTile(inflateSync(readFileSync(path)), path)
    return [{ key: `${i}_${j}`, cells: tileGrid(i, j), read }]
  })
  const dtm = assembleTiles(tiles)
  if (!region.test)
    for (const { i, j } of region.tiles) {
      const need = tileNeed(i, j, region.bounds)
      if (need === undefined) continue
      const dc = (need.e0 - dtm.e0) / dtm.cell,
        dr = (need.n0 - dtm.n0) / dtm.cell
      for (let r = 0; r < need.rows; r++)
        for (let c = 0; c < need.cols; c++)
          if (codeAt(dtm, dc + c, dr + r) === NONE)
            throw new Error(
              `tile ${i}_${j} has no terrain at EPSG:3003 ${need.e0 + dtm.cell * c}, ${need.n0 + dtm.cell * r}: run fetch-rt for its part`,
            )
    }
  return drawEdgesOn(dtm)
}

/**
 * Bilinear sampler in local metres of `dtm`, through a lattice of exact projections every
 * PROJ_STEP m over `ground`'s built terrain and 100 m round it; outside the crop it holds the edge
 * value. The lattice's nodes and a point's fraction of a lattice cell are measured from 100 m
 * south-west of the region's anchor, so a point's height keeps its bits when parts grow the box.
 * Its grid windows give the nodes the sampler's own heights would, bit for bit, but read each
 * sample's projection from terms worked out once per lattice row: the same operations on the
 * same doubles, about twice as fast (the grid's tile pass took 3.5 s of Lunigiana's 12 s).
 */
export const dtmDem = (dtm: DtmData, ground: Ground = REGION): Dem => {
  const { lcols, lrows, lx0, ly0 } = projection(ground)
  const lattice = new Float64Array(new SharedArrayBuffer(lcols * lrows * 2 * 8))
  for (let j = 0; j < lrows; j++)
    for (let i = 0; i < lcols; i++)
      lattice.set(
        latLonToGaussBoaga(...fromLocal(lx0 + i * PROJ_STEP, ly0 + j * PROJ_STEP)),
        2 * (j * lcols + i),
      )
  const { e0, n0, cols, rows, cell, drawn, dm } = dtm,
    heights: Heights = { e0, n0, cols, rows, cell, drawn, dm }
  const { at, grid, nearest } = sampler(heights, lattice, ground)
  return {
    at,
    grid,
    source: sourceOf(dtm, nearest),
    shared: { kind: "dtm", lattice, ...heights },
  }
}

/** The projections' lattice over `ground` (`dtmDem`): its size and first node, and its reference node (rx, ry) at column `ri` and row `rj`. */
const projection = ({ bounds, anchor }: Ground) => {
  const margin = 2 * PROJ_STEP
  const rx = anchor.x - margin,
    ry = anchor.y - margin
  const ri = Math.ceil((rx - bounds.minX + margin) / PROJ_STEP),
    rj = Math.ceil((ry - bounds.minY + margin) / PROJ_STEP)
  const lx0 = rx - ri * PROJ_STEP,
    ly0 = ry - rj * PROJ_STEP
  return {
    rx,
    ry,
    ri,
    rj,
    lx0,
    ly0,
    lcols: Math.ceil((bounds.maxX + margin - lx0) / PROJ_STEP) + 1,
    lrows: Math.ceil((bounds.maxY + margin - ly0) / PROJ_STEP) + 1,
  }
}

/** What `dtmDem` reads the heights by, given its `lattice`: the height at a point, the grid's windows and the cell nearest a point. */
const sampler = (dtm: Heights, lattice: Float64Array, ground: Ground) => {
  const { rx, ry, ri, rj, lcols, lrows } = projection(ground)
  const { e0, n0, cell: dc, cols: dcols, rows: drows, dm } = dtm,
    { base, lo, hi } = dtm.drawn
  const at = (x: number, y: number) => {
    const fx = (x - rx) / PROJ_STEP,
      fy = (y - ry) / PROJ_STEP
    const e = bilinear(lattice, lcols, lrows, fx, fy, 0, ri, rj),
      n = bilinear(lattice, lcols, lrows, fx, fy, 1, ri, rj)
    return dtmHeight(dm, base, lo, hi, dcols, drows, (e - e0) / dc, (n - n0) / dc)
  }
  const nearest = (x: number, y: number) => {
    const fx = (x - rx) / PROJ_STEP,
      fy = (y - ry) / PROJ_STEP
    const e = bilinear(lattice, lcols, lrows, fx, fy, 0, ri, rj),
      n = bilinear(lattice, lcols, lrows, fx, fy, 1, ri, rj)
    const c = Math.min(dcols - 1, Math.max(0, Math.round((e - e0) / dc))),
      r = Math.min(drows - 1, Math.max(0, Math.round((n - n0) / dc)))
    return [c, r] as const
  }
  /**
   * Each sample column's lattice column and weights, and its easting and northing along the lattice
   * rows below (a) and above (b) the samples' row, `row`: the first halves of `bilinear`'s sum, the
   * same for every sample of the column in that row.
   */
  const columnsAt = (xs: Float64Array) => {
    const m = xs.length,
      li = new Int32Array(m),
      tx = new Float64Array(m),
      ux = new Float64Array(m)
    for (let q = 0; q < m; q++) {
      const fx = (xs[q]! - rx) / PROJ_STEP
      const i = cellOf(fx, ri, lcols),
        t = fractionOf(fx, ri, i)
      li[q] = i
      tx[q] = t
      ux[q] = 1 - t
    }
    return {
      li,
      tx,
      ux,
      row: -1,
      ea: new Float64Array(m),
      eb: new Float64Array(m),
      na: new Float64Array(m),
      nb: new Float64Array(m),
    }
  }
  const heightsAlong = (
    columns: ReturnType<typeof columnsAt>,
    y: number,
    heights: Float64Array,
  ) => {
    const { li, tx, ux, ea, eb, na, nb } = columns,
      m = heights.length
    const fy = (y - ry) / PROJ_STEP
    const lj = cellOf(fy, rj, lrows)
    const ty = fractionOf(fy, rj, lj),
      uy = 1 - ty
    if (lj !== columns.row) {
      columns.row = lj
      for (let q = 0; q < m; q++) {
        const s = 2 * (lj * lcols + li[q]!),
          t = s + 2 * lcols
        ea[q] = lattice[s]! * ux[q]! + lattice[s + 2]! * tx[q]!
        eb[q] = lattice[t]! * ux[q]! + lattice[t + 2]! * tx[q]!
        na[q] = lattice[s + 1]! * ux[q]! + lattice[s + 3]! * tx[q]!
        nb[q] = lattice[t + 1]! * ux[q]! + lattice[t + 3]! * tx[q]!
      }
    }
    for (let q = 0; q < m; q++) {
      const e = ea[q]! * uy + eb[q]! * ty,
        n = na[q]! * uy + nb[q]! * ty
      heights[q] = dtmHeight(dm, base, lo, hi, dcols, drows, (e - e0) / dc, (n - n0) / dc)
    }
  }
  const grid = (span: Span, into?: Float64Array) =>
    boxMeans(gridLattice(ground), span, into, columnsAt, heightsAlong)
  return { at, grid, nearest }
}

/**
 * The source of the cell `nearest` gives at a point (its column and row), in a closure of its own:
 * built beside `at`, it shared its scope, and the codes (202 MB of Lunigiana's) stayed as long as
 * the heights.
 */
const sourceOf =
  (
    { spans, sources }: Pick<DtmData, "spans" | "sources">,
    nearest: (x: number, y: number) => readonly [number, number],
  ) =>
  (x: number, y: number) =>
    sources.names[codeAt({ spans, sources }, ...nearest(x, y))]!

/** The step, m, at which `sourceAreas` samples the play area: a 0.01 ha cell keeps a part under a million samples. */
const AREA_STEP = 10

/**
 * Each terrain source's share of the play area, km²: the source (`Dem.source`) at the centre of
 * each AREA_STEP m cell over `bounds` that `inPlay` holds, as the build's summary prints it.
 */
export const sourceAreas = (
  source: (x: number, y: number) => string,
  bounds: Ground["bounds"],
  inPlay: (x: number, y: number) => boolean,
): Record<string, number> => {
  const cells = new Map<string, number>()
  for (let y = bounds.minY + AREA_STEP / 2; y < bounds.maxY; y += AREA_STEP)
    for (let x = bounds.minX + AREA_STEP / 2; x < bounds.maxX; x += AREA_STEP)
      if (inPlay(x, y)) {
        const name = source(x, y)
        cells.set(name, (cells.get(name) ?? 0) + 1)
      }
  return Object.fromEntries([...cells].map(([name, n]) => [name, (n * AREA_STEP ** 2) / 1e6]))
}
