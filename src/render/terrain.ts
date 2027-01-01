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
import { COVER_LOOK, type CoverLook, OUT_OF_LEAF, paintOf } from "./cover-look.ts"
import { linear } from "./geometry.ts"
import { terrainNodeY, zOf } from "./ground.ts"
import { codeOf } from "./material-code.ts"
import { SIDES, strays } from "./sky/border.ts"
import { FLOOR, type Floor, litterOf } from "./sky/season.ts"
import { northnessOf } from "./tree-species.ts"

const hm = MAP.heightmap,
  { i: AI, j: AJ } = anchorOf(hm)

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

/** The up part of the unit normal of triangle a-b-c, its corners (map x, y and height) given south-west first. */
const upOf = (ux: number, uy: number, uh: number, vx: number, vy: number, vh: number): number => {
  const n = ux * vy - uy * vx
  return n / Math.sqrt((uy * vh - uh * vy) ** 2 + (uh * vx - ux * vh) ** 2 + n * n)
}

/**
 * Which of a cell's two triangles (split south-west to north-east) are too steep for their cover and
 * drawn as bare rock: 1 the lower (south-east), 2 the upper (north-west), 3 both.
 */
export const cliffs = (sw: number, se: number, nw: number, ne: number): number =>
  (upOf(hm.cell, 0, se - sw, hm.cell, hm.cell, ne - sw) < ROCK_NORMAL_Y ? 1 : 0) +
  (upOf(hm.cell, hm.cell, ne - sw, 0, hm.cell, nw - sw) < ROCK_NORMAL_Y ? 2 : 0)

/**
 * The triangles (as `cliffs` has them) of the cell on each of the `SIDES` that touch this one's: the
 * border with one drawn as bare rock stays on the facets' crease, as the rock does.
 */
export const TOUCHING = [2, 1, 1, 2, 3, 1, 3, 2] as const

/**
 * Builds the terrain chunk `key` (see `chunkOf`) coloured by the land cover; the tiles of its cells and of the ring of cells
 * round them must be in memory. Each vertex carries what the ground is made of (`code`, `render/material-code`), its floor
 * out of leaf at its cell's phase height (`litter`, `litterOf`): what the terrain shader shows while the
 * chestnut there is out of leaf (render/sky/season), a broadleaf or mixed wood's litter or undergrowth, elsewhere its own colour;
 * and what is painted across its cell's edges and corners (`edges`, `corners`), for the shader to draw a ragged border of
 * (render/sky/border).
 */
