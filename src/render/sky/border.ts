/**
 * Ground borders: where two land covers meet, the drawn border is ragged, not the 4 m cells' straight
 * edges. Each point of the ground takes the cover of the cell it falls in once moved by world-locked
 * noise, less than `STRAY` m along each axis, so a point that far inside its cell always shows its own
 * cover, the one the tyres grip by. This one rule decides the ground's colour, what it is made of and
 * whether it is paved (the terrain's shader, `BORDER`) and what grows on it
 * (`render/ground-cover/lay`, by `borderSide`).
 *
 * A terrain vertex carries what lies across each side and corner of its cell (`edges` and `corners`,
 * in `SIDES`' order: a paint of `render/cover-look`, 0 where that border stays as the cells have it,
 * `strays`), so a chunk needs no more than its own vertices.
 *
 * @module render/sky/border
 */
import { Color } from "three"

import type { Cover } from "../../sim/map/raster.ts"
import { noise } from "../../sim/sky/local.ts"
import { COVER_LOOK, type CoverLook, FLOORS, PAINTS } from "../cover-look.ts"
import { codeOf } from "../material-code.ts"
import { FLOOR, FLOOR_SEASON, FLOOR_SEASON_PARS } from "./season.ts"
import { glslFloat as num } from "./uniforms.ts"

/** A land-cover cell's side, m: the heightmap's (`terrain.test.ts` checks it). */
export const CELL = 4
/** How far a border strays from its cells' edge at most, m (TUNED on the previews). */
export const STRAY = 1

/** The noise's octaves, each `share` of it over a lattice of `cell` m, drawn `at` m off in each axis (TUNED on the previews). */
const OCTAVES = [
  { share: 0.5, cell: 1.5, x: [3167, 1201], y: [1583, 4409] },
  { share: 0.5, cell: 0.4, x: [911, 2741], y: [5003, 307] },
] as const
/** The octaves rarely peak together: their sum n is raised this much, then eased to n / √(1 + n²), which stays within ±1. */
const RAISE = 2

/** How many cells over the point a cell's `at` m along one axis, at map point (x, y), is drawn from: −1, 0 or 1. Only the ground within `STRAY` of an edge can cross it. */
const over = (axis: "x" | "y", at: number, x: number, y: number): number => {
  if (at >= STRAY && at <= CELL - STRAY) return 0
  const [coarse, fine] = OCTAVES,
    c = coarse[axis],
    f = fine[axis],
    sum =
      coarse.share * noise(x + c[0], y + c[1], coarse.cell) +
      fine.share * noise(x + f[0], y + f[1], fine.cell)
  const n = RAISE * sum,
    to = at + (STRAY * n) / Math.sqrt(1 + n * n)
  return to < 0 ? -1 : to < CELL ? 0 : 1
}

/** The cells round a cell, by (column, row) from it: east, north, west and south, then the corners north-east, north-west, south-west and south-east. */
export const SIDES = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
] as const

/** The place in `SIDES` of each (column, row), by (row + 1) · 3 + column + 1; −1 for the cell itself. */
const SIDE_AT = [6, 3, 7, 2, -1, 0, 5, 1, 4] as const

/** The place in `SIDES` of the cell `di` columns and `dj` rows from a cell, each −1, 0 or 1; −1 for the cell itself. */
export const sideAt = (di: number, dj: number): number => SIDE_AT[(dj + 1) * 3 + di + 1]!

/** Which of the `SIDES` of the cell whose south-west corner is (west, south) map point (x, y) in it is drawn from, or −1 for its own. */
export const borderSide = (x: number, y: number, west: number, south: number): number =>
  sideAt(over("x", x - west, x, y), over("y", y - south, x, y))

/** The covers of the shore: a beach's wet sand runs on under the sea along the cells, as the waterline does. */
const isShore = (cover: Cover): boolean => cover === "sand" || cover === "sea"

/**
 * Whether the border between two cells of covers `a` and `b` strays: between two covers, and between
 * a cover's own patches, but not within stripes, terraces or a beach's sand, which draw the rows,
 * the contours and the waterline.
 */
export const strays = (a: Cover, b: Cover): boolean => {
  if (a !== b) return !(isShore(a) && isShore(b))
  const { stripes, terraces, wet }: CoverLook = COVER_LOOK[a]
  return stripes !== true && terraces === undefined && wet === undefined
}

/** A paint's number takes this many bits in `vAcross`, four of them exact in a float. */
const PAINT_BITS = 6
if (PAINTS.length >= 1 << PAINT_BITS) throw new Error(`${PAINTS.length} paints`)

