/**
 * The terrain mesh: one faceted, vertex-coloured mesh per chunk (render/chunks), cut from the 4 m
 * heightmap (row 0 = south) and continued by an apron beyond the map bounds so the edges never
 * show the void. Cells take their land-cover colour (`coverIndexAt`, from the tiles); very steep
 * faces show bare limestone. The colour patches and stripes count from the region's anchor
 * (`anchorOf`), never the box's corner, so a part that grows the box west or south repaints none
 * of the ground already built.
 *
 * @module render/terrain
 */
import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute } from "three"

import { type Cover, coverIndexAt, coverName } from "../sim/map/cover.ts"
import { MAP } from "../sim/map/index.ts"
import { anchorOf } from "../sim/map/kinds.ts"
import { ASPECT } from "../sim/sky/leaves.ts"
import { ROCK_NORMAL_Y } from "../sim/sky/local.ts"
import { hash01 } from "../tools/geometry.ts"
import { chunkCells } from "./chunks.ts"
import { linear } from "./geometry.ts"
import { terrainNodeY, zOf } from "./ground.ts"
import { type Code, CODE, codeOf, made } from "./material-code.ts"
import { PALETTE } from "./palette.ts"
import { FLOOR, litterOf } from "./sky/season.ts"
import { northnessOf } from "./tree-species.ts"

const hm = MAP.heightmap,
  { i: AI, j: AJ } = anchorOf(hm)

/** Base colour, variant colour (each with its material code) and the noise level under which a cell takes the variant (`stripes`: alternate columns; `terraces`: a terrace's bare strip). */
export interface CoverLook {
  readonly base: number
  readonly alt: number
  readonly share: number
  readonly stripes?: boolean
  /**
   * Terraces: their `rise`, m, and the bare `strip` along each edge, m across: a cell whose middle
   * lies within half a strip of a terrace's edge (a multiple of `rise` a.s.l.) takes the variant,
   * so the strips follow the contours, closer as the slope steepens, and flat ground shows none.
   */
  readonly terraces?: { readonly rise: number; readonly strip: number }
  /** A beach's wet sand: a cell whose middle lies under `below` m a.s.l. takes `hex`, whatever its patch. */
  readonly wet?: { readonly below: number; readonly hex: number }
  /** Paving: in the rain it gathers puddles and mirrors as the roads do (`litterOf`). */
  readonly paved?: true
}

/** A colour of ground made of each material. */
const of = (code: Code) => (hex: number) => made(code, hex)
const grass = of(CODE.grass),
  earth = of(CODE.earth),
  gravel = of(CODE.gravel),
  rock = of(CODE.rock),
  asphalt = of(CODE.asphalt),
  paving = of(CODE.paving)

