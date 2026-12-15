/**
 * Which tree stands where: each tree's kind by the land cover, height and aspect under it
 * (`speciesAt`), the olive groves' olives by their ids, the riparian kinds on the banks of the
 * streams 4 m wide or more (`RIPARIAN`), and the snags among the woods' trees (`SNAGS`), all drawn
 * from the tree's seed (three times its id), so a tree is the same whichever tile or chunk asks.
 *
 * @module render/tree-species
 */
import { type Cover, coverAt } from "../sim/map/cover.ts"
import { heightAt, isWood, OLIVE_TREES, TILE } from "../sim/map/index.ts"
import { derived, type Place, placeAt } from "../sim/map/tiles.ts"
import { hash01 } from "../tools/geometry.ts"

/**
 * The tree kinds: broadleaf (chestnut, hop-hornbeam and alder), oak (the broadleaf's crown, darker
 * in red and green), beech, conifer (the black pine, fir and spruce of the plantations, a cone), pine
 * (maritime and stone pine), olive (the groves', evergreen), and the riparian kinds: poplar (black
 * and white poplar, tall) and willow (white willow, low and wide).
 */
export const KINDS = [
  "broadleaf",
  "oak",
  "beech",
  "conifer",
  "pine",
  "olive",
  "poplar",
  "willow",
] as const
/** A tree kind (`KINDS`). */
export type TreeKind = (typeof KINDS)[number]

/** A tree as it stands: its kind, whether it stands in a wood (its crown's share of its height), and whether it is a snag. */
export interface TreeSite {
  readonly kind: TreeKind
  readonly wood: boolean
  readonly snag: boolean
}

/**
 * The beech's share of the broadleaf woods, logistic in the height (m a.s.l.): half at `mid`,
 * rising over about `width` either side, its belt `north` m lower on a face turned full north.
 * Regione Toscana's forest inventory (IFT, a 400 m grid, read for these constants only) over the 14
 * Lunigiana comuni holds no beech below 400 m, 16% of the forest at 800–1000 m (24% on north faces,
 * 11% on south ones), 55% at 1000–1200 m, 89% at 1200–1400 m and all of it at 1400–1600 m, which
 * these give the built map's woods within 3 points. Its 2,141 forest points in Massa-Carrara round
 * Fivizzano, Casola and Comano alone fit 1115 ± 15 m, 96 ± 6 m and 58 ± 21 m (maximum likelihood).
 */
const BEECH = { mid: 1080, width: 90, north: 80 } as const
/** Conifers among the broadleaf: their share in the plantations' belt (`from`–`to` m) and elsewhere (the IFT round Fivizzano: 6.2% and 3.3% of the forest points). */
const CONIFERS = { belt: 0.06, elsewhere: 0.03, from: 800, to: 1400 } as const
/** Pines: a conifer wood's conifers below `planted` m, and this `share` of the broadleaf below `below` m (the IFT's 10% conifers below 200 m, mostly maritime pine). */
const PINES = { planted: 600, share: 0.1, below: 300 } as const
/** The conifers' share of a mixed wood. */
const MIXED = 0.45
/**
 * Oaks (Turkey and downy oak), as a share of the broadleaf on south and north faces below each
 * height, m: the IFT round Fivizzano, 52% and 28% of its broadleaf points below 400 m, 31% and 12%
 * at 400–800 m, 39% and 15% at 800–1000 m, 38% and 28% at 1000–1200 m (63 and 57 points) and none
 * of its 12 above; the rest is chestnut and hop-hornbeam.
 */
const OAKS = [
  { below: 400, south: 0.52, north: 0.28 },
  { below: 800, south: 0.31, north: 0.12 },
  { below: 1000, south: 0.39, north: 0.15 },
  { below: 1200, south: 0.38, north: 0.28 },
] as const
/**
 * The riparian kinds: a broadleaf or an oak standing within `reach` m of the bank of a stream `wide`
 * m wide or more (or in a river's polygon) is a poplar or a willow, in a wood at `wood.share` and
 * out of one at `open.share`, of which `poplar` are poplars. The shares and splits are the IFT's
 * forest points in the 14 Lunigiana comuni within `reach` of a bank, each point's species weighted
 * by its cover (facts only): 5.0% on the map's broadleaf and mixed woods (3.4% poplar, 1.6% willow,
 * 269 points), 18.1% off them (9.3% and 8.8%, 126 points), where the land cover calls the banks'
 * strips of trees pebble, scrub or meadow; within 18.5–30 m the woods' share halves. `reach` is the
 * most the tiles' 32 m halo allows past the widest bed (13.5 m), so a chunk sees every bank its
 * trees stand by; the riparian stands reach further (half of them past 24 m).
 */
