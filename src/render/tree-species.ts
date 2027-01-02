/**
 * Which tree stands where: each tree's kind by the forest type mapped under it, where Liguria maps
 * one (render/forest-kinds), elsewhere by the land cover, height and aspect (`speciesAt`) and the
 * riparian kinds on the banks of the streams 4 m wide or more (`RIPARIAN`), on Cesena's map at its
 * own shares (render/cesena-kinds), the olive groves' olives
 * by their ids, the snags among the woods' trees (`SNAGS`), and the site
 * shapes its ground and its neighbours give it (render/tree-shape), all drawn from the tree's seed
 * (three times its id) and the map, so a tree is the same whichever tile or chunk asks.
 *
 * @module render/tree-species
 */
import { type Cover, coverAt, forestTypeAt } from "../sim/map/cover.ts"
import {
  type Area,
  heightAt,
  isWood,
  MAP,
  OLIVE_TREES,
  TILE,
  type Water,
} from "../sim/map/index.ts"
import { MIXED } from "../sim/map/kinds.ts"
import { derived, type Place, placeAt, placeRegion, type Region } from "../sim/map/tiles.ts"
import { ASPECT, DRAW } from "../sim/sky/leaves.ts"
import { hash01 } from "../tools/geometry.ts"
import { cesenaBankKind, cesenaKind } from "./cesena-kinds.ts"
import { kindIn } from "./forest-kinds.ts"
import { edgeAround, flatOf, groundLean } from "./tree-shape.ts"

/**
 * The tree kinds: chestnut (which flowers in June); broadleaf (the rest of the broad-leaved trees no
 * other kind names: ash, cherry, maple, hazel and the like, drawn as the chestnut); oak (the
 * deciduous oaks), hornbeam (the hop-hornbeam), alder (black and grey alder) and robinia (which
 * flowers in May), each on the chestnut's crown in its own colours; holm (the holm oak: the
 * chestnut's crown, evergreen and dark), beech, conifer (the black pine, fir and spruce of the
 * plantations, a cone), pine (maritime and stone pine), olive (the groves', evergreen), and the
 * riparian kinds: poplar (black and white poplar, tall) and willow (white willow, low and wide).
 */
export const KINDS = [
  "chestnut",
  "broadleaf",
  "oak",
  "hornbeam",
  "alder",
  "robinia",
  "holm",
  "beech",
  "conifer",
  "pine",
  "olive",
  "poplar",
  "willow",
] as const
/** A tree kind (`KINDS`). */
export type TreeKind = (typeof KINDS)[number]

/**
 * How far a drought reaches up, m a.s.l.: a crown is as low as it can be at `full` and under, out of
 * its reach at `none` and over, the valley floors' summer heat (a design value).
 */
const LOW = { full: 200, none: 1000 } as const
/** The north part of a face's normal at which it faces the summer sun fully: a 30° slope turned due south (a design value). */
const SOUTH = -0.5
/** The share of a drought a tree in a wood shows on level ground or a north face; on a south face or alone it shows all of it (a design value). */
const SHELTERED = 1 / 3
/**
 * How much of a drought the tree of `kind` shows, 0 to 1, its ground at `z` m a.s.l. facing `north`
 * (`TreeSite.north`), standing in a wood or alone: the lower the more (`LOW`), and out of a wood or
 * on a south face all of it, in a wood elsewhere `SHELTERED`. An olive or a holm oak, made for dry
 * summers, shows `SHELTERED` wherever it stands; a poplar or a willow drinks from its stream or the
 * valley floor's ground water: none, the few Cesena has on the hills and in the towns too (an
 * approximation).
 */
export const exposureOf = (z: number, north: number, kind: TreeKind, wood: boolean): number => {
  if (kind === "poplar" || kind === "willow") return 0
  const low = Math.min(1, Math.max(0, (LOW.none - z) / (LOW.none - LOW.full)))
  if (kind === "olive" || kind === "holm") return low * SHELTERED
  return low * (wood ? Math.max(SHELTERED, Math.min(1, north / SOUTH)) : 1)
}