/** How each cover is painted, its colours each with what the ground is made of there (`render/material-code`). */
export const COVER_LOOK = {
  meadow: { base: grass(PALETTE.grass), alt: grass(PALETTE.grassDry), share: 0.3 },
  forest: { base: grass(PALETTE.forestDark), alt: grass(PALETTE.forest), share: 0.35 },
  grassland: { base: grass(PALETTE.grassDry), alt: grass(PALETTE.grass), share: 0.35 },
  // A ski piste is the grass of the cut through the woods: it looks as the grassland does.
  piste: { base: grass(PALETTE.grassDry), alt: grass(PALETTE.grass), share: 0.35 },
  scrub: { base: grass(PALETTE.forestLight), alt: grass(PALETTE.grassDry), share: 0.4 },
  sparse: { base: grass(PALETTE.grassDry), alt: gravel(PALETTE.limestone), share: 0.45 },
  scree: { base: gravel(PALETTE.stoneLight), alt: gravel(PALETTE.limestone), share: 0.45 },
  rock: { base: rock(PALETTE.limestone), alt: rock(PALETTE.stoneLight), share: 0.35 },
  quarry: { base: gravel(PALETTE.marbleWhite), alt: gravel(PALETTE.limestone), share: 0.3 },
  residential: { base: grass(PALETTE.grass), alt: grass(PALETTE.grassDry), share: 0.3 },
  farmland: {
    base: grass(PALETTE.grassDry),
    alt: earth(PALETTE.dirtTrack),
    share: 0.5,
    stripes: true,
  },
  farmyard: { base: earth(PALETTE.dirtTrack), alt: grass(PALETTE.grassDry), share: 0.3 },
  vineyard: {
    base: grass(PALETTE.grass),
    alt: earth(PALETTE.dirtTrack),
    share: 0.5,
    stripes: true,
  },
  park: { base: grass(PALETTE.grass), alt: grass(PALETTE.forestLight), share: 0.25 },
  school: { base: grass(PALETTE.grass), alt: asphalt(PALETTE.asphaltWorn), share: 0.2 },
  cemetery: { base: gravel(PALETTE.plasterGrey), alt: gravel(PALETTE.stoneLight), share: 0.4 },
  pitch: { base: grass(PALETTE.grass), alt: grass(PALETTE.forestLight), share: 0.5, stripes: true },
  parking: {
    base: asphalt(PALETTE.asphaltWorn),
    alt: asphalt(PALETTE.asphalt),
    share: 0.2,
    paved: true,
  },
  industrial: {
    base: asphalt(PALETTE.asphaltWorn),
    alt: asphalt(PALETTE.stoneMid),
    share: 0.3,
    paved: true,
  },
  paved: {
    base: paving(PALETTE.asphaltWorn),
    alt: paving(PALETTE.stoneMid),
    share: 0.15,
    paved: true,
  },
  platform: {
    base: asphalt(PALETTE.asphaltWorn),
    alt: asphalt(PALETTE.asphaltWorn),
    share: 0,
    paved: true,
  },
  ruins: { base: gravel(PALETTE.stoneMid), alt: grass(PALETTE.forest), share: 0.4 },
  pebble: { base: gravel(PALETTE.limestone), alt: gravel(PALETTE.marbleWhite), share: 0.4 },
  river: { base: gravel(PALETTE.limestone), alt: gravel(PALETTE.marbleWhite), share: 0.4 },
  lake: { base: earth(PALETTE.dirtTrack), alt: earth(PALETTE.stoneMid), share: 0.4 },
  conifer: { base: grass(PALETTE.forestDark), alt: grass(PALETTE.conifer), share: 0.35 },
  mixed: { base: grass(PALETTE.forestDark), alt: grass(PALETTE.forest), share: 0.35 },
  // Terraces rise 2.3–3.3 m round Gragnola (their spacing on rt_ofc.5k23 over the map's slope); a
  // strip of 2.5 m bares a quarter of a grove on a 30% slope, its treads 10 m deep.
  olive: {
    base: grass(PALETTE.grassDry),
    alt: earth(PALETTE.dirtTrack),
    share: 0,
    terraces: { rise: 3, strip: 2.5 },
  },
  // The sea's cells are drawn under its water; a shore cell's part above the waterline is wet sand.
  sea: { base: earth(PALETTE.sandWet), alt: earth(PALETTE.sandWet), share: 0 },
  // Wet under 0.2 m a.s.l., the user's choice (2026-11-17), as the 2023 orthophoto shows the sand
  // wet only in a band about 6 m wide along the water: on the first coast build 3.3 % of the beaches' cells,
  // the 0.2 m contour a median 2.4 m from the coastline, where issue #13's 0.8 m wet 57.6 % of
  // them and put it 30 m in.
  sand: {
    base: earth(PALETTE.sand),
    alt: earth(PALETTE.sand),
    share: 0,
    wet: { below: 0.2, hex: earth(PALETTE.sandWet) },
  },
} as const satisfies Record<Cover, CoverLook>

/** A broadleaf wood's floor out of leaf (render/sky/season): its leaf litter, the evergreen undergrowth showing through; a mixed wood's half its conifers' shade. */
const OUT_OF_LEAF = {
  forest: { base: FLOOR.litter, alt: FLOOR.undergrowth, share: 0.35 },
  mixed: { base: FLOOR.undergrowth, alt: FLOOR.litter, share: 0.5 },
} as const satisfies Partial<Record<Cover, CoverLook>>

const PATCH = 4 // cells between noise lattice points: variant patches are blobs of ~16 m, not single cells
/** Smooth value noise in [0, 1): hashed lattice values blended bilinearly. */
const patchNoise = (i: number, j: number): number => {
  const fi = Math.floor(i / PATCH),
    fj = Math.floor(j / PATCH),
    u = i / PATCH - fi,
    v = j / PATCH - fj
  const a = hash01(fi, fj),
    b = hash01(fi + 1, fj),
    c = hash01(fi, fj + 1),
    d = hash01(fi + 1, fj + 1)
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
}

/**
 * Picks the base or variant colour of a look for cell (i, j), counted from the region's anchor,
 * whose middle stands `z` m a.s.l. on a slope of `slope` (rise over run): a beach's wet sand under
 * its `wet` height.
 */
export const shade = (look: CoverLook, i: number, j: number, z: number, slope: number): number => {
  const { terraces, wet } = look
  if (wet !== undefined && z < wet.below) return wet.hex
  const half = terraces === undefined ? 0 : (slope * terraces.strip) / 2
  return (
    look.stripes === true
      ? (i & 1) === 1
      : terraces === undefined
        ? patchNoise(i, j) < look.share
        : Math.floor((z - half) / terraces.rise) !== Math.floor((z + half) / terraces.rise)
  )
    ? look.alt
    : look.base
}

