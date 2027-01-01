/**
 * Where the ground cover grows, and what: each 4 m cell has `SPOTS` spots, each placed, given its
 * kind and sized by a hash of the cell counted from the region's anchor (`anchorOf`) and the spot's
 * number, so a chunk's cover is the cut of the whole map's. A spot grows what the terrain draws
 * under it: a triangle drawn as bare rock (its normal's up part under `ROCK_NORMAL_Y`) grows
 * stones, as rock does; otherwise the land cover of the cell it is drawn from decides (`GROWS`), its
 * own or, by a ragged border, the one across it (`borderSide`, the terrain shader's rule), and one drawn in
 * its cover's bare variant (a school's asphalt, a vineyard's dirt rows, an olive grove's terrace
 * strips) grows nothing. It stands on the drawn triangle under it (the cell split south-west to
 * north-east, as `terrainY` has it), and grows nothing where a blocker covers it (`Blockers`).
 *
 * Each spot that grows is one `vec4`: its place in three space (x, height, −y) and a code holding
 * its seed, size and tint and its ground's face (`CODE`), which the shader reads
 * (render/ground-cover/material).
 *
 * @module render/ground-cover/lay
 */
import { type Cover, coverIndexAt, coverName } from "../../sim/map/cover.ts"
import { MAP } from "../../sim/map/index.ts"
import { anchorOf } from "../../sim/map/kinds.ts"
import { ROCK_NORMAL_Y } from "../../sim/sky/local.ts"
import { COVER_LOOK } from "../cover-look.ts"
import { terrainNodeY, zOf } from "../ground.ts"
import { borderSide, CELL, sideAt, SIDES, STRAY, strays } from "../sky/border.ts"
import { cellSlope, cliffs, shade, TOUCHING } from "../terrain.ts"
import type { Blockers, Cells } from "./blockers.ts"

const hm = MAP.heightmap,
  { i: AI, j: AJ } = anchorOf(hm),
  COLS = hm.cols - 1,
  ROWS = hm.rows - 1

/** The kinds of ground cover, one instanced draw each per chunk. */
export const KINDS = ["tuft", "flower", "stone"] as const
/** A kind of ground cover. */
export type Kind = (typeof KINDS)[number]

/** Spots in a 4 m cell (TUNED on the previews). */
const SPOTS = 12

/** What a cover's spots grow: each kind's share of them (the rest grow nothing). */
type Growth = Readonly<Partial<Record<Kind, number>>>

/**
 * What each land cover grows, by the spec's table (TUNED on the previews): the open grass grows
 * tufts with flowers among them, gardens, scrub and rows tufts alone, loose stone and gravel
 * stones, and woods, fields, yards, paving and water nothing.
 */
const GROWS = {
  meadow: { tuft: 0.55, flower: 0.08 },
  grassland: { tuft: 0.5, flower: 0.05 },
  piste: { tuft: 0.5, flower: 0.05 },
  park: { tuft: 0.4, flower: 0.04 },
  olive: { tuft: 0.4, flower: 0.04 },
  residential: { tuft: 0.3 },
  school: { tuft: 0.35 },
  scrub: { tuft: 0.35 },
  sparse: { tuft: 0.25, stone: 0.12 },
  vineyard: { tuft: 0.3 },
  ruins: { tuft: 0.25, stone: 0.15 },
  scree: { stone: 0.25 },
  rock: { stone: 0.15 },
  quarry: { stone: 0.15 },
  pebble: { stone: 0.25 },
  river: { stone: 0.25 },
  forest: {},
  conifer: {},
  mixed: {},
  farmland: {},
  farmyard: {},
  pitch: {},
  cemetery: {},
  parking: {},
  industrial: {},
  paved: {},
  platform: {},
  lake: {},
  sea: {},
  sand: {},
} as const satisfies Record<Cover, Growth>

/** The covers whose cells drawn in their variant are bare ground (`COVER_LOOK`'s `alt`): they grow nothing there. */
const BARE_VARIANT: ReadonlySet<Cover> = new Set(["school", "vineyard", "olive"])