export const RIPARIAN = {
  reach: 18.5,
  wide: 4,
  wood: { share: 0.05, poplar: 0.68 },
  open: { share: 0.181, poplar: 0.51 },
} as const
/**
 * The snags' share of the woods' trees: the standing dead trees' stem volume over the standing
 * trees' in Toscana's tall-tree forest, 11.7 m³/ha of 11.7 + 150.3 (INFC2015, Arma dei Carabinieri
 * CUFA & CREA Foreste e Legno, Tab. 1.3.1 and 2.2.1; facts only). By count the dead are 13.8% (211
 * of 1,532.8 stems/ha, Tab. 1.1.1 and 2.1.1), but most are thin, suppressed stems: the volume share
 * stands for the canopy's trees.
 */
const SNAGS = 0.072

/**
 * The species of a tree on land cover `cover` at height `z` (m a.s.l.), on ground facing
 * `northness` (−1 south … 1 north, 0 flat), drawn by `h` in [0, 1): out of the woods, a bank's
 * broadleaf; in a conifer wood, a conifer (a pine below `PINES.planted`); in a mixed one, a conifer
 * as `MIXED` says; else a beech as `BEECH` says, a conifer as `CONIFERS` says, a pine low down as
 * `PINES` says, an oak as `OAKS` says (most on low south faces), and a broadleaf.
 */
export const speciesAt = (cover: Cover, z: number, northness: number, h: number): TreeKind => {
  if (!isWood(cover)) return "broadleaf"
  const needles = z < PINES.planted ? "pine" : "conifer"
  if (cover === "conifer") return needles
  // Each test takes share `p` of what `u` still spans, else stretches the rest back over [0, 1).
  let u = h
  if (cover === "mixed") {
    if (u < MIXED) return needles
    u = rest(u, MIXED)
  }
  const beech =
    1 / (1 + Math.exp(-(z - BEECH.mid + BEECH.north * Math.max(0, northness)) / BEECH.width))
  if (u < beech) return "beech"
  u = rest(u, beech)
  const conifers = z >= CONIFERS.from && z < CONIFERS.to ? CONIFERS.belt : CONIFERS.elsewhere
  if (u < conifers) return "conifer"
  u = rest(u, conifers)
  if (z < PINES.below) {
    if (u < PINES.share) return "pine"
    u = rest(u, PINES.share)
  }
  const oaks = OAKS.find(({ below }) => z < below)
  return oaks !== undefined && u < (northness < 0 ? oaks.south : oaks.north) ? "oak" : "broadleaf"
}

/** A draw `u` in [0, 1) that missed share `p`, stretched back over [0, 1). */
const rest = (u: number, p: number): number => (u - p) / (1 - p)

/**
 * The kind a tree of `kind` on a bank (`RIPARIAN`), in a wood or not, is, drawn by `u` in [0, 1): a
 * broadleaf's or an oak's place a poplar or a willow may take.
 */
export const riparianOf = (kind: TreeKind, u: number, wood: boolean): TreeKind => {
  const { share, poplar } = wood ? RIPARIAN.wood : RIPARIAN.open
  if ((kind !== "broadleaf" && kind !== "oak") || u >= share) return kind
  return u < share * poplar ? "poplar" : "willow"
}

/** The side of the bank index's cells, m. */
const CELL = 64

/**
 * Items by the cells their boxes reach, in two typed arrays (a Map of lists held thousands of lists
 * a place): cell (cx, cy)'s run from `starts[k]` to `starts[k + 1]` in `items`, in the order they
 * went in, k = (cy − y0) · nx + cx − x0 for the cells they fill.
 */
interface Cells {
  readonly x0: number
  readonly y0: number
  readonly nx: number
  readonly ny: number
  readonly starts: Int32Array
  readonly items: Int32Array
}

/** No items. */
const NONE = new Int32Array()