/**
 * A tree as it stands: its kind, whether it stands in a wood (its crown's share of its height),
 * whether it is a snag, its phase height, whole metres: where the season's fronts meet it (its
 * ground's, `ASPECT` higher on a face turned full north, sim/sky/leaves; an olive's, evergreen, 0),
 * its ground's face, the north part of its unit normal (sim/map/ground-model's `Facing`; an olive's 0,
 * its ground unread): how much lower the snow line stands for its crown, and how far it faces the
 * summer sun; and its site shapes (render/tree-shape): the lean its site gives it, east and north
 * in shares of the most a tree leans, and how flat and wide its crown stands, 0 … 1 (an olive's
 * none).
 */
export interface TreeSite {
  readonly kind: TreeKind
  readonly wood: boolean
  readonly snag: boolean
  readonly phase: number
  readonly north: number
  readonly lean: readonly [number, number]
  readonly flat: number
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
/**
 * Oaks (Turkey and downy oak), as a share of the broadleaf on south and north faces below each
 * height, m: the IFT round Fivizzano, 52% and 28% of its broadleaf points below 400 m, 31% and 12%
 * at 400–800 m, 39% and 15% at 800–1000 m, 38% and 28% at 1000–1200 m (63 and 57 points) and none
 * of its 12 above; the rest is `REST`'s.
 */
const OAKS = [
  { below: 400, south: 0.52, north: 0.28 },
  { below: 800, south: 0.31, north: 0.12 },
  { below: 1000, south: 0.39, north: 0.15 },
  { below: 1200, south: 0.38, north: 0.28 },
] as const
/**
 * The broadleaf that is neither beech nor oak, below each height, m: the shares of the hop-hornbeam,
 * the robinia, the alder (black and grey) and the rest of the broadleaf (hazel, ash and the like)
 * among the IFT's forest points in the 14 Lunigiana comuni by their first species, the beech's,
 * oaks', conifers', holm oaks', poplars', willows' and shrubs' left out; the rest is chestnut. Over
 * 142, 517, 724, 683, 348 and 91 points: the robinia holds 43% of the valley floors' under 200 m,
 * the hop-hornbeam a quarter of the slopes' at 400–800 m, the alder a fifth of the points over
 * 1000 m.
 */
const REST = [
  { below: 200, hornbeam: 0.063, robinia: 0.43, alder: 0.092, broadleaf: 0.007 },
  { below: 400, hornbeam: 0.151, robinia: 0.161, alder: 0.015, broadleaf: 0 },
  { below: 600, hornbeam: 0.258, robinia: 0.033, alder: 0.006, broadleaf: 0.007 },
  { below: 800, hornbeam: 0.253, robinia: 0.012, alder: 0.009, broadleaf: 0.007 },
  { below: 1000, hornbeam: 0.193, robinia: 0, alder: 0.052, broadleaf: 0.066 },
  { below: Infinity, hornbeam: 0.286, robinia: 0, alder: 0.209, broadleaf: 0.143 },
] as const
/** The chestnuts' share of the trees out of the woods, the rest broadleaf (a design value: no source names those trees). */
const OPEN = 0.7
/**
 * The riparian kinds: a tree within `reach` m of the bank of a stream `wide` m wide or more (or in a
 * river's polygon), standing in a broadleaf or mixed wood or out of the woods, is a poplar or a
 * willow whatever its species would be, in a wood at `wood.share` and out of one at `open.share`,
 * of which `poplar` are poplars; a conifer wood's trees stay (the inventory measured none there).
 * The shares and splits are the IFT's forest points in the 14 Lunigiana comuni within `reach` of a
 * bank, each point's species weighted by its cover (facts only): 5.0% on the map's broadleaf and mixed woods (3.4% poplar, 1.6% willow,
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
 * The species of Lunigiana's tree on land cover `cover` at height `z` (m a.s.l.), on ground facing
 * `northness` (−1 south … 1 north, 0 flat), drawn by `h` in [0, 1): out of the woods, a
 * chestnut at `OPEN`, else a broadleaf; in a conifer wood, a conifer (a pine below
 * `PINES.planted`); in a mixed one, a conifer as `MIXED` says; else a beech as `BEECH` says, a
 * conifer as `CONIFERS` says, a pine low down as `PINES` says, an oak as `OAKS` says (most on low
 * south faces), a hop-hornbeam, a robinia, an alder or a broadleaf as `REST` says, and a chestnut.
 */
export const speciesAt = (cover: Cover, z: number, northness: number, h: number): TreeKind => {
  if (!isWood(cover)) return h < OPEN ? "chestnut" : "broadleaf"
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
  if (oaks !== undefined) {
    const share = northness < 0 ? oaks.south : oaks.north
    if (u < share) return "oak"
    u = rest(u, share)
  }
  const band = REST.find(({ below }) => z < below)!
  for (const kind of ["hornbeam", "robinia", "alder", "broadleaf"] as const) {
    if (u < band[kind]) return kind
    u -= band[kind]
  }
  return "chestnut"
}

/** A draw `u` in [0, 1) that missed share `p`, stretched back over [0, 1). */
const rest = (u: number, p: number): number => (u - p) / (1 - p)

/**
 * The riparian kind a tree on a bank (`RIPARIAN`), in a wood or not, is, drawn by `u` in [0, 1): a
 * poplar or a willow at the share and split, else none (the tree keeps its species).
 */
export const riparianOf = (u: number, wood: boolean): "poplar" | "willow" | undefined => {
  const { share, poplar } = wood ? RIPARIAN.wood : RIPARIAN.open
  return u >= share ? undefined : u < share * poplar ? "poplar" : "willow"
}

/** Whether the map is Cesena's, whose trees have shares of their own (render/cesena-kinds). */
const IN_ROMAGNA = MAP.name === "cesena"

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
/** The box of an item in no cell. */
const NO_BOX = [1, 0, 0, 0]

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

/** The run of items in cell (cx, cy): from `starts[k]` to `starts[k + 1]`, none (-1) outside the grid. */
const cellIndex = ({ x0, y0, nx, ny }: Cells, cx: number, cy: number): number => {
  const i = cx - x0,
    j = cy - y0
  return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i
}

/** Segment `s`'s ends (ax, ay, bx, by) of `lines`, in `END` (overwritten by the next call). */
const END = new Float64Array(4)
const endsOf = (
  lines: ReadonlyArray<ReadonlyArray<number>>,
  segments: ArrayLike<number>,
  s: number,
) => {
  const line = lines[segments[2 * s]!]!,
    k = segments[2 * s + 1]!,
    next = (k + 2) % line.length
  END[0] = line[k]!
  END[1] = line[k + 1]!
  END[2] = line[next]!
  END[3] = line[next + 1]!
  return END
}

const toSegment = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax,
    dy = by - ay,
    length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length))
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}