/**
 * How a spot's code (a whole number under 2²⁴, exact in a float) packs its seed (its turn, and a
 * flower's own days), size and tint, and its ground's face: the north and east parts of the
 * triangle's unit normal over ±`span` (`faceSteps`), from which the shader works out its up part,
 * the light it takes and the snow that settles on it, each in `bits` from `at`. The north part
 * moves the snow's edge up to 901 m a unit (`snowAspect`, December's), so it takes the most bits,
 * 2.8 m of edge at most, and the east part enough that the up part, and with it the snow that settles,
 * reads within a few hundredths of the terrain's; 16 turns are enough for a tuft. A face past the
 * span is steeper than bare rock's (its up part under 0.6), and read at the span it still holds
 * no snow.
 */
export const CODE = {
  seed: { at: 0, bits: 4 },
  size: { at: 4, bits: 3 },
  tint: { at: 7, bits: 3 },
  north: { at: 10, bits: 8, span: 0.8 },
  east: { at: 18, bits: 6, span: 0.8 },
} as const

/** The code's bits under its face: its seed, size and tint, which a spot's hash fills. */
const HASHED = (1 << CODE.north.at) - 1

/**
 * The steps a face part of `bits` takes over its span: one under the most the field holds, an even
 * number, so level ground's 0 is a step and reads exactly.
 */
export const faceSteps = (bits: number): number => (1 << bits) - 2

/** A face part as its field (`CODE`'s `north` or `east`). */
const facePart = (v: number, { bits, span }: { readonly bits: number; readonly span: number }) =>
  Math.round(((Math.max(-span, Math.min(span, v)) + span) / (2 * span)) * faceSteps(bits))

/** The face part of a code: a triangle's unit normal's north and east parts, quantised (`CODE`). */
const faceCode = (north: number, east: number): number =>
  facePart(north, CODE.north) * (1 << CODE.north.at) +
  facePart(east, CODE.east) * (1 << CODE.east.at)

