/**
 * Lunigiana's global map edited before the map module decodes it: maps the build does not make from
 * Lunigiana's parts, such as lucido alone cut into an L (`notchMap`, issue #7). A test calls one of
 * these first and imports every map module after it (`await import`), or picks the L by importing
 * `./use-notch.ts` on its first line.
 */

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { gzipSync } from "node:zlib"

import { placement } from "../../../tools/placement.ts"
import { partOf } from "../../../tools/region.ts"
import { buildingCentre } from "../building-centre.ts"
import { decodeMap, encodeMap } from "../format/global-file.ts"
import { decodeTile, relineTile, type TileVectors } from "../format/tile-file.ts"
import type { FarmEntry, Lamp, MonzoneMap } from "../index.ts"
import { tileKey, tileRange } from "../kinds.ts"
import { MAP_URL, provideMap, readMapFile } from "../source.ts"

/**
 * Hands over Lunigiana's global map with its keys set to what `edit` makes of it (in place, so the
 * key order stays), encoded again, before the map module decodes it; its tiles are read from disk as
 * Lunigiana's.
 */
export const editMap = (edit: (map: MonzoneMap) => Partial<MonzoneMap>): void => {
  const map = decodeMap(readMapFile(MAP_URL))
  provideMap(encodeMap({ ...map, ...edit(map) }).file, MAP_URL)
}

/** Lucido's rectangle, the region's first part: the box `notchMap` cuts the map to. */
const [MIN_X, MIN_Y, MAX_X, MAX_Y] = partOf("lucido").rects[0]!

/** The L the notch leaves in lucido's rectangle: counter-clockwise from its south-west corner. */
export const L: ReadonlyArray<number> = [
  MIN_X,
  MIN_Y,
  MAX_X,
  MIN_Y,
  MAX_X,
  0,
  2000,
  0,
  2000,
  MAX_Y,
  MIN_X,
  MAX_Y,
]

/** The listed tiles round the notch: those a lookup in its corner tiles reads. */
export const AROUND: ReadonlyArray<string> = ["0_-1", "1_-1", "2_-1", "0_0", "0_1"]

/** The version of the directory `rehomed` makes: a directory of another version is not reused. */
const REHOME = 2

/**
 * Where the notch map's tiles go for the map of `hash` whose tiles are in `tiles`: a directory of
 * the temp folder for each checkout, as it links to that checkout's tiles, and another checkout with
 * the same map would find the links dead once this one is deleted.
 */
export const notchRoot = (hash: string, tiles: URL): string => {
  const checkout = createHash("sha256").update(tiles.pathname).digest("hex").slice(0, 16)
  return join(tmpdir(), `gta-notch-${REHOME}-${hash}-${checkout}`)
}

/**
 * The directory of the notch map's tiles: links to Lunigiana's own for every listed tile
 * that gains nothing, and for each that does, a copy with the farms of the notch's tiles whose centre
 * is nearest it, each with its building in the tile's vectors, as the cut (`cutMap`) places them. A
 * directory is made once per build and checkout (`notchRoot`), beside the others in the temp folder.
 */
