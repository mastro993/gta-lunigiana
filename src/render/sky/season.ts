/**
 * The season on the trees and the wood floor, in their shaders: each frame the sky host writes the
 * day's fronts (`seasonOn` in sim/sky/leaves) into `SEASON_UNIFORMS`, and each tree's vertex shader
 * works out from its own `leafPhase` (its phase height, draw and kind, an instance attribute built
 * with its chunk) how many days ago it met each front, as `since` does: out of leaf its leaves
 * shrink away (a marcescent oak's turn to its dead ones instead), fresh after its leaf-out they are
 * lighter, from the colouring they turn face by face to its kind's autumn colour, and a chestnut's
 * blossom face by face round its flowering. The wood floor shows its litter while the broadleaf
 * over it is out of leaf (`litter`, a terrain attribute). The days move the fronts, so the woods
 * change with no chunk built again, and every rule stays in one program per variant.
 *
 * @module render/sky/season
 */
import { Color, Vector2 } from "three"

import { type Season, SEASONAL, seasonal } from "../../sim/sky/leaves.ts"
import { PALETTE } from "../palette.ts"
import { glslFloat as num } from "./uniforms.ts"

/** Days the new leaves stay lighter after leaf-out, darkening to the summer's (a design value: MeteoSwiss holds no "leaves fully unfolded"). */
const FRESH = 21
/** The new leaves' colour over the summer's, linear: a lighter, yellower green (a design value). */
const FRESH_LEAF = new Color(1.35, 1.45, 0.8)
/** Days either side of the colouring a crown's faces turn over, half of them by its day (a design value). */
const TURNING = 10
/**
 * The chestnut's flowers, by face: the first open `opens` days before full flowering (MeteoSwiss's start of flowering, 9 days
 * before it), the last `opens` after, each open `lasts` days (a design value: no network holds the flowering's end).
 */
const BLOSSOM = { opens: 9, lasts: 12 } as const
/**
 * The oak's on the broadleaf's crown (linear): the medians of the Turkey and downy oak woods below
 * 400 m over the chestnut woods' (400–800 m) on Regione Toscana's 2023 summer flight (rt_ofc.5k23,
 * CC BY 4.0), 111 oak patches against 122 chestnut ones, each pair as `PALETTE.conifer`'s.
 */
const OAK = new Color(0.9, 0.95, 1.11)

/** Each deciduous kind's autumn colour, in `SEASONAL`'s order. */
const AUTUMN = {
  beech: PALETTE.autumnBeech,
  broadleaf: PALETTE.autumnBroadleaf,
  oak: PALETTE.autumnOak,
  poplar: PALETTE.autumnPoplar,
  willow: PALETTE.autumnWillow,
} as const

/** Where the season stands until the first frame writes it: every crown in its summer leaves. */
const SUMMER = { up: new Vector2(1e4, 1e-3), down: new Vector2(1e4, -1e-3) } as const

/** The season's uniform cells, each front its (height m a.s.l., m a day): write `.value`, never replace the objects. */
export const SEASON_UNIFORMS = {
  /** Each deciduous kind's leaf-out, in `SEASONAL`'s order. */
  uLeafOut: { value: SEASONAL.map(() => SUMMER.up.clone()) },
  /** The colouring. */
  uLeafColour: { value: SUMMER.down.clone() },
  /** The leaf fall. */
  uLeafFall: { value: SUMMER.down.clone() },
  /** The chestnut's full flowering. */
  uFlowering: { value: new Vector2(-1e4, 1e-3) },
}

/** Writes the day's fronts into `SEASON_UNIFORMS`: the sky host calls it once per frame. */
export const applySeason = (season: Season): void => {
  const u = SEASON_UNIFORMS
  SEASONAL.forEach((kind, k) => u.uLeafOut.value[k]!.set(season.out[kind].z, season.out[kind].rate))
  u.uLeafColour.value.set(season.colour.z, season.colour.rate)
  u.uLeafFall.value.set(season.fall.z, season.fall.rate)
  u.uFlowering.value.set(season.flowering.z, season.flowering.rate)
}

/** A marcescent oak's bit in a tree's season code (`seasonCode`). */
const MARCESCENT_BIT = 8
/** A chestnut's bit in a tree's season code. */
const CHESTNUT_BIT = 16
/**
 * A tree's season code, its `leafPhase`'s third value: its kind's place in `SEASONAL` plus 1 (0: no
 * season, an evergreen or a snag), plus the bits of a marcescent oak and of a chestnut.
 */
export const seasonCode = (kind: string, marcescent: boolean, chestnut: boolean): number =>
  seasonal(kind)
    ? SEASONAL.indexOf(kind) + 1 + (marcescent ? MARCESCENT_BIT : 0) + (chestnut ? CHESTNUT_BIT : 0)
    : 0

