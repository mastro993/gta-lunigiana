/**
 * Land cover of every 4 m terrain cell: map areas rasterised with a scanline even-odd fill
 * (`fillPolygon`), meadow where nothing covers a cell, paving where a house fronts a road, a grass
 * headland where a field meets one, and pebble beds along rivers and streams outside the water
 * areas. The build rasterises each tile's cells (`coverBlocks`, the cells a raster of the whole map
 * gives there) as it cuts the tiles (src/tools/tile-map.ts); `./cover.ts` reads them there. Imports
 * no map, so the build can use it before the map exists.
 *
 * @module map/raster
 */
import { fillPolygon, type PixelBlock, segDist2 } from "../collide.ts"
import type { Area, AreaKind, Building, MonzoneMap, Road, Water } from "./index.ts"
import { anchorOf, isWaterArea, isWood, WOODS } from "./kinds.ts"

/** Cover kinds: meadow by default and the map's area kinds (a river's gravel bed is `pebble`, a beach `sand`). */
export type Cover = "meadow" | AreaKind
/**
 * Every cover, by the value stored in the tiles: new kinds go at the end, so a cover keeps its byte
 * and `pnpm map-diff` sees only the cells that changed.
 */
const COVERS = [
  "meadow",
  "forest",
  "grassland",
  "scrub",
  "sparse",
  "scree",
  "rock",
  "quarry",
  "residential",
  "farmland",
  "farmyard",
  "vineyard",
  "park",
  "school",
  "cemetery",
  "pitch",
  "parking",
  "industrial",
  "paved",
  "platform",
  "ruins",
  "pebble",
  "river",
  "lake",
  "conifer",
  "mixed",
  "olive",
  "sea",
  "sand",
  "piste",
] as const satisfies ReadonlyArray<Cover>

/** Open, unpaved land, its fields and groves: a farm stands on it. Paved and residential cover are the villages. */
export const OPEN_COVERS: ReadonlySet<string> = new Set<Cover>([
  "meadow",
  "grassland",
  "piste",
  "farmland",
  "farmyard",
  "vineyard",
  "olive",
])

const coverIndex = new Map<string, number>(COVERS.map((c, i) => [c, i]))
/** The water areas' covers, by value: a river line's pebble bed paints over none of them. */
const WATER_COVERS: ReadonlySet<number> = new Set(
  COVERS.flatMap((c, v) => (isWaterArea(c) ? [v] : [])),
)
/**
 * The covers in fill order, later kinds drawing over earlier ones: the woods first, broadleaf then
 * the UCS's conifer and mixed woods over it (they refine OSM's), then a ski piste's cut, which
 * clears the woods alone (a piste band over a road, a house or a field leaves them theirs), then
 * every other cover, so a wood holds only ground no other area claims; the vineyards and the olive groves after the open covers,
 * the fields and the residential land (the land cover's olive groves and vineyards are on the 2023
 * orthophoto where OSM draws its woods, grassland, fields or houses over them), and a farmyard over
 * them (a farm's yard, smaller than the land cover's half hectare), then the parks, squares and the
 * like; a beach's sand over the open ground but under the rock and all after it (a beach's outline
 * drawn over a groyne, a breakwater, a rocky shore, a promenade or a car park leaves them theirs:
 * OSM's and Spiagge's beaches held 125 cells of the coast's groynes and breakwaters), then the
 * rivers and lakes and a river's gravel bars over them, and the sea last, over every beach that
 * reaches into it, so the shore drawn is OSM's coastline as the build leads it round the beaches
 * (`aroundBeaches` in src/tools/beach-coast.ts).
 */
const FILL: ReadonlyArray<Cover> = [
  "meadow",
  ...WOODS,
  "piste",
  ...COVERS.filter(
    (c) =>
      c !== "meadow" &&
      c !== "piste" &&
      c !== "olive" &&
      !isWood(c) &&
      !isWaterArea(c) &&
      c !== "pebble" &&
      c !== "sand",
  ).flatMap((c) =>
    c === "farmyard"
      ? []
      : c === "vineyard"
        ? [c, "olive" as const, "farmyard" as const]
        : c === "rock"
          ? ["sand" as const, c]
          : [c],
  ),
  "river",
  "lake",
  "pebble",
  "sea",
]
const ranks = new Map<string, number>(FILL.map((c, i) => [c, i]))
/** Where an area of `kind` comes in `FILL`, the order areas are filled in (0 for a kind no cover has); the HUD's maps paint in it too (src/render/map-style.ts). */
export const fillRank = (kind: string): number => ranks.get(kind) ?? 0