const rehomed = (map: MonzoneMap, listed: MonzoneMap["tiles"], notch: MonzoneMap["tiles"]): URL => {
  const at = pathToFileURL(MAP_URL.pathname.replace(/monzone\.bin$/, "monzone/")),
    root = notchRoot(map.hash, at),
    home = join(root, "monzone.bin")
  if (existsSync(join(root, "done"))) return pathToFileURL(home)
  const make = `${root}.${process.pid}`
  rmSync(make, { recursive: true, force: true })
  mkdirSync(join(make, "monzone"), { recursive: true })
  const where = placement(map.bounds, listed, map.heightmap.cell),
    keyOf = (slot: number) =>
      tileKey(
        where.range.i0 + (slot % (where.range.i1 - where.range.i0 + 1)),
        where.range.j0 + Math.floor(slot / (where.range.i1 - where.range.i0 + 1)),
      )
  const gained = new Map<
    string,
    { farms: Array<FarmEntry>; buildings: Array<number>; lamps: Array<[number, Lamp]> }
  >()
  const mineOf = (key: string) => {
    let mine = gained.get(key)
    if (mine === undefined) gained.set(key, (mine = { farms: [], buildings: [], lamps: [] }))
    return mine
  }
  const vectorsOf = new Map<number, TileVectors["buildings"]["items"][number]>()
  for (const { i, j } of notch) {
    const tile = decodeTile(readMapFile(new URL(`${tileKey(i, j)}.bin`, at)))
    const { ids, items } = tile.vectors.buildings
    for (const farm of tile.farms) {
      const k = ids.indexOf(farm.building),
        centre = buildingCentre(items[k]!),
        mine = mineOf(keyOf(where.slotAt(centre.x, centre.y)))
      mine.farms.push(farm)
      mine.buildings.push(farm.building)
      vectorsOf.set(farm.building, items[k]!)
    }
    tile.lamps.ids.forEach((id, k) => {
      const lamp = tile.lamps.items[k]!
      mineOf(keyOf(where.slotAt(lamp.x, lamp.y))).lamps.push([id, lamp])
    })
  }
  for (const { i, j } of listed) {
    const key = tileKey(i, j),
      file = new URL(`${key}.bin`, at),
      out = join(make, "monzone", `${key}.bin`),
      mine = gained.get(key)
    if (mine === undefined) symlinkSync(file.pathname, out)
    else {
      const tile = decodeTile(readMapFile(file)),
        byId = new Map(
          tile.vectors.buildings.ids.map((id, k) => [id, tile.vectors.buildings.items[k]!]),
        )
      for (const id of mine.buildings) byId.set(id, vectorsOf.get(id)!)
      const ids = [...byId.keys()].sort((a, b) => a - b)
      const farms = new Map(tile.farms.map((f) => [f.building, f]))
      for (const f of mine.farms) farms.set(f.building, f)
      writeFileSync(
        out,
        gzipSync(
          relineTile(readMapFile(file), {
            vectors: { ...tile.vectors, buildings: { ids, items: ids.map((id) => byId.get(id)!) } },
            farms: [...farms.values()].sort((a, b) => a.building - b.building),
            lamps: {
              ids: [...tile.lamps.ids, ...mine.lamps.map(([id]) => id)].sort((a, b) => a - b),
              items: [
                ...new Map([
                  ...tile.lamps.ids.map((id, k) => [id, tile.lamps.items[k]!] as const),
                  ...mine.lamps,
                ]),
              ]
                .sort(([a], [b]) => a - b)
                .map(([, lamp]) => lamp),
            },
          }),
        ),
      )
    }
  }
  writeFileSync(join(make, "done"), "")
  try {
    renameSync(make, root)
  } catch (error) {
    rmSync(make, { recursive: true, force: true })
    // another process made it first, or it did not get made
    if (!existsSync(join(root, "done"))) throw error
  }
  return pathToFileURL(home)
}

/**
 * Lunigiana cut to lucido's rectangle (its bounds, heightmap and tiles, the anchor kept), with its
 * tiles north-east of (2000, 0) off the list (x 2000 … 6000, y 0 … 4000; the bounds stop at 4900,
 * 3900) and the `L` round the rest its outline: a map whose listed tiles do not fill the box round
 * them, as a region of parts in an L gives, with its notch in the same place however the region
 * grows. Every runtime user of the map's tiles and play area must answer there, reading only
 * listed tiles. The parked spots in the notch go too, as the build leaves none there (a car is
 * settled on the ground where it parks, which the notch has not), and each farm and lamp of the
 * notch's tiles goes into the listed tile round it nearest its point, a farm with its building, as
 * the cut puts them (`rehomed`).
 */
export const notchMap = (): void => {
  const map = decodeMap(readMapFile(MAP_URL)),
    { ax, ay, ...hm } = map.heightmap,
    anchor = { ax: ax ?? hm.x0, ay: ay ?? hm.y0 },
    { i0, i1, j0, j1 } = tileRange({ minX: MIN_X, minY: MIN_Y, maxX: MAX_X, maxY: MAX_Y })
  const inBox = ({ i, j }: MonzoneMap["tiles"][number]) => i >= i0 && i <= i1 && j >= j0 && j <= j1,
    notch = ({ i, j }: MonzoneMap["tiles"][number]) => i >= 1 && j >= 0
  const bounds = { minX: MIN_X, minY: MIN_Y, maxX: MAX_X, maxY: MAX_Y },
    heightmap = {
      ...hm,
      x0: MIN_X,
      y0: MIN_Y,
      cols: (MAX_X - MIN_X) / hm.cell + 1,
      rows: (MAX_Y - MIN_Y) / hm.cell + 1,
      // named only where it is not the first node, as the build writes it
      ...(anchor.ax === MIN_X && anchor.ay === MIN_Y ? {} : anchor),
    },
    tiles = map.tiles.filter((t) => inBox(t) && !notch(t))
  const home = rehomed(
    { ...map, bounds, heightmap },
    tiles,
    map.tiles.filter((t) => inBox(t) && notch(t)),
  )
  provideMap(
    encodeMap({
      ...map,
      bounds,
      heightmap,
      tiles,
      outline: [L],
      spawns: {
        ...map.spawns,
        parked: map.spawns.parked.filter(({ x, y }) => x < 2000 || y < 0),
      },
    }).file,
    home,
  )
}
