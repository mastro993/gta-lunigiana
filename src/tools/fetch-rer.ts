// Downloads Cesena's terrain, land use and canopy into data/raw/cesena, recorded in the lock for
// `pnpm pin-raw` (`raw-lock.ts`). Run: pnpm fetch-rer --region cesena, or `pnpm fetch-rer --region
// cesena landuse` or `canopy` for that one alone.
// - dtm.tif, source.json: Regione Emilia-Romagna's DTM 5x5 (CC BY 4.0) over the map's box, mosaicked,
//   and the requests it came from.
// - uso-suolo.json.gz: Regione Emilia-Romagna's land use of 2023 (CC BY 4.0) over the map's box, the
//   classes the build reads (`rer-land-use.ts`).
// - canopy/<i>_<j>.bin: the pinned canopy, a file a 2 km map tile (`canopy.ts`, `fetch-canopy.ts`),
//   from Meta and WRI's CHMv2 (CC BY 4.0), the only canopy model published there. A pixel a file holds
//   stays as it is: to fetch a tile again, delete its file first.
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { parseArgs } from "node:util"

import { fromArrayBuffer, writeArrayBuffer } from "geotiff"

import { chmv2 } from "./canopy-sources.ts"
import { canopyDir } from "./canopy.ts"
import { canopyTiles, fetchCanopy } from "./fetch-canopy.ts"
import { BOUNDS, fromLocal, utm32Box } from "./geometry.ts"
import { getText, request as netRequest } from "./net.ts"
import { fetchedToday, recordSource, writeRaw } from "./raw-lock.ts"
import { REGION, RER_LAND_USE } from "./region.ts"
import { pageUrl, rerLandUse } from "./rer-land-use.ts"

const MAX_TILE_WIDTH = 1726
const MAX_TILE_HEIGHT = 1000
const CELL = 5

/** The catalogue's records of the datasets. */
const CATALOGUE = "https://geoportale.regione.emilia-romagna.it/++api++/catalogo/dati-cartografici/"
const metadataUrl = `${CATALOGUE}altimetria/layer-2`
const landUseUrl = `${CATALOGUE}pianificazione-e-catasto/uso-del-suolo/layer-uso2023`
const coverageUrl = "https://servizigis.regione.emilia-romagna.it/wcs/dtm5x5"

/** A pixel-aligned WCS request within the size accepted by the regional terrain service. */
export interface RasterTile {
  readonly col: number
  readonly row: number
  readonly width: number
  readonly height: number
}

/** Splits a positive raster shape into the bounded requests accepted by Regione Emilia-Romagna's WCS. */
export const rasterTiles = (width: number, height: number): Array<RasterTile> => {
  if (!Number.isSafeInteger(width) || width < 1 || !Number.isSafeInteger(height) || height < 1)
    throw new Error(`Invalid DTM dimensions ${width} × ${height}`)
  const tiles: Array<RasterTile> = []
  for (let row = 0; row < height; row += MAX_TILE_HEIGHT)
    for (let col = 0; col < width; col += MAX_TILE_WIDTH)
      tiles.push({
        col,
        row,
        width: Math.min(MAX_TILE_WIDTH, width - col),
        height: Math.min(MAX_TILE_HEIGHT, height - row),
      })
  return tiles
}

/** Throws when one DTM raster contains a non-finite or GeoTIFF nodata height. */
export const checkDtmSamples = (
  samples: ArrayLike<number>,
  noData: number | null | undefined,
): void => {
  for (let index = 0; index < samples.length; index++) {
    const z = samples[index]!
    if (!Number.isFinite(z) || (noData !== null && noData !== undefined && z === noData))
      throw new Error("WCS tile has missing heights")
  }
}

/** Copies a south-origin request tile into its north-up position in the full raster. */
export const copyDtmTile = (
  mosaic: Float32Array,
  width: number,
  height: number,
  tile: RasterTile,
  samples: Float32Array,
): void => {
  if (mosaic.length !== width * height)
    throw new Error(`DTM mosaic has ${mosaic.length} values, expected ${width * height}`)
  if (
    tile.col < 0 ||
    tile.row < 0 ||
    tile.width < 1 ||
    tile.height < 1 ||
    tile.col + tile.width > width ||
    tile.row + tile.height > height
  )
    throw new Error("DTM tile lies outside its mosaic")
  if (samples.length !== tile.width * tile.height)
    throw new Error(
      `DTM tile has ${samples.length} samples, expected sample count ${tile.width * tile.height}`,
    )
  const firstRow = height - tile.row - tile.height
  for (let row = 0; row < tile.height; row++)
    mosaic.set(
      samples.subarray(row * tile.width, (row + 1) * tile.width),
      (firstRow + row) * width + tile.col,
    )
}

const sourceRequest = async (url: string): Promise<Response> => {
  const response = await netRequest(url, "GET", 5, 120000)
  if (!response.ok)
    throw new Error(`${url}: HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`)
  return response
}

const ROOT = join(import.meta.dirname, "../..")

/** The licence the catalogue's record at `url` gives its dataset. Throws unless it is CC BY 4.0. */
const licenceOf = async (url: string): Promise<string> => {
  const metadata: unknown = await (await sourceRequest(url)).json()
  if (
    typeof metadata !== "object" ||
    metadata === null ||
    !("license_type" in metadata) ||
    typeof metadata.license_type !== "string" ||
    !metadata.license_type.startsWith("CC BY 4.0 ")
  )
    throw new Error(`${url}: its licence must be verified as CC BY 4.0`)
  return metadata.license_type
}

