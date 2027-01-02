/**
 * The see-through cut: what hides the player from the camera turns to a ghost of itself, so they
 * show through it and its shape still reads, as whole obstacles fade in GTA: Chinatown Wars and
 * Stardew Valley (`SeeThrough` in render/see-through-host opens and shuts it). A house goes as a whole, its panes with it, and
 * a tree as a whole; the terrain, with the roads and water on it, and what belongs to no house (a
 * bridge, a city wall) go round the player on screen with a soft edge. A house and a tree keep
 * their base (BASE), and the ground goes only nearer the camera than where the player's sight line first
 * meets it: while none hides them it all stays.
 *
 * Each frame that has a ghost is drawn twice (`PixelView.render`): once without what the cut takes,
 * once only that, its alpha how far it is gone, and the post pass lays the second over the first
 * (`render/ghosts`). The shadow pass draws the whole world, so the cut moves no shadow. Every material
 * reads the cut from the shared `CUT_UNIFORMS` cells, and each variant's rule is a `#define` fixed
 * at compile time, so opening the cut recompiles nothing.
 *
 * @module render/see-through
 */
import { Vector2, Vector3 } from "three"

import { glslFloat as num } from "./sky/uniforms.ts"

/** What the cut takes keeps this many metres of its base, solid and in its colours, as the earth section keeps a tunnel's walls: a house and a tree over the ground they stand on, what belongs to neither over the player's feet. */
export const BASE = 0.5
/** The scene target's alpha on the base of a house that is going: over the actors' 2, as no rain splashes there, and under a ground cover's mark. The ghosts lie fainter over it, so its concrete shows as it is. */
export const BASE_ALPHA = 2.25
/** How many houses can be ghosts at once: a street's row, and those still coming back. */
export const HOUSES = 12
/** The camera layer the ghosts' pass draws: what the cut can take, and the lights. */
export const GHOST_LAYER = 1

/** The cut's uniform cells, held by reference by every material it cuts: write `.value`, never replace the objects. */
export const CUT_UNIFORMS = {
  /** Whether the cut takes anything this frame: the frame is drawn in two passes. */
  uCutOn: { value: false },
  /** Whether the pass being drawn is the ghosts' (only what the cut takes), not the world's (without it). */
  uCutGhosts: { value: false },
  /** The middle of the player's body, three space. */
  uCutCentre: { value: new Vector3() },
  /** Render y of the player's feet. */
  uCutFeet: { value: 0 },
  /** How far the ground and the trees are gone, 0 … 1. */
  uCutOpen: { value: 0 },
  /** How far round the player on screen the ground goes, m. */
  uCutRadius: { value: 1 },
  /** How far from their middle the player's own texels lie at most, m: the ghosts leave them clear (`render/ghosts`). */
  uCutReach: { value: 1 },
  /** How far nearer the camera than the player's middle the terrain, roads and water go, m: far off while no terrain hides them. */
  uCutGround: { value: 1e6 },
  /** The houses that hide the player, each its owner (`ownerOf`, render/buildings/piece; 0: none) and how far it is gone, 0 … 1. */
  uCutHouses: { value: Array.from({ length: HOUSES }, () => new Vector2()) },
}

/** GLSL for the vertex stage: `houseTaken(owner)`, how far the house `owner` is gone (x; −1 for what has none) and the ground it stands on there (y). */
export const HOUSE_GLSL = /* glsl */ `
uniform vec2 uCutHouses[${HOUSES}];
vec2 houseTaken(vec2 owner) {
  if (owner.x < 0.5) return vec2(-1.0, 0.0);
  for (int i = 0; i < ${HOUSES}; i++) if (abs(uCutHouses[i].x - owner.x) < 0.5) return vec2(uCutHouses[i].y, owner.y);
  return vec2(0.0, owner.y);
}
`

/**
 * GLSL for the vertex stage of an instanced tree: `treeTaken(reach, foot, crown, top)`, how far the
 * tree is gone whose crown, `reach` m round, goes from `crown` to `top` over its `foot` (three
 * space): it covers the player's middle on the screen, or nearly, and some of it lies nearer the camera.
 */
export const TREE_GLSL = /* glsl */ `
uniform vec3 uCutCentre;
uniform float uCutOpen;
float treeTaken(float reach, vec3 foot, vec3 crown, vec3 top) {
  if (uCutOpen <= 0.0) return 0.0;
  vec3 c = (viewMatrix * vec4(uCutCentre, 1.0)).xyz;
  vec3 a = (viewMatrix * vec4(foot, 1.0)).xyz;
  vec3 m = (viewMatrix * vec4(crown, 1.0)).xyz;
  vec3 b = (viewMatrix * vec4(top, 1.0)).xyz;
  if (max(a.z, max(m.z, b.z) + reach) <= c.z) return 0.0;
  float off = length(vec2(c.x - 0.5 * (m.x + b.x), c.y - clamp(c.y, min(m.y, b.y), max(m.y, b.y)))) - reach;
  if (c.y > a.y && c.y < m.y) off = min(off, abs(c.x - a.x) - 0.3);
  return uCutOpen * (1.0 - smoothstep(0.6, 1.8, off));
}
`

/**
 * GLSL for a fragment shader that defines `CUT_ABOVE` or `CUT_GROUND`: `cutTaken(at, y, own)` is how
 * far the fragment at view-space `at`, render y `y`, is gone, 0 … 1, `own` its house's or tree's share (−1: it
 * is of none) and the render y of the ground that stands on, and `cutSkips(taken)` whether the pass being drawn leaves it out. The orthographic
 * view's x and y are metres on the screen plane, and its z grows toward the camera.
 */
export const CUT_GLSL = /* glsl */ `
uniform bool uCutOn;
uniform bool uCutGhosts;
uniform vec3 uCutCentre;
uniform float uCutFeet;
uniform float uCutOpen;
uniform float uCutRadius;
uniform float uCutGround;
float cutTaken(vec3 at, float y, vec2 own) {
  if (!uCutOn) return 0.0;
  #ifdef CUT_ABOVE
    if (y <= (own.x < 0.0 ? uCutFeet : own.y) + ${num(BASE)} + 0.02) return 0.0;
    if (own.x >= 0.0) return own.x;
  #endif
  vec3 centre = (viewMatrix * vec4(uCutCentre, 1.0)).xyz;
  float near = at.z - centre.z;
  #ifdef CUT_GROUND
    if (near <= uCutGround) return 0.0;
  #endif
  if (near <= 0.0) return 0.0;
  return uCutOpen * (1.0 - smoothstep(0.45, 1.0, length(at.xy - centre.xy) / uCutRadius));
}
bool cutSkips(float taken) { return uCutGhosts ? taken < 0.02 : taken >= 0.02; }
`