/** Anywhere: the region of a lookup that asks for points all over. */
const EVERYWHERE: Region = [-Infinity, -Infinity, Infinity, Infinity]

/**
 * A lookup of whether (x, y) stands on a bank, over the banks of `water` and `areas` as a place
 * holds them: within `RIPARIAN.reach` of the bank of a stream `RIPARIAN.wide` m wide or more (its
 * water's half-width, or its gravel bed's, from its centreline), or of a river polygon's edge, or
 * inside one. The points asked lie in `within` (anywhere when not given), and the index holds only
 * what reaches it, as `waterIndex` does: a tile holds whole the Magra and its tributaries 34 km to
 * the sea, whose bounding box alone would size a place's cell grid in the tens of thousands of
 * cells. The segments of both are kept by the cells within `reach` of them (64 m cells), the rings'
 * also by the rows of cells they cross, for the parity test: a ring's segment east of the point
 * counts whatever its x, so every one that spans a row of `within` is kept. Asking allocates
 * nothing.
 */
export const bankIndex = (
  water: ReadonlyArray<Water>,
  areas: ReadonlyArray<Area>,
  within: Region = EVERYWHERE,
): ((x: number, y: number) => boolean) => {
  // The cells (columns and rows) of the points asked: plain numbers, infinite past the range's sides.
  const [cx0, cy0, cx1, cy1] = within.map((v) => Math.floor(v / CELL)) as [
    number,
    number,
    number,
    number,
  ]
  const lines: Array<ReadonlyArray<number>> = [],
    halves: Array<number> = [],
    lineArea: Array<number> = [],
    pairs: Array<number> = [],
    near: Array<number> = [],
    across: Array<number> = []
  /** Keeps segment (line, k) if it reaches a cell of `within`, or crosses a row of it (a ring's). */
  const keep = (line: number, k: number, ring: boolean) => {
    const pts = lines[line]!,
      next = (k + 2) % pts.length
    const [ax, ay, bx, by] = [pts[k]!, pts[k + 1]!, pts[next]!, pts[next + 1]!]
    const out = halves[line]! + RIPARIAN.reach
    const box = [
      Math.max(cx0, Math.floor((Math.min(ax, bx) - out) / CELL)),
      Math.max(cy0, Math.floor((Math.min(ay, by) - out) / CELL)),
      Math.min(cx1, Math.floor((Math.max(ax, bx) + out) / CELL)),
      Math.min(cy1, Math.floor((Math.max(ay, by) + out) / CELL)),
    ]
    const crossed = [
      0,
      Math.max(cy0, Math.floor(Math.min(ay, by) / CELL)),
      0,
      Math.min(cy1, Math.floor(Math.max(ay, by) / CELL)),
    ]
    const reaches = box[0]! <= box[2]! && box[1]! <= box[3]!,
      crosses = ring && crossed[1]! <= crossed[3]!
    if (!reaches && !crosses) return
    pairs.push(line, k)
    near.push(...(reaches ? box : NO_BOX))
    across.push(...(crosses ? crossed : NO_BOX))
  }
  for (const w of water) {
    if (w.w < RIPARIAN.wide) continue
    lines.push(w.pts)
    halves.push(Math.max(w.w / 2, w.bed))
    lineArea.push(-1)
    // A stream's last point has no next one: the loop stops a segment short of wrapping.
    for (let k = 0; k + 3 < w.pts.length; k += 2) keep(lines.length - 1, k, false)
  }
  areas.forEach((area, a) => {
    if (area.kind !== "river") return
    for (const ring of area.rings) {
      lines.push(ring)
      halves.push(0)
      lineArea.push(a)
      for (let k = 0; k < ring.length; k += 2) keep(lines.length - 1, k, true)
    }
  })
  const segments = Int32Array.from(pairs),
    cells = cellsOf(Int32Array.from(near)),
    rows = cellsOf(Int32Array.from(across))
  return (x, y) => {
    const here = cellIndex(cells, Math.floor(x / CELL), Math.floor(y / CELL))
    if (here >= 0)
      for (let p = cells.starts[here]!; p < cells.starts[here + 1]!; p++) {
        const s = cells.items[p]!
        const end = endsOf(lines, segments, s)
        const off = toSegment(x, y, end[0]!, end[1]!, end[2]!, end[3]!)
        if (off - halves[segments[2 * s]!]! <= RIPARIAN.reach) return true
      }
    // Inside a river polygon: a ray to the east crosses an odd number of one area's edges. A row's
    // items are grouped by area (a polygon's rings went in together), so the parity runs by group.
    const row = cellIndex(rows, 0, Math.floor(y / CELL))
    if (row < 0) return false
    let area = -1,
      odd = false
    for (let p = rows.starts[row]!; p < rows.starts[row + 1]!; p++) {
      const s = rows.items[p]!
      const a = lineArea[segments[2 * s]!]!
      if (a !== area) {
        if (odd) return true
        area = a
        odd = false
      }
      const end = endsOf(lines, segments, s),
        ay = end[1]!,
        by = end[3]!
      if (ay > y !== by > y && x < end[0]! + ((y - ay) * (end[2]! - end[0]!)) / (by - ay))
        odd = !odd
    }
    return odd
  }
}