const vec3 = (hex: number, by = new Color(1, 1, 1)): string => {
  const c = new Color(hex).multiply(by)
  return `vec3(${num(c.r)}, ${num(c.g)}, ${num(c.b)})`
}

/** GLSL for a vertex stage: the fronts, and `seasonSince` (sim/sky/leaves's `since`). */
const PARS = /* glsl */ `
uniform vec2 uLeafOut[${SEASONAL.length}];
uniform vec2 uLeafColour;
uniform vec2 uLeafFall;
uniform vec2 uFlowering;
float seasonSince(vec2 front, float z, float draw) { return (front.x - z) / front.y - draw; }
`

/** GLSL a tree's vertex stage declares, drawn or in its shadow: its weights and phase, and whether its leaves are off. */
export const TREE_SEASON_PARS = /* glsl */ `
${PARS}
attribute float leaf;
attribute vec3 leafPhase;
int seasonKind() { return int(leafPhase.z + 0.5) & 7; }
bool seasonMarcescent() { return (int(leafPhase.z + 0.5) & ${MARCESCENT_BIT}) != 0; }
// Whether the tree wears its leaves today (its kind's leaf-out met, the leaf fall not yet).
bool seasonInLeaf() {
  int kind = seasonKind();
  return kind == 0 || (seasonSince(uLeafOut[kind - 1], leafPhase.x, leafPhase.y) >= 0.0 && seasonSince(uLeafFall, leafPhase.x, leafPhase.y) < 0.0);
}
`

/** GLSL after the trunk's cut, drawn or in its shadow: a tree out of leaf has no leaves, but a marcescent oak keeps its dead ones. */
export const TREE_SEASON_SHAPE = /* glsl */ `
#ifdef USE_INSTANCING
  if (leaf > 0.5 && !seasonInLeaf() && !seasonMarcescent()) transformed = vec3(0.0);
#endif
`

/** GLSL after the shape, the drawn tree only: its leaves' colour today, times its tint (the instance colour). */
export const TREE_SEASON_COLOUR = /* glsl */ `
#if defined( USE_INSTANCING ) && defined( USE_COLOR )
{
  int kind = seasonKind();
  if (kind > 0 && leaf > 0.5) {
    const vec3 autumn[${SEASONAL.length}] = vec3[${SEASONAL.length}](${SEASONAL.map((kind) => vec3(AUTUMN[kind])).join(", ")});
    float z = leafPhase.x, draw = leafPhase.y;
    // A face's own draws, the same every frame: its colouring's and its blossom's.
    vec2 face = floor(instanceMatrix[3].xz) + vec2(131.0 * float(gl_VertexID / 3), 0.0);
    float turns = ${num(TURNING)} * weatherLattice(face);
    float opens = ${num(BLOSSOM.opens)} * weatherLattice(face + vec2(0.0, 977.0));
    vec3 c = color;
    if (kind == ${SEASONAL.indexOf("oak") + 1}) c *= ${vec3(0xffffff, OAK)};
    if (!seasonInLeaf()) c = ${vec3(PALETTE.oakDead)};
    else {
      float green = seasonSince(uLeafOut[kind - 1], z, draw);
      c *= mix(vec3(1.0), ${vec3(0xffffff, FRESH_LEAF)}, clamp(1.0 - green / ${num(FRESH)}, 0.0, 1.0));
      float flowering = seasonSince(uFlowering, z, draw) - opens;
      if ((int(leafPhase.z + 0.5) & ${CHESTNUT_BIT}) != 0 && flowering >= 0.0 && flowering < ${num(BLOSSOM.lasts)}) c = ${vec3(PALETTE.blossom)};
      if (seasonSince(uLeafColour, z, draw) >= turns) c = autumn[kind - 1];
    }
    vColor.rgb = c;
    #ifdef USE_INSTANCING_COLOR
      vColor.rgb *= instanceColor.rgb;
    #endif
  }
}
#endif
`

/** GLSL a terrain's vertex stage declares: each vertex's floor out of leaf (rgb, linear) and its cell's height (m a.s.l.). */
export const FLOOR_SEASON_PARS = /* glsl */ `
${PARS}
attribute vec4 litter;
`

/** GLSL after the terrain's colour: its floor out of leaf while the broadleaf at its height is (with no draw: the wood's middle tree). */
export const FLOOR_SEASON = /* glsl */ `
#ifdef USE_COLOR
  if (seasonSince(uLeafOut[${SEASONAL.indexOf("broadleaf")}], litter.w, 0.0) < 0.0 || seasonSince(uLeafFall, litter.w, 0.0) >= 0.0) vColor.rgb = litter.rgb;
#endif
`