/** A 32-bit hash of three whole numbers (a cell counted from the anchor and a salt), unsigned. */
const hash = (a: number, b: number, c: number): number => {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/** Grows nothing. */
const NOTHING: Growth = {}
/** What a triangle drawn as bare rock grows: rock's. */
const ROCK: Growth = GROWS.rock
/** Each land cover's growth, by its index in the tiles (`coverName`). */
const GROWTH_AT: ReadonlyArray<Growth> = Array.from({ length: 256 }, (_, n) => {
  const growth: Growth = GROWS[coverName(n)]
  return KINDS.some((kind) => growth[kind] !== undefined) ? growth : NOTHING
})

/** Whether each land cover, by its index in the tiles, has a bare variant. */
const PATCHY_AT: ReadonlyArray<boolean> = GROWTH_AT.map((_, n) => BARE_VARIANT.has(coverName(n)))

/** The largest share of its spots any land cover grows something on. */
const MOST = Math.max(
  ...GROWTH_AT.map((growth) => KINDS.reduce((sum, kind) => sum + (growth[kind] ?? 0), 0)),
)

/** The cover laid over some cells: per kind, its spots' `vec4`s (x, height, −y, code) in cell order. */
export type Laid = Readonly<Record<Kind, Float32Array>>

/** A spot's kind (its index in `KINDS`) from its pick in [0, 1) and its ground's growth, or −1 for none. */
const kindOf = (growth: Growth, pick: number): number => {
  let below = 0
  for (let k = 0; k < KINDS.length; k++) {
    below += growth[KINDS[k]!] ?? 0
    if (pick < below) return k
  }
  return -1
}

/** A triangle's unit normal's up, north and east parts (`face`'s answer). */
const FACE = { up: 0, north: 0, east: 0 }
/**
 * The up, north and east parts of triangle a-b-c's unit normal (map x, y and render height each),
 * worked out as the terrain mesh does (render/terrain), so a spot reads bare rock where the terrain
 * draws it.
 */
const face = (
  ax: number,
  ay: number,
  ah: number,
  bx: number,
  by: number,
  bh: number,
  cx: number,
  cy: number,
  ch: number,
): typeof FACE => {
  const ux = bx - ax,
    uy = bh - ah,
    uz = ay - by,
    vx = cx - ax,
    vy = ch - ah,
    vz = ay - cy
  const nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
  FACE.up = ny / l
  // Three's z points south.
  FACE.north = -nz / l
  FACE.east = nx / l
  return FACE
}

/** What the cell (i, j) of land cover `index` grows where its cover shows, its corners' heights `sw`…`ne`: nothing where it is drawn bare. */
const growthOf = (
  index: number,
  i: number,
  j: number,
  sw: number,
  se: number,
  nw: number,
  ne: number,
): Growth => {
  if (PATCHY_AT[index]!) {
    const cover = coverName(index)
    const look = COVER_LOOK[cover],
      { z, slope } = cellSlope(sw, se, nw, ne)
    if (shade(look, i - AI, j - AJ, z, slope) === look.alt) return NOTHING
  }
  return GROWTH_AT[index]!
}

/** What grows across each of a cell's `SIDES` (`growsAcross`'s answer). */
const ACROSS: Array<Growth> = SIDES.map(() => NOTHING)
/**
 * Writes into `ACROSS` what grows on ground drawn from across each of cell (i, j)'s `SIDES`, `own` where that border
 * stays as the cells have it, by the terrain's own rule (`terrainChunk`'s `across`); gives whether any side grows something else.
 * `covers` holds the land cover of the cells and the ring round them, `row` a row, the cell's at `c`.
 */
const growsAcross = (
  i: number,
  j: number,
  covers: Uint8Array,
  row: number,
  c: number,
  own: Growth,
): boolean => {
  const mine = covers[c]!,
    south = c - row,
    north = c + row
  // Most cells lie among their own cover, and only a bare variant's patches grow apart within one.
  const patchy = PATCHY_AT[mine]!
  if (
    !patchy &&
    covers[c + 1] === mine &&
    covers[c - 1] === mine &&
    covers[north] === mine &&
    covers[south] === mine &&
    covers[north + 1] === mine &&
    covers[north - 1] === mine &&
    covers[south + 1] === mine &&
    covers[south - 1] === mine
  )
    return false
  const cover = coverName(mine)
  let differs = false
  for (let side = 0; side < SIDES.length; side++) {
    const [di, dj] = SIDES[side]!,
      next = covers[c + dj * row + di]!
    ACROSS[side] = own
    if (GROWTH_AT[next] === own && !patchy && !PATCHY_AT[next]!) continue
    if (!strays(cover, coverName(next))) continue
    const ni = i + di,
      nj = j + dj,
      sw = terrainNodeY(ni, nj),
      se = terrainNodeY(ni + 1, nj),
      nw = terrainNodeY(ni, nj + 1),
      ne = terrainNodeY(ni + 1, nj + 1)
    const growth = growthOf(next, ni, nj, sw, se, nw, ne)
    if (growth === own || (cliffs(sw, se, nw, ne) & TOUCHING[side]!) !== 0) continue
    ACROSS[side] = growth
    differs = true
  }
  return differs
}

/** Which way a point `at` of a cell's side along one axis could be drawn from across an edge: −1, 1, or 0 for none. */
const toward = (at: number): number => (at * CELL < STRAY ? -1 : at * CELL > CELL - STRAY ? 1 : 0)
/** Whether something other than `own` grows across a border near enough to point (u, v) of a cell (shares of its side) to reach it (`ACROSS`). */
const inReach = (u: number, v: number, own: Growth): boolean => {
  const di = toward(u),
    dj = toward(v)
  return (
    (di !== 0 && ACROSS[sideAt(di, 0)] !== own) ||
    (dj !== 0 && ACROSS[sideAt(0, dj)] !== own) ||
    (di !== 0 && dj !== 0 && ACROSS[sideAt(di, dj)] !== own)
  )
}

/** Spot `vec4`s per kind, reused by every lay and cut to each one's count. */
let scratch = KINDS.map(() => new Float32Array(0))

/** Lets go of the lays' scratch (a chunk's worth of spots per kind, about 576 KiB), so the Ground cover switched off holds no byte (ADR 0013). */
export const freeScratch = (): void => {
  scratch = KINDS.map(() => new Float32Array(0))
}

/**
 * The ground cover of cells `cells` (whose tiles must be in memory) where `blockers` let it grow: the
 * spots of every cell inside the map's bounds, in cell order (rows south to north, each west to
 * east) then spot order, so the cover of a block of cells is the cut of any larger block's.
 */
export const layCover = (cells: Cells, blockers: Blockers): Laid => {
  const { i0, j0, i1, j1 } = cells,
    cols = i1 - i0,
    room = cols * (j1 - j0) * SPOTS * 4
  if (scratch[0]!.length < room) scratch = KINDS.map(() => new Float32Array(room))
  const out = scratch,
    count = KINDS.map(() => 0)
  // The nodes' heights, row by row: (cols + 1) a row.
  const nodes = new Float64Array((cols + 1) * (j1 - j0 + 1))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) nodes[(j - j0) * (cols + 1) + i - i0] = terrainNodeY(i, j)
  // The land cover of the cells and the ring round them: (cols + 2) a row.
  const covers = new Uint8Array((cols + 2) * (j1 - j0 + 2))
  for (let j = j0 - 1, c = 0; j <= j1; j++)
    for (let i = i0 - 1; i <= i1; i++) covers[c++] = coverIndexAt(i, j)
  for (let j = Math.max(j0, 0); j < Math.min(j1, ROWS); j++)
    for (let i = Math.max(i0, 0); i < Math.min(i1, COLS); i++) {
      const middle = (j - j0 + 1) * (cols + 2) + i - i0 + 1,
        at = (j - j0) * (cols + 1) + i - i0,
        sw = nodes[at]!,
        se = nodes[at + 1]!,
        nw = nodes[at + cols + 1]!,
        ne = nodes[at + cols + 2]!
      const x = hm.x0 + i * hm.cell,
        y = hm.y0 + j * hm.cell,
        x1 = x + hm.cell,
        y1 = y + hm.cell
      // Split along the south-west → north-east diagonal, as the terrain is: (sw, se, ne) and (sw, ne, nw).
      const low = face(x, y, sw, x1, y, se, x1, y1, ne),
        lowRock = low.up < ROCK_NORMAL_Y,
        lowFace = faceCode(low.north, low.east)
      const high = face(x, y, sw, x1, y1, ne, x, y1, nw),
        highRock = high.up < ROCK_NORMAL_Y,
        highFace = faceCode(high.north, high.east)
      const growth = growthOf(covers[middle]!, i, j, sw, se, nw, ne),
        ragged = growsAcross(i, j, covers, cols + 2, middle, growth)
      if (growth === NOTHING && !ragged && !lowRock && !highRock) continue
      const c = (j - j0) * cols + i - i0,
        near = blockers.near(c),
        ci = i - AI,
        cj = j - AJ
      for (let s = 0; s < SPOTS; s++) {
        const h = hash(ci, cj, s),
          pick = (h >>> 16) / 65536
        if (pick >= MOST) continue
        const u = ((h & 0xff) + 0.5) / 256,
          v = (((h >>> 8) & 0xff) + 0.5) / 256,
          upper = v > u,
          rock = upper ? highRock : lowRock,
          sx = x + u * hm.cell,
          sy = y + v * hm.cell,
          side = ragged && !rock && inReach(u, v, growth) ? borderSide(sx, sy, x, y) : -1,
          k = kindOf(rock ? ROCK : side < 0 ? growth : ACROSS[side]!, pick)
        if (k < 0) continue
        const height = upper
          ? sw + (ne - nw) * u + (nw - sw) * v
          : sw + (se - sw) * u + (ne - se) * v
        if (near && blockers.blocks(c, sx, sy, zOf(height))) continue
        const o = count[k]! * 4,
          a = out[k]!
        a[o] = sx
        a[o + 1] = height
        a[o + 2] = -sy
        a[o + 3] = (hash(ci, cj, s + SPOTS) & HASHED) + (upper ? highFace : lowFace)
        count[k]!++
      }
    }
  return Object.fromEntries(KINDS.map((kind, k) => [kind, out[k]!.slice(0, count[k]! * 4)])) as Laid
}