const fetchLandUse = async (): Promise<void> => {
  await licenceOf(landUseUrl)
  const [x0, y0, x1, y1] = utm32Box(REGION.parts.flatMap((p) => p.rects))
  const box = [Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)] as const
  const file = await rerLandUse(box, getText)
  writeRaw(
    join(ROOT, RER_LAND_USE),
    Buffer.from(JSON.stringify(file)),
    fetchedToday(pageUrl(box, 0)),
  )
  console.log(`Land use: ${file.polygons.length} polygons`)
}

const fetchDtm = async (): Promise<void> => {
  const licence = await licenceOf(metadataUrl)
  const margin = 64
  const minX = BOUNDS.minX - margin,
    minY = BOUNDS.minY - margin,
    spanX = BOUNDS.maxX - BOUNDS.minX + 2 * margin,
    spanY = BOUNDS.maxY - BOUNDS.minY + 2 * margin,
    width = Math.ceil(spanX / CELL),
    height = Math.ceil(spanY / CELL),
    [south, west] = fromLocal(minX, minY),
    [north, east] = fromLocal(minX + spanX, minY + spanY),
    tiles = rasterTiles(width, height),
    mosaic = new Float32Array(width * height),
    requests: Array<string> = []

  for (const [index, tile] of tiles.entries()) {
    const tileMinX = minX + (spanX * tile.col) / width,
      tileMaxX = minX + (spanX * (tile.col + tile.width)) / width,
      tileMinY = minY + (spanY * tile.row) / height,
      tileMaxY = minY + (spanY * (tile.row + tile.height)) / height,
      [tileSouth, tileWest] = fromLocal(tileMinX, tileMinY),
      [tileNorth, tileEast] = fromLocal(tileMaxX, tileMaxY),
      url = new URL(coverageUrl)
    url.search = new URLSearchParams({
      service: "WCS",
      version: "1.0.0",
      request: "GetCoverage",
      coverage: "DTM5X5_RDN32_RMD",
      crs: "EPSG:4326",
      response_crs: "EPSG:4326",
      bbox: [tileWest, tileSouth, tileEast, tileNorth].join(","),
      width: String(tile.width),
      height: String(tile.height),
      format: "GeoTIFF",
      interpolation: "bilinear",
    }).toString()
    requests.push(url.href)
    const bytes = new Uint8Array(await (await sourceRequest(url.href)).arrayBuffer())
    if (!((bytes[0] === 73 && bytes[1] === 73) || (bytes[0] === 77 && bytes[1] === 77)))
      throw new Error(`WCS did not return TIFF for tile ${index + 1}/${tiles.length}`)
    const tiff = await fromArrayBuffer(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    )
    const image = await tiff.getImage()
    if (
      image.getWidth() !== tile.width ||
      image.getHeight() !== tile.height ||
      image.getSamplesPerPixel() !== 1
    )
      throw new Error(
        `WCS returned ${image.getWidth()} × ${image.getHeight()} for tile ${index + 1}/${tiles.length}`,
      )
    const samples = await image.readRasters({ interleave: true }),
      dtmSamples = Float32Array.from(samples)
    checkDtmSamples(dtmSamples, image.getGDALNoData())
    copyDtmTile(mosaic, width, height, tile, dtmSamples)
    console.log(`DTM tile ${index + 1}/${tiles.length}`)
  }

  const raster = new Uint8Array(
    writeArrayBuffer(mosaic, {
      width,
      height,
      GeographicTypeGeoKey: 4326,
      ModelPixelScale: [(east - west) / width, (north - south) / height, 0],
      ModelTiepoint: [0, 0, 0, west, north, 0],
    }),
  )
  const dir = join(ROOT, "data/raw/cesena")
  const dtmPath = join(dir, "dtm.tif")
  const sourcePath = join(dir, "source.json")
  mkdirSync(dir, { recursive: true })
  writeFileSync(dtmPath, raster)
  writeFileSync(
    sourcePath,
    `${JSON.stringify(
      {
        source: "Regione Emilia-Romagna, DTM 5x5 - ultima edizione",
        licence,
        metadata: metadataUrl,
        requests,
        sha256: createHash("sha256").update(raster).digest("hex"),
      },
      null,
      2,
    )}\n`,
  )
  recordSource(dtmPath, fetchedToday(requests.join(", ")))
  recordSource(sourcePath, fetchedToday(metadataUrl))
  console.log(`Pinned Cesena DTM mosaic: ${raster.length} bytes`)
}

if (import.meta.main) {
  const { positionals } = parseArgs({
    allowPositionals: true,
    options: { region: { type: "string" } },
    strict: true,
  })
  const [stage] = positionals,
    known = stage === undefined || stage === "landuse" || stage === "canopy"
  if (REGION.id !== "cesena" || positionals.length > 1 || !known)
    throw new Error("usage: fetch-rer --region cesena [landuse | canopy]")
  if (stage === undefined) await fetchDtm()
  if (stage !== "canopy") await fetchLandUse()
  if (stage !== "landuse") {
    const tiles = canopyTiles(
      REGION.parts.flatMap((p) => p.rects),
      REGION.bounds,
    )
    const left = await fetchCanopy(tiles, [chmv2], join(ROOT, canopyDir(REGION)))
    if (left > 0) throw new Error(`canopy: ${left} tiles lack pixels CHMv2 should measure`)
  }
}