/** Metres from a road's or a path's edge a field's rows stop at: its headland, left to grass, so a dirt track shows beside them. */
const HEADLAND = 3

/** Metres from a wall and from a road's edge within which open ground is paved: house fronts, sidewalks, alleys. */
const FRONT = 3

/**
 * Calls `visit` with each cell of `block` whose centre is within `reach` of segment a-b, by its index
 * in the block; the cells measured from the region's anchor (`anchorOf`).
 */
const cellsNear = (
  heightmap: MonzoneMap["heightmap"],
  block: PixelBlock,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  reach: number,
  visit: (k: number) => void,
) => {
  const { cell, x0, y0 } = heightmap,
    anchor = anchorOf(heightmap)
  const col = (x: number) => Math.floor((x - anchor.x) / cell) + anchor.i,
    row = (y: number) => Math.floor((y - anchor.y) / cell) + anchor.j
  const i0 = Math.max(block.c0, col(Math.min(ax, bx) - reach)),
    i1 = Math.min(block.c0 + block.cols - 1, col(Math.max(ax, bx) + reach))
  const j0 = Math.max(block.r0, row(Math.min(ay, by) - reach)),
    j1 = Math.min(block.r0 + block.rows - 1, row(Math.max(ay, by) + reach))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      if (
        segDist2(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, ax, ay, bx, by).d2 <=
        reach * reach
      )
        visit((j - block.r0) * block.cols + i - block.c0)
    }
}

/** `cellsNear` of every segment of the flat line `pts`. */
const cellsAlong = (
  heightmap: MonzoneMap["heightmap"],
  block: PixelBlock,
  pts: ReadonlyArray<number>,
  reach: number,
  visit: (k: number) => void,
) => {
  for (let k = 0; k + 3 < pts.length; k += 2)
    cellsNear(heightmap, block, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!, reach, visit)
}

/** Extra pebble bed beyond the water's half-width, by water width (m); narrow streams get none. */
const bankOf = (w: number): number => (w >= 12 ? 5 : w >= 8 ? 3 : w >= 4 ? 1.5 : 0)

/** What the cover is rasterised from. */
interface CoverSource {
  readonly heightmap: MonzoneMap["heightmap"]
  readonly areas: ReadonlyArray<Area>
  readonly water: ReadonlyArray<Omit<Water, "floor">>
  readonly roads: ReadonlyArray<Road>
  readonly buildings: ReadonlyArray<Building>
}

/**
 * The cover of `map`'s terrain cells, a block at a time: the cells of `part`, a block of the
 * heightmap's `(cols − 1) × (rows − 1)` cells, row-major with row 0 = south.
 * The woods are filled first (`FILL`), so every other area and the river beds draw over them, and
 * a block's cells come out as in the whole raster. The areas are sorted and boxed once, and each block fills only
 * those whose box comes within a cell of it, and reads only the lines and walls whose box comes in reach of it
 * (the build asks for every tile, and a scan of every area's rows and of every segment for each tile grew with
 * the square of the map).
 */
export const coverBlocks = (map: CoverSource): ((part: PixelBlock) => Uint8Array) => {
  const ordered = [...map.areas]
    .sort((a, b) => fillRank(a.kind) - fillRank(b.kind))
    .flatMap(({ kind, rings }) => {
      const cover = coverIndex.get(kind)
      if (cover === undefined) return []
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity
      for (const ring of rings)
        for (let k = 0; k < ring.length; k += 2) {
          minX = Math.min(minX, ring[k]!)
          maxX = Math.max(maxX, ring[k]!)
          minY = Math.min(minY, ring[k + 1]!)
          maxY = Math.max(maxY, ring[k + 1]!)
        }
      return [{ cover, rings, minX, minY, maxX, maxY }]
    })
  const boxes = {
    roads: boxesOf(map.roads.map((r) => r.pts)),
    buildings: boxesOf(map.buildings.map((b) => b.outer)),
    water: boxesOf(map.water.map((w) => w.pts)),
  }
  return (part) => paint(map, ordered, boxes, part)
}

/** The box of each flat line or ring of `lines`, flat (minX, minY, maxX, maxY). */
const boxesOf = (lines: ReadonlyArray<ReadonlyArray<number>>): Float64Array => {
  const out = new Float64Array(4 * lines.length)
  lines.forEach((pts, n) => {
    const box = [Infinity, Infinity, -Infinity, -Infinity]
    for (let k = 0; k < pts.length; k += 2) {
      box[0] = Math.min(box[0]!, pts[k]!)
      box[1] = Math.min(box[1]!, pts[k + 1]!)
      box[2] = Math.max(box[2]!, pts[k]!)
      box[3] = Math.max(box[3]!, pts[k + 1]!)
    }
    out.set(box, 4 * n)
  })
  return out
}