/** Each place's bank lookup over its region (`placeRegion`), made on first use. */
const banksOf = derived((place: Place) =>
  bankIndex(place.vectors.water.items, place.vectors.areas.items, placeRegion(place)),
)

/**
 * Whether (x, y) stands on a bank (`bankIndex`) of the place holding it. The point's tile holds
 * every water within `HALO` of it, so the reach and the widest bed fit in it (trees.map-test.ts).
 */
export const onBank = (x: number, y: number): boolean => banksOf(placeAt(x, y))(x, y)

/** The side of the squares the ground's aspect is measured on, m: a hillside's, not a bump's; it divides TILE. */
const SLOPE = 20
/** Squares a tile side. */
const SLOPES = TILE / SLOPE
/** No lean. */
const STILL = [0, 0] as const
/** Scratch for the heights of the 4 × 4 corners round a tree's square (`siteAt`). */
const WINDOW = new Float64Array(16)

/** Slopes gentler than this (rise over run) face their way in proportion: flat ground faces no way. */
const FLAT = 0.1
/** How far ground rising `east` and `north` (rise over run) faces north: −1 south … 1 north, in proportion under `FLAT`. */
export const northnessOf = (east: number, north: number): number =>
  -north / Math.max(FLAT, Math.sqrt(east * east + north * north))