/** The cells of items whose cell boxes are `boxes` (cx0, cy0, cx1, cy1 each; none when cx0 > cx1). */
const cellsOf = (boxes: Int32Array): Cells => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (let b = 0; b < boxes.length; b += 4)
    if (boxes[b]! <= boxes[b + 2]!) {
      x0 = Math.min(x0, boxes[b]!)
      y0 = Math.min(y0, boxes[b + 1]!)
      x1 = Math.max(x1, boxes[b + 2]!)
      y1 = Math.max(y1, boxes[b + 3]!)
    }
  if (x0 > x1) return { x0: 0, y0: 0, nx: 0, ny: 0, starts: new Int32Array(1), items: NONE }
  const nx = x1 - x0 + 1,
    ny = y1 - y0 + 1,
    starts = new Int32Array(nx * ny + 1)
  const each = (put: (k: number, item: number) => void) => {
    for (let b = 0; b < boxes.length; b += 4)
      for (let cy = boxes[b + 1]!; cy <= boxes[b + 3]!; cy++)
        for (let cx = boxes[b]!; cx <= boxes[b + 2]!; cx++) put((cy - y0) * nx + cx - x0, b / 4)
  }
  each((k) => starts[k + 1]!++)
  for (let k = 0; k < nx * ny; k++) starts[k + 1]! += starts[k]!
  const items = new Int32Array(starts[nx * ny]!),
    next = starts.slice(0, -1)
  each((k, item) => (items[next[k]!++] = item))
  return { x0, y0, nx, ny, starts, items }
}

/** The items of cell (cx, cy), in the order they went in. */
const itemsAt = ({ x0, y0, nx, ny, starts, items }: Cells, cx: number, cy: number): Int32Array => {
  const i = cx - x0,
    j = cy - y0
  return i < 0 || j < 0 || i >= nx || j >= ny
    ? NONE
    : items.subarray(starts[j * nx + i], starts[j * nx + i + 1])
}

/**
 * A place's banks, indexed: the streams' centrelines and the river polygons' rings as the place
 * holds them (not copied); each line's half (the water's half-width past which its bank lies, 0 a
 * ring's) and area (−1 a stream's); their segments, each its line and its first point's offset in
 * it (its second point the next, a ring's last back to its first); the segments by the cells within
 * `RIPARIAN.reach` of them, and the rings' by the rows of cells they cross (the cells of column 0).
 */
interface Banks {
  readonly lines: ReadonlyArray<ReadonlyArray<number>>
  readonly halves: Float64Array
  readonly areas: Int32Array
  readonly segments: Int32Array
  readonly cells: Cells
  readonly rows: Cells
}

/** Segment `s`'s ends (ax, ay, bx, by), in `END` (overwritten by the next call). */
const END = new Float64Array(4)
const endsOf = ({ lines, segments }: Pick<Banks, "lines" | "segments">, s: number) => {
  const line = lines[segments[2 * s]!]!,
    k = segments[2 * s + 1]!,
    next = (k + 2) % line.length
  END[0] = line[k]!
  END[1] = line[k + 1]!
  END[2] = line[next]!
  END[3] = line[next + 1]!
  return END
}

const banksOf = derived((place: Place): Banks => {
  const lines: Array<ReadonlyArray<number>> = [],
    halves: Array<number> = [],
    areas: Array<number> = [],
    starts: Array<number> = []
  for (const water of place.vectors.water.items) {
    if (water.w < RIPARIAN.wide) continue
    for (let k = 0; k + 3 < water.pts.length; k += 2) starts.push(lines.length, k)
    lines.push(water.pts)
    halves.push(Math.max(water.w / 2, water.bed))
    areas.push(-1)
  }
  place.vectors.areas.items.forEach((area, a) => {
    if (area.kind !== "river") return
    for (const ring of area.rings) {
      for (let k = 0; k < ring.length; k += 2) starts.push(lines.length, k)
      lines.push(ring)
      halves.push(0)
      areas.push(a)
    }
  })
  const segments = Int32Array.from(starts),
    count = segments.length / 2,
    near = new Int32Array(4 * count),
    across = new Int32Array(4 * count)
  for (let s = 0; s < count; s++) {
    const end = endsOf({ lines, segments }, s),
      line = segments[2 * s]!,
      out = halves[line]! + RIPARIAN.reach,
      low = Math.min(end[1]!, end[3]!),
      high = Math.max(end[1]!, end[3]!)
    near.set(
      [
        Math.floor((Math.min(end[0]!, end[2]!) - out) / CELL),
        Math.floor((low - out) / CELL),
        Math.floor((Math.max(end[0]!, end[2]!) + out) / CELL),
        Math.floor((high + out) / CELL),
      ],
      4 * s,
    )
    across.set(
      areas[line]! >= 0 ? [0, Math.floor(low / CELL), 0, Math.floor(high / CELL)] : [1, 0, 0, 0],
      4 * s,
    )
  }
  return {
    lines,
    halves: Float64Array.from(halves),
    areas: Int32Array.from(areas),
    segments,
    cells: cellsOf(near),
    rows: cellsOf(across),
  }
})