/** One block of the cover: the areas `ordered` whose box meets it filled in turn, then the paving, the fields' headlands and the river beds. */
const paint = (
  map: CoverSource,
  ordered: ReadonlyArray<{
    readonly cover: number
    readonly rings: ReadonlyArray<ReadonlyArray<number>>
    readonly minX: number
    readonly minY: number
    readonly maxX: number
    readonly maxY: number
  }>,
  boxes: Readonly<Record<"roads" | "buildings" | "water", Float64Array>>,
  block: PixelBlock,
): Uint8Array => {
  const { cell, x0, y0 } = map.heightmap,
    anchor = anchorOf(map.heightmap)
  const out = new Uint8Array(block.cols * block.rows)
  // The scanline measures each crossing from the anchor, so a crossing a few ulps off a cell's centre
  // falls the same side of it on any box round the anchor: the same block, counted from there.
  const fromAnchor = { ...block, c0: block.c0 - anchor.i, r0: block.r0 - anchor.j }
  // A pixel is filled only where its centre lies in the area's box: a cell's margin on each side.
  const bx0 = x0 + (block.c0 - 1) * cell,
    bx1 = x0 + (block.c0 + block.cols + 1) * cell,
    by0 = y0 + (block.r0 - 1) * cell,
    by1 = y0 + (block.r0 + block.rows + 1) * cell
  for (const { cover, rings, minX, minY, maxX, maxY } of ordered)
    if (maxX >= bx0 && minX <= bx1 && maxY >= by0 && minY <= by1)
      fillPolygon(rings, anchor.x, anchor.y, cell, fromAnchor, (k) => (out[k] = cover))
  /** Whether line `n` of `of`, `reach` m to either side, may touch a cell of the block (a cell's margin past it). */
  const near = (of: Float64Array, n: number, reach: number): boolean =>
    of[4 * n]! <= bx1 + reach &&
    of[4 * n + 1]! <= by1 + reach &&
    of[4 * n + 2]! >= bx0 - reach &&
    of[4 * n + 3]! >= by0 - reach
  // Open ground (meadow, residential grass) both near a wall and near a road edge.
  const fronting = new Uint8Array(block.cols * block.rows),
    open = new Set([coverIndex.get("meadow"), coverIndex.get("residential")]),
    paved = coverIndex.get("paved")!
  // By index: `entries()` made a tuple a feature, and every block asks them all.
  for (let q = 0; q < map.buildings.length; q++)
    if (near(boxes.buildings, q, FRONT)) {
      const { outer } = map.buildings[q]!
      cellsAlong(map.heightmap, block, [...outer, outer[0]!, outer[1]!], FRONT, (c) => {
        fronting[c] = 1
      })
    }
  for (let q = 0; q < map.roads.length; q++) {
    const r = map.roads[q]!,
      reach = r.w / 2 + FRONT
    if (r.tunnel === true || !near(boxes.roads, q, reach)) continue
    cellsAlong(map.heightmap, block, r.pts, reach, (c) => {
      if (fronting[c] === 1 && open.has(out[c])) out[c] = paved
    })
  }
  // The headlands the fields leave along the roads and the paths on their ground.
  const meadow = coverIndex.get("meadow")!,
    rows = new Set([coverIndex.get("farmland"), coverIndex.get("vineyard")])
  for (let q = 0; q < map.roads.length; q++) {
    const r = map.roads[q]!,
      reach = r.w / 2 + HEADLAND
    if (r.tunnel === true || r.bridge === true || !near(boxes.roads, q, reach)) continue
    cellsAlong(map.heightmap, block, r.pts, reach, (c) => {
      if (rows.has(out[c])) out[c] = meadow
    })
  }
  // The beds along the water lines, but not over a water area, whose own polygon is its bed.
  const pebble = coverIndex.get("pebble")!
  for (let q = 0; q < map.water.length; q++) {
    const w = map.water[q]!,
      reach = w.w / 2 + bankOf(w.w)
    if (reach <= w.w / 2 || !near(boxes.water, q, reach)) continue
    cellsAlong(map.heightmap, block, w.pts, reach, (c) => {
      if (!WATER_COVERS.has(out[c]!)) out[c] = pebble
    })
  }
  return out
}

/** The cover name of a raster value. */
export const coverName = (value: number): Cover => COVERS[value] ?? "meadow"