/** Where corner `k` of a tile side's squares lies, from the side's start `at`: the last a hair inside the tile, so the tile alone is read. */
const along = (k: number, at: number): number => (k === SLOPES ? at + TILE - 1e-3 : at + k * SLOPE)
/** The ground's height (`heightAt`) at corner (a, b) of tile (i, j)'s squares. */
export const cornerHeight = (i: number, j: number, a: number, b: number): number =>
  heightAt(along(a, TILE * i), along(b, TILE * j))

/**
 * The tree at (x, y), whole metres, drawn from `seed` (its own: 3 × its id): an olive for an olive
 * grove's (its id from OLIVE_TREES), else at the shares of the forest type mapped under it
 * (`kindIn`), and where none is its species (`speciesAt`) on the land cover under it, at
 * its height and aspect on its tile's `SLOPE` m square, whose corners' heights `height` gives as
 * `cornerHeight` does (the tree's tile must be in memory), a poplar or a willow on a bank
 * (`riparianOf`, drawn first; not in a conifer wood), on Cesena's map both at its own shares
 * (`cesenaKind`, `cesenaBankKind`); and in a wood a snag at `SNAGS`. The
 * northness is the share of the square's slope that falls to the north (`FLAT`); it sets the kind
 * and the phase height. The square's normal gives the tree's face. Its site shapes: down the
 * square's slope (`groundLean`), flatter near the treeline or on a crest (`flatOf`: how far the
 * middle of a window of 3 × 3 squares round its square, kept inside its tile, stands over the
 * window's rim) and downwind by as much, and for a wood's living tree out to the open where `edge`
 * says it stands at the wood's edge (`edgeOf`; from the trees round it by default, their tiles in
 * memory).
 */