const toSegment = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax,
    dy = by - ay,
    length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length))
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}

/**
 * Whether (x, y) stands on a bank: within `RIPARIAN.reach` of the bank of a stream
 * `RIPARIAN.wide` m wide or more (its water's half-width, or its gravel bed's, from its centreline),
 * or of a river polygon's edge, or inside one. The point's tile holds every water within `HALO` of
 * it, so the reach and the widest bed fit in it (trees.map-test.ts).
 */
export const onBank = (x: number, y: number, place: Place = placeAt(x, y)): boolean => {
  const banks = banksOf(place),
    { halves, areas, segments } = banks
  for (const s of itemsAt(banks.cells, Math.floor(x / CELL), Math.floor(y / CELL))) {
    const end = endsOf(banks, s)
    const off = toSegment(x, y, end[0]!, end[1]!, end[2]!, end[3]!)
    if (off - halves[segments[2 * s]!]! <= RIPARIAN.reach) return true
  }
  const inside = new Set<number>()
  for (const s of itemsAt(banks.rows, 0, Math.floor(y / CELL))) {
    const end = endsOf(banks, s),
      ay = end[1]!,
      by = end[3]!
    if (ay > y === by > y) continue
    if (x < end[0]! + ((y - ay) * (end[2]! - end[0]!)) / (by - ay)) {
      const a = areas[segments[2 * s]!]!
      if (inside.has(a)) inside.delete(a)
      else inside.add(a)
    }
  }
  return inside.size > 0
}

/** The side of the squares the ground's aspect is measured on, m: a hillside's, not a bump's; it divides TILE. */
const SLOPE = 20
/** Squares a tile side. */
const SLOPES = TILE / SLOPE
/** Slopes gentler than this (rise over run) face their way in proportion: flat ground faces no way. */
const FLAT = 0.1

/** Where corner `k` of a tile side's squares lies, from the side's start `at`: the last a hair inside the tile, so the tile alone is read. */
const along = (k: number, at: number): number => (k === SLOPES ? at + TILE - 1e-3 : at + k * SLOPE)
/** The ground's height (`heightAt`) at corner (a, b) of tile (i, j)'s squares. */
export const cornerHeight = (i: number, j: number, a: number, b: number): number =>
  heightAt(along(a, TILE * i), along(b, TILE * j))

/**
 * The tree at (x, y), whole metres, drawn from `seed` (its own: 3 × its id): an olive for an olive
 * grove's (its id from OLIVE_TREES), else its species (`speciesAt`) on the land cover under it, at
 * its height and aspect on its tile's `SLOPE` m square, whose corners' heights `height` gives as
 * `cornerHeight` does (the tree's tile must be in memory), a poplar or a willow in a broadleaf's
 * place on a bank (`riparianOf`), and in a wood a snag at `SNAGS`. The northness is the share of the
 * square's slope that falls to the north (`FLAT`).
 */
export const siteAt = (
  x: number,
  y: number,
  seed: number,
  height: (i: number, j: number, a: number, b: number) => number = cornerHeight,
): TreeSite => {
  if (seed >= 3 * OLIVE_TREES) return { kind: "olive", wood: false, snag: false }
  const i = Math.floor(x / TILE),
    j = Math.floor(y / TILE),
    fx = (x - TILE * i) / SLOPE,
    fy = (y - TILE * j) / SLOPE
  const a = Math.min(SLOPES - 1, Math.floor(fx)),
    b = Math.min(SLOPES - 1, Math.floor(fy))
  const sw = height(i, j, a, b),
    se = height(i, j, a + 1, b),
    nw = height(i, j, a, b + 1),
    ne = height(i, j, a + 1, b + 1)
  const east = (se + ne - sw - nw) / (2 * SLOPE),
    north = (nw + ne - sw - se) / (2 * SLOPE)
  const tx = fx - a,
    south = sw + (se - sw) * tx,
    z = south + (nw + (ne - nw) * tx - south) * (fy - b)
  const northness = -north / Math.max(FLAT, Math.sqrt(east * east + north * north))
  const cover = coverAt(x, y),
    wood = isWood(cover)
  const kind = speciesAt(cover, z, northness, hash01(seed, 11))
  return {
    kind:
      (kind === "broadleaf" || kind === "oak") && onBank(x, y)
        ? riparianOf(kind, hash01(seed, 19), wood)
        : kind,
    wood,
    snag: wood && hash01(seed, 23) < SNAGS,
  }
}