/** GLSL the terrain's vertex stage declares, the floor's season's with it. */
const VERTEX_PARS = /* glsl */ `
${FLOOR_SEASON_PARS}
attribute vec4 edges;
attribute vec4 corners;
flat varying vec3 vAcross;
flat varying vec2 vCorner;
`

/**
 * The floor's season (`outOfLeaf`), then what lies across the cell's edges, across its corners and whether the woods are out of leaf, and the cell's
 * south-west corner on the map, from the order `terrainChunk` writes a cell's six vertices in: south-west, south-east, north-east, then south-west,
 * north-east, north-west.
 */
const VERTEX = /* glsl */ `
${FLOOR_SEASON}
{
  const vec4 bits = vec4(1.0, ${num(1 << PAINT_BITS)}, ${num(1 << (2 * PAINT_BITS))}, ${num(1 << (3 * PAINT_BITS))});
  vAcross = vec3(dot(edges, bits), dot(corners, bits), float(outOfLeaf));
  int k = gl_VertexID % 6;
  vCorner = vec2(position.x, -position.z) - ${num(CELL)} * vec2(k == 1 || k == 2 || k == 4, k == 2 || k == 4 || k == 5);
}
`

/** A linear colour as GLSL. */
const rgb = (hex: number): string => {
  const { r, g, b } = new Color(hex & 0xffffff)
  return [r, g, b].map(num).join(", ")
}

/** One axis of the shift, before it is spread. */
const octaves = (axis: "x" | "y"): string =>
  OCTAVES.map(
    (o) =>
      `${num(o.share)} * weatherNoise(p + vec2(${o[axis].map(num).join(", ")}), ${num(o.cell)})`,
  ).join(" + ")

/** GLSL the terrain's fragment stage declares, after the weather's helpers: `borderPaint` is `borderSide` and the paint found there, 0 for the cell's own. */
const FRAGMENT_PARS = /* glsl */ `
flat varying vec3 vAcross;
flat varying vec2 vCorner;
// Each paint's colour, linear, and its code, 16 more for paving, 32 for a wood's litter, 48 for its undergrowth.
const vec4 BORDER_PAINTS[${PAINTS.length}] = vec4[${PAINTS.length}](
  ${PAINTS.map(({ hex, floor }) => `vec4(${rgb(hex)}, ${num(codeOf(hex) + 16 * FLOORS.indexOf(floor))})`).join(",\n  ")});
int borderPaint(vec2 p) {
  vec2 n = ${num(RAISE)} * vec2(${octaves("x")}, ${octaves("y")});
  ivec2 c = ivec2(floor((p - vCorner + ${num(STRAY)} * n / sqrt(1.0 + n * n)) / ${num(CELL)}));
  if (c == ivec2(0)) return 0;
  bool corner = c.x != 0 && c.y != 0;
  int side = corner ? (c.y > 0 ? (c.x > 0 ? 0 : 1) : (c.x < 0 ? 2 : 3)) : c.x > 0 ? 0 : c.y > 0 ? 1 : c.x < 0 ? 2 : 3;
  return (int(corner ? vAcross.y : vAcross.x) >> (${PAINT_BITS} * side)) & ${(1 << PAINT_BITS) - 1};
}
`

/** At the start of a lit face's weather, before the surface detail: what the face is made of (`groundCode`), and on the terrain the ground drawn across a border gives its colour, its code and whether it is paved (`groundPaved`). */
const FRAGMENT = /* glsl */ `
float groundCode = vCode;
#ifdef WEATHER_LITTER
float groundPaved = vPaved;
if (vAcross.x + vAcross.y > 0.0) {
  vec3 at = detailPoint();
  int paint = borderPaint(vec2(at.x, -at.z));
  if (paint > 0) {
    vec4 ground = BORDER_PAINTS[paint - 1];
    int kind = int(ground.w) / 16;
    diffuseColor.rgb = kind < ${FLOORS.indexOf("litter")} || vAcross.z < 0.5 ? ground.rgb : kind == ${FLOORS.indexOf("litter")} ? vec3(${rgb(FLOOR.litter)}) : vec3(${rgb(FLOOR.undergrowth)});
    groundCode = float(int(ground.w) % 16);
    groundPaved = float(kind == ${FLOORS.indexOf("paved")});
  }
}
#endif
`

/** The borders' GLSL, where the terrain's stages take it (`render/sky/surface`). */
export const BORDER = {
  vertexPars: VERTEX_PARS,
  vertex: VERTEX,
  fragmentPars: FRAGMENT_PARS,
  fragment: FRAGMENT,
} as const
