/**
 * Burnt ground: what the wildfires (src/sim/wildfire.ts) have burnt and are burning, as the lit
 * world shows it. The fires' cells are one small texture that repeats over the map, which the
 * terrain, the ground cover and the trees read where they stand: the ground chars to black earth and
 * grey ash along a ragged edge and glows where it burns, the grass on it burns down to stubble, and
 * a tree loses its leaves face by face and blackens. So a fire spreads with no chunk built again and
 * no light added. `applyBurns` writes the texture as the fires go on.
 *
 * @module render/sky/burns
 */
import { Color, DataTexture, LinearFilter, RepeatWrapping, RGFormat, UnsignedByteType } from "three"

import { STEP } from "../../sim/schema.ts"
import { type Fire, FIRE_CELL } from "../../sim/wildfire.ts"
import { PALETTE } from "../palette.ts"
import { glslFloat as num, phaseLocked } from "./uniforms.ts"

/** The texture's side, cells: it repeats every 1024 m, past twice what burns round the player (`MENDS_BEYOND`), so no fire shows twice. */
const SIDE = 256
/** Over this first share of its time a cell chars, and over the last it stops glowing. */
const CHARS = 0.6,
  DIES = 0.35
/** The texture is written at most this often while something burns, sim s. */
const EVERY = 0.1

const texels = new Uint8Array(2 * SIDE * SIDE)
const texture = new DataTexture(texels, SIDE, SIDE, RGFormat, UnsignedByteType)
texture.wrapS = texture.wrapT = RepeatWrapping
texture.magFilter = texture.minFilter = LinearFilter
texture.needsUpdate = true

/** The burns' uniform cell: how charred each cell is (red) and how it glows (green), 0..1. */
export const BURNS_UNIFORMS = { uBurns: { value: texture } }

const at = ({ i, j }: { readonly i: number; readonly j: number }): number =>
  2 * ((j & (SIDE - 1)) * SIDE + (i & (SIDE - 1)))

/** How charred a cell alight from `lit` to `out` is at `step` and how it glows, 0..1 each. */
export const burntBy = (
  { lit, out }: { readonly lit: number; readonly out: number },
  step: number,
): readonly [char: number, glow: number] => {
  const u = Math.min(1, Math.max(0, (step - lit) / (out - lit)))
  return [Math.min(1, u / CHARS), Math.min(1, u * 8, (1 - u) / DIES)]
}

const NONE: Fire = { burning: [], burnt: [] }
/** What the texture holds: the fires it was last written from and when, sim s. */
let drawn: { readonly fire: Fire; readonly now: number } = { fire: NONE, now: 0 }

/** Writes `fire` at sim time `now` (s) into the texture: at most every `EVERY` s while something burns, and not at all while nothing changes. */
export const applyBurns = (fire: Fire, now: number): void => {
  const was = drawn.fire,
    still = fire.burning.length === 0
  if (fire === was && (still || Math.abs(now - drawn.now) < EVERY)) return
  drawn = { fire, now }
  if (still && fire.burnt.length + was.burning.length + was.burnt.length === 0) return
  texels.fill(0)
  for (const cell of fire.burnt) texels[at(cell)] = 255
  for (const cell of fire.burning) {
    const [char, glow] = burntBy(cell, now / STEP.dt),
      k = at(cell)
    texels[k] = 255 * char
    texels[k + 1] = 255 * glow
  }
  texture.needsUpdate = true
}

const linear = (hex: number): string => {
  const c = new Color(hex)
  return `vec3(${num(c.r)}, ${num(c.g)}, ${num(c.b)})`
}

/** GLSL any stage declares to read the burns at a map point (x, y): how charred, how glowing. */
export const BURNS_PARS = /* glsl */ `
uniform sampler2D uBurns;
vec2 burnsAt(vec2 map) { return textureLod(uBurns, map / ${num(SIDE * FIRE_CELL)}, 0.0).rg; }
`

/**
 * GLSL for a burning ground's fragment, after its surface detail and before its wet and snow: black
 * earth with patches of ash, its edge as ragged as the land covers', and embers where it burns,
 * lighting the ground round them.
 */
export const BURNS_GROUND = /* glsl */ `
{
  vec2 burns = burnsAt(weatherMap);
  if (burns.x + burns.y > 0.0) {
    float coarse = weatherNoise(weatherMap + vec2(127.0, 311.0), 1.9), fine = weatherNoise(weatherMap + vec2(53.0, 17.0), 0.5);
    // Ragged at a burn's edge, whole inside it.
    float ragged = burns.x + 4.0 * burns.x * (1.0 - burns.x) * (0.3 * coarse + 0.2 * fine);
    float charred = smoothstep(0.44, 0.54, ragged);
    vec3 burnt = mix(${linear(PALETTE.outline)}, ${linear(PALETTE.stoneGrey)} * 0.55, step(0.35, 0.6 * coarse + 0.5 * fine) * 0.7);
    // The ash is pale only once it has cooled.
    diffuseColor.rgb = mix(diffuseColor.rgb, burnt * (1.0 - 0.8 * burns.y), 0.96 * charred);
    float flicker = 0.75 + 0.25 * sin(uTime * ${num(phaseLocked(9.4))} + 9.0 * coarse);
    vec3 fire = vec3(1.0, 0.22, 0.03) / uExposure;
    totalEmissiveRadiance += fire * burns.y * flicker * (0.35 * diffuseColor.rgb + 0.9 * smoothstep(0.25, 0.6, fine + 0.3 * coarse) * charred);
  }
}
`

/** GLSL before a tree's season: where its twigs are, which the season hides in leaf. */
export const BURNS_TREE_TWIGS = "vec3 twig = transformed;"
/** GLSL after a tree's season: in a burn its leaves go face by face and bare its twigs, an evergreen's crown drawing in to a charred spindle instead. The drawn tree and its shadow. */
export const BURNS_TREE_SHAPE = /* glsl */ `
float charred = 0.0;
#ifdef USE_INSTANCING
  charred = burnsAt(vec2(instanceMatrix[3].x, -instanceMatrix[3].z)).x;
  #ifdef USE_INSTANCING_COLOR
  if (charred > 0.3 && leaf < 0.5 && canopy > 0.5) transformed = twig;
  if (charred > 0.0 && leaf > 0.5) {
    if (seasonKind() == 0) transformed.xz *= 1.0 - 0.55 * charred;
    else if (fract(sin(float(gl_VertexID / 3) * 12.9898 + instanceMatrix[3].x) * 43758.5453) < 1.25 * charred) transformed = vec3(0.0);
  }
  #endif
#endif
`

/** GLSL after a tree's colour: charred black. */
export const BURNS_TREE_COLOUR = /* glsl */ `
#ifdef USE_COLOR
  vColor.rgb = mix(vColor.rgb, ${linear(PALETTE.outline)} * 1.6, 0.94 * charred);
#endif
  if (charred > 0.2) vBlossom = vec3(0.0);
`