export const siteAt = (
  x: number,
  y: number,
  seed: number,
  height: (i: number, j: number, a: number, b: number) => number = cornerHeight,
  edge: (x: number, y: number) => number = edgeAround,
): TreeSite => {
  if (seed >= 3 * OLIVE_TREES)
    return { kind: "olive", wood: false, snag: false, phase: 0, north: 0, lean: STILL, flat: 0 }
  const i = Math.floor(x / TILE),
    j = Math.floor(y / TILE),
    fx = (x - TILE * i) / SLOPE,
    fy = (y - TILE * j) / SLOPE
  const a = Math.min(SLOPES - 1, Math.floor(fx)),
    b = Math.min(SLOPES - 1, Math.floor(fy))
  // The window of 3 × 3 squares round the tree's, inside its tile: corners a0 … a0 + 3 by b0 … b0 + 3.
  const a0 = Math.min(SLOPES - 3, Math.max(0, a - 1)),
    b0 = Math.min(SLOPES - 3, Math.max(0, b - 1))
  for (let v = 0; v < 4; v++)
    for (let u = 0; u < 4; u++) WINDOW[4 * v + u] = height(i, j, a0 + u, b0 + v)
  const corner = (u: number, v: number) => WINDOW[4 * (v - b0) + u - a0]!
  const sw = corner(a, b),
    se = corner(a + 1, b),
    nw = corner(a, b + 1),
    ne = corner(a + 1, b + 1)
  const east = (se + ne - sw - nw) / (2 * SLOPE),
    north = (nw + ne - sw - se) / (2 * SLOPE)
  const tx = fx - a,
    south = sw + (se - sw) * tx,
    z = south + (nw + (ne - nw) * tx - south) * (fy - b)
  const northness = northnessOf(east, north)
  const cover = coverAt(x, y),
    wood = isWood(cover),
    snag = wood && hash01(seed, 23) < SNAGS,
    type = forestTypeAt(x, y)
  const kind = (): TreeKind => {
    if (type !== undefined) return kindIn(type, hash01(seed, 11))
    const bank = cover !== "conifer" && onBank(x, y),
      h = hash01(seed, 11)
    if (IN_ROMAGNA)
      return (
        (bank ? cesenaBankKind(hash01(seed, 19)) : undefined) ??
        cesenaKind(cover, z, Math.sqrt(east * east + north * north), northness, h)
      )
    return (
      (bank ? riparianOf(hash01(seed, 19), wood) : undefined) ?? speciesAt(cover, z, northness, h)
    )
  }
  // The window's middle, its 4 inner corners, over its rim, the 12 outer ones.
  let all = 0
  for (let k = 0; k < 16; k++) all += WINDOW[k]!
  const middle = WINDOW[5]! + WINDOW[6]! + WINDOW[9]! + WINDOW[10]!
  const flat = flatOf(z, middle / 4 - (all - middle) / 12),
    lean = groundLean(east, north, flat)
  const open = wood && !snag ? edge(x, y) : Number.NaN
  if (!Number.isNaN(open)) {
    lean[0] += Math.cos(open)
    lean[1] += Math.sin(open)
  }
  return {
    kind: kind(),
    wood,
    snag,
    phase: Math.round(z + ASPECT * northness),
    north: -north / Math.sqrt(1 + east * east + north * north),
    lean,
    flat,
  }
}

/**
 * Of the oaks out of leaf, the share that holds its dead leaves: the downy oak's marcescence (the Turkey oak's grown trees
 * mostly shed theirs). A design value: the IFT lumps the two oaks, so each is taken as half.
 */
const MARCESCENT = 0.5

/** How many days late the tree of seed `seed` meets the season's fronts (early when negative). */
export const drawOf = (seed: number): number => DRAW * (2 * hash01(seed, 37) - 1)
/** Whether the tree of `site`, seed `seed`, is an oak that holds its dead leaves out of leaf. */
export const marcescentOf = (site: TreeSite, seed: number): boolean =>
  site.kind === "oak" && hash01(seed, 17) < MARCESCENT

/** How a tree wears the season (`treeSeason`): its kind, its phase height (m), its draw (days late) and whether it is an oak that holds its dead leaves. */
export interface TreeSeason {
  readonly kind: TreeKind
  readonly phase: number
  readonly draw: number
  readonly marcescent: boolean
}

/**
 * How the tree of id `id` at (x, y) wears the season, as a chunk draws it (its tile in memory), or
 * undefined for a snag, which has no crown. Its site is read without the trees round it, which
 * only lean it.
 */
export const treeSeason = (x: number, y: number, id: number): TreeSeason | undefined => {
  const seed = 3 * id,
    site = siteAt(x, y, seed, cornerHeight, () => Number.NaN)
  return site.snag
    ? undefined
    : {
        kind: site.kind,
        phase: site.phase,
        draw: drawOf(seed),
        marcescent: marcescentOf(site, seed),
      }
}
