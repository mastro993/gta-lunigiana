import { addToBuckets, type Buckets, bucketItems, emptyBuckets } from "../sim/map/buckets.ts"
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
 * A place's banks, indexed: segments (ax, ay, bx, by, half: the water's half-width past which its
 * bank lies, 0 on a river polygon's edge) with each polygon edge's area (−1 a stream's), by the
 * cells within `RIPARIAN.reach` of them, and the polygons' edges by the rows of cells they cross
 * (the buckets of one column).
 */
interface Banks {
  readonly segments: Float64Array
  readonly areas: Int32Array
  readonly cells: Buckets<number>
  readonly rows: Buckets<number>
}

const banksOf = derived((place: Place): Banks => {
  const flat: Array<number> = [],
    areas: Array<number> = []
  for (const water of place.vectors.water.items) {
    if (water.w < RIPARIAN.wide) continue
    const half = Math.max(water.w / 2, water.bed),
      p = water.pts
    for (let k = 0; k + 3 < p.length; k += 2) {
      flat.push(p[k]!, p[k + 1]!, p[k + 2]!, p[k + 3]!, half)
      areas.push(-1)
    }
  }
  place.vectors.areas.items.forEach((area, a) => {
    if (area.kind !== "river") return
    for (const ring of area.rings)
      for (let k = 0; k < ring.length; k += 2) {
        const next = (k + 2) % ring.length
        flat.push(ring[k]!, ring[k + 1]!, ring[next]!, ring[next + 1]!, 0)
        areas.push(a)
      }
  })
  const segments = Float64Array.from(flat),
    cells = emptyBuckets<number>(CELL),
    rows = emptyBuckets<number>(CELL)
  for (let s = 0; s < areas.length; s++) {
    const ax = segments[5 * s]!,
      ay = segments[5 * s + 1]!,
      bx = segments[5 * s + 2]!,
      by = segments[5 * s + 3]!,
      out = segments[5 * s + 4]! + RIPARIAN.reach
    addToBuckets(
      cells,
      s,
      Math.min(ax, bx) - out,
      Math.min(ay, by) - out,
      Math.max(ax, bx) + out,
      Math.max(ay, by) + out,
    )
    if (areas[s]! >= 0) addToBuckets(rows, s, 0, Math.min(ay, by), 0, Math.max(ay, by))
  }
  return { segments, areas: Int32Array.from(areas), cells, rows }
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
  const { segments, areas, cells, rows } = banksOf(place)
  for (const s of bucketItems(cells, Math.floor(x / CELL), Math.floor(y / CELL))) {
    const o = 5 * s
    const off = toSegment(x, y, segments[o]!, segments[o + 1]!, segments[o + 2]!, segments[o + 3]!)
    if (off - segments[o + 4]! <= RIPARIAN.reach) return true
  }
  const inside = new Set<number>()
  for (const s of bucketItems(rows, 0, Math.floor(y / CELL))) {
    const o = 5 * s,
      ay = segments[o + 1]!,
      by = segments[o + 3]!
    if (ay > y === by > y) continue
    const ax = segments[o]!,
      bx = segments[o + 2]!
    if (x < ax + ((y - ay) * (bx - ax)) / (by - ay)) {
      const a = areas[s]!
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