export const terrainChunk = (key: number): BufferGeometry => {
  const { i0, j0, i1, j1 } = chunkCells(key)
  const cells = (i1 - i0) * (j1 - j0)
  const position = new Float32Array(cells * 18),
    normal = new Float32Array(cells * 18),
    color = new Float32Array(cells * 18),
    litter = new Float32Array(cells * 6),
    code = new Uint8Array(cells * 6),
    edges = new Uint8Array(cells * 24),
    corners = new Uint8Array(cells * 24)
  // The cells and the ring round them: `row` a row, their south-west nodes `row + 1` a row.
  const row = i1 - i0 + 2,
    rows = j1 - j0 + 2
  const nodes = new Float64Array((row + 1) * (rows + 1))
  for (let j = 0, n = 0; j <= rows; j++)
    for (let i = 0; i <= row; i++) nodes[n++] = terrainNodeY(i0 - 1 + i, j0 - 1 + j)
  const covers: Array<Cover> = [],
    hexes = new Float64Array(row * rows),
    phases = new Float64Array(row * rows),
    steep = new Uint8Array(row * rows),
    paints = new Uint8Array(row * rows),
    floors: Array<Floor> = []
  for (let j = 0, c = 0; j < rows; j++)
    for (let i = 0; i < row; i++, c++) {
      const n = c + j,
        sw = nodes[n]!,
        se = nodes[n + 1]!,
        nw = nodes[n + row + 1]!,
        ne = nodes[n + row + 2]!
      // The apron takes the cover of the edge cell it continues (`coverIndexAt` clamps).
      const cover = coverName(coverIndexAt(i0 - 1 + i, j0 - 1 + j)),
        look: CoverLook = COVER_LOOK[cover],
        { z, slope, phase } = cellSlope(sw, se, nw, ne),
        ci = i0 - 1 + i - AI,
        cj = j0 - 1 + j - AJ
      const hex = shade(look, ci, cj, z, slope),
        floor =
          cover === "forest" || cover === "mixed"
            ? shade(OUT_OF_LEAF[cover], ci, cj, z, slope) === FLOOR.litter
              ? "litter"
              : "undergrowth"
            : look.paved === true
              ? "paved"
              : "stays"
      covers.push(cover)
      floors.push(floor)
      hexes[c] = hex
      phases[c] = phase
      steep[c] = cliffs(sw, se, nw, ne)
      paints[c] = paintOf(hex, floor)
    }
  let v = 0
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
    hex: number,
    floor: number,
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
    const [r, g, b] = linear(hex)
    litter.fill(floor, v / 3, v / 3 + 3)
    code.fill(codeOf(hex), v / 3, v / 3 + 3)
    position[v] = ax
    position[v + 1] = ah
    position[v + 2] = -ay
    position[v + 3] = bx
    position[v + 4] = bh
    position[v + 5] = -by
    position[v + 6] = cx
    position[v + 7] = ch
    position[v + 8] = -cy
    for (const end = v + 9; v < end; v += 3) {
      normal[v] = nx
      normal[v + 1] = ny
      normal[v + 2] = nz
      color[v] = r
      color[v + 1] = g
      color[v + 2] = b
    }
  }
  /** Paints what lies across each side of ring cell `c` on its triangle of vertices `at`… (six a cell): nothing on bare rock. */
  const across = (c: number, at: number) => {
    for (let side = 0; side < 8; side++) {
      const [di, dj] = SIDES[side]!,
        n = c + di + dj * row
      if (
        paints[n] === paints[c] ||
        (steep[n]! & TOUCHING[side]!) !== 0 ||
        !strays(covers[c]!, covers[n]!)
      )
        continue
      const out = side < 4 ? edges : corners
      for (let t = 0; t < 2; t++)
        if ((steep[c]! & (1 << t)) === 0)
          for (let k = 0; k < 3; k++) out[(at + 3 * t + k) * 4 + (side & 3)] = paints[n]!
    }
  }
  for (let j = j0; j < j1; j++)
    for (let i = i0; i < i1; i++) {
      const c = (j - j0 + 1) * row + i - i0 + 1,
        n = c + j - j0 + 1
      const x = hm.x0 + i * hm.cell,
        y = hm.y0 + j * hm.cell,
        x1 = x + hm.cell,
        y1 = y + hm.cell
      const sw = nodes[n]!,
        se = nodes[n + 1]!,
        nw = nodes[n + row + 1]!,
        ne = nodes[n + row + 2]!
      const hex = hexes[c]!,
        phase = phases[c]!,
        floor = litterOf(floors[c]!, phase)
      let rockHex = 0,
        rockFloor = 0
      if (steep[c] !== 0) {
        rockHex = shade(COVER_LOOK.rock, i - AI, j - AJ, 0, 0)
        rockFloor = litterOf("stays", phase)
      }
      across(c, v / 3)
      // Split along the south-west → north-east diagonal, as `terrainY` assumes; the shader reads the six vertices' order.
      const lower = (steep[c]! & 1) !== 0,
        upper = (steep[c]! & 2) !== 0
      tri(x, y, sw, x1, y, se, x1, y1, ne, lower ? rockHex : hex, lower ? rockFloor : floor)
      tri(x, y, sw, x1, y1, ne, x, y1, nw, upper ? rockHex : hex, upper ? rockFloor : floor)
    }
  const g = new BufferGeometry()
  g.setAttribute("position", new Float32BufferAttribute(position, 3))
  g.setAttribute("normal", new Float32BufferAttribute(normal, 3))
  g.setAttribute("color", new Float32BufferAttribute(color, 3))
  g.setAttribute("code", new Uint8BufferAttribute(code, 1))
  g.setAttribute("litter", new Float32BufferAttribute(litter, 1))
  g.setAttribute("edges", new Uint8BufferAttribute(edges, 4))
  g.setAttribute("corners", new Uint8BufferAttribute(corners, 4))
  return g
}