/**
 * A cell's middle height (m a.s.l.) and its slope (rise over run) from its corners' render heights
 * (south-west, south-east, north-west, north-east).
 */
export const cellSlope = (
  sw: number,
  se: number,
  nw: number,
  ne: number,
): { readonly z: number; readonly slope: number; readonly phase: number } => {
  const east = (se + ne - sw - nw) / (2 * hm.cell),
    north = (nw + ne - sw - se) / (2 * hm.cell),
    z = zOf((sw + se + nw + ne) / 4)
  return { z, slope: Math.hypot(east, north), phase: z + ASPECT * northnessOf(east, north) }
}

/**
 * Builds the terrain chunk `key` (see `chunkOf`) coloured by the land cover; its tiles must be in memory. Each vertex carries what the ground is made of (`code`, `render/material-code`) and
 * its floor out of leaf at its cell's phase height (`litter`, `litterOf`): what the terrain shader shows while the
 * chestnut there is out of leaf (render/sky/season), a broadleaf or mixed wood's litter or undergrowth, elsewhere its own colour.
 */
export const terrainChunk = (key: number): BufferGeometry => {
  const { i0, j0, i1, j1 } = chunkCells(key)
  const cells = (i1 - i0) * (j1 - j0)
  const position = new Float32Array(cells * 18),
    normal = new Float32Array(cells * 18),
    color = new Float32Array(cells * 18),
    litter = new Float32Array(cells * 6),
    code = new Uint8Array(cells * 6)
  let v = 0
  const put = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    rgb: readonly [number, number, number],
    floor: number,
  ) => {
    litter[v / 3] = floor
    position[v] = x
    position[v + 1] = y
    position[v + 2] = z
    normal[v] = nx
    normal[v + 1] = ny
    normal[v + 2] = nz
    color[v] = rgb[0]
    color[v + 1] = rgb[1]
    color[v + 2] = rgb[2]
    v += 3
  }
  // One triangle a-b-c given in sim (x, y, h); emitted as three (x, h, -y).
  const tri = (
    ax: number,
    ay: number,
    ah: number,
    bx: number,
    by: number,
    bh: number,
    cx: number,
    cy: number,
    ch: number,
    look: CoverLook,
    bare: CoverLook,
    i: number,
    j: number,
    z: number,
    slope: number,
    phase: number,
  ) => {
    const ux = bx - ax,
      uy = bh - ah,
      uz = ay - by,
      vx = cx - ax,
      vy = ch - ah,
      vz = ay - cy
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
    nx /= l
    ny /= l
    nz /= l
    const cliff = ny < ROCK_NORMAL_Y
    const hex = shade(cliff ? COVER_LOOK.rock : look, i - AI, j - AJ, z, slope),
      rgb = linear(hex),
      floor = litterOf(
        bare === look || cliff
          ? look.paved === true && !cliff
            ? "paved"
            : "stays"
          : shade(bare, i - AI, j - AJ, z, slope) === FLOOR.litter
            ? "litter"
            : "undergrowth",
        phase,
      )
    code.fill(codeOf(hex), v / 3, v / 3 + 3)
    put(ax, ah, -ay, nx, ny, nz, rgb, floor)
    put(bx, bh, -by, nx, ny, nz, rgb, floor)
    put(cx, ch, -cy, nx, ny, nz, rgb, floor)
  }
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      // The apron takes the cover of the edge cell it continues (`coverIndexAt` clamps).
      const cover = coverName(coverIndexAt(i, j))
      const x = hm.x0 + i * hm.cell,
        y = hm.y0 + j * hm.cell,
        x1 = x + hm.cell,
        y1 = y + hm.cell
      const sw = terrainNodeY(i, j),
        se = terrainNodeY(i + 1, j),
        nw = terrainNodeY(i, j + 1),
        ne = terrainNodeY(i + 1, j + 1)
      const look = COVER_LOOK[cover],
        bare = cover === "forest" || cover === "mixed" ? OUT_OF_LEAF[cover] : look
      const { z, slope, phase } = cellSlope(sw, se, nw, ne)
      // Split along the south-west → north-east diagonal, as `terrainY` assumes.
      tri(x, y, sw, x1, y, se, x1, y1, ne, look, bare, i, j, z, slope, phase)
      tri(x, y, sw, x1, y1, ne, x, y1, nw, look, bare, i, j, z, slope, phase)
    }
  const g = new BufferGeometry()
  g.setAttribute("position", new Float32BufferAttribute(position, 3))
  g.setAttribute("normal", new Float32BufferAttribute(normal, 3))
  g.setAttribute("color", new Float32BufferAttribute(color, 3))
  g.setAttribute("code", new Uint8BufferAttribute(code, 1))
  g.setAttribute("litter", new Float32BufferAttribute(litter, 1))
  return g
}
