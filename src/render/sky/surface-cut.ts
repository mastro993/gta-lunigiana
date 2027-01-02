/**
 * What the lit world's shaders (`render/sky/surface`) leave undrawn so that the player stays in
 * sight: the ghosts of what hides them (`render/see-through`), the hill over their tunnel
 * (`render/underground/section`), and the terrain inside a tunnel's throat (`render/throats`).
 *
 * @module render/sky/surface-cut
 */
import { Color } from "three"

import { PALETTE } from "../palette.ts"
import { BASE_ALPHA, CUT_GLSL, HOUSE_GLSL, TREE_GLSL } from "../see-through.ts"
import { THROAT_GLSL } from "../throats.ts"
import { GRAIN_GLSL } from "../underground/grain.ts"
import { SECTION_GLSL } from "../underground/section.ts"
import { TRUNK_CODE } from "./trunk.ts"
import { glslFloat as num } from "./uniforms.ts"

/** The concrete of a cut house's base, linear. */
const CONCRETE = new Color(PALETTE.baseConcrete)

/** GLSL before the vertex stage's `main`: `vCutOwn`, how far the fragment's own house or tree is gone (x; −1: it is of none; 2: the section takes the tree) and the ground that stands on (y). */
export const CUT_VERTEX_PARS = /* glsl */ `
#ifdef CUT_ABOVE
varying vec2 vCutOwn;
#ifdef WEATHER_TREE
${TREE_GLSL}
${SECTION_GLSL}
#else
attribute vec2 owner;
${HOUSE_GLSL}
#endif
#endif
`

/** GLSL of the vertex stage, inside a block after `vWeatherWorld` is set: sets `vCutOwn`. */
export const CUT_VERTEX = /* glsl */ `
#ifdef CUT_ABOVE
  #ifndef WEATHER_TREE
    vCutOwn = houseTaken(owner);
  #elif defined( USE_INSTANCING )
    float crownReach = length(instanceMatrix[0].xyz);
    vec3 crown = instanceMatrix[3].xyz, top = crown + instanceMatrix[1].xyz;
    float stem = (1.0 - length(instanceMatrix[2].xyz) / crownReach) / ${TRUNK_CODE};
    vec3 foot = crown - max(stem, 0.0) * instanceMatrix[1].xyz;
    vec3 back = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
    // The earth section takes a tree whole: by its foot, or by any of it before the trench.
    bool taken = sectionTakes(foot, back) || overTrench(crown, back, uSectionOpen.y) || overTrench(top, back, uSectionOpen.y);
    vCutOwn = vec2(taken ? 2.0 : treeTaken(crownReach, foot, crown, top), foot.y);
  #else
    vCutOwn = vec2(0.0);
  #endif
#endif
`

/** GLSL before the fragment stage's `main`. */
export const CUT_FRAGMENT_PARS = /* glsl */ `
${SECTION_GLSL}
#if defined( CUT_ABOVE ) || defined( CUT_GROUND )
${CUT_GLSL}
#endif
#ifdef CUT_ABOVE
varying vec2 vCutOwn;
#ifndef WEATHER_TREE
${GRAIN_GLSL}
// The base of a house the cut takes, at "at": dark concrete in the earth section's grain, its gravel, the cracks over it and, every 4 m, the joints between its pours.
vec3 cutConcrete(vec3 at, vec3 normal) {
  vec2 p = floor((normal.y > 0.5 ? at.xz : vec2(at.x - at.z, at.y)) * 8.0) / 8.0;
  vec3 c = vec3(${num(CONCRETE.r)}, ${num(CONCRETE.g)}, ${num(CONCRETE.b)}) * (0.78 + 0.3 * sectionNoise(p * 0.45) + 0.14 * sectionNoise(p * 2.3));
  c *= 1.0 + 0.35 * sectionStone(p, 0.55, 0.35) - 0.25 * sectionStone(p + 31.0, 0.8, 0.25);
  vec2 pour = abs(fract((p + 0.5 * sectionNoise(p * 0.3)) / 4.0) - 0.5) * 4.0;
  float crack = abs(sectionNoise(p * 0.5 + 57.0) + 0.25 * sectionNoise(p * 1.7) - 0.62);
  return c * (min(pour.x, pour.y) < 0.07 ? 0.6 : crack < 0.016 ? 0.55 : 1.0);
}
#endif
#endif
#ifdef CLIP_THROATS
${THROAT_GLSL}
#endif
`

/**
 * Drops a fragment the earth section takes (`render/underground/section`; an actor only where it stands on the hill, never in the trench), one the
 * see-through cut leaves to the frame's other pass (`render/see-through`), and the terrain's inside a throat (`render/throats`).
 */
export const CUT_FRAGMENT = /* glsl */ `
#ifdef WEATHER_TREE
  if (vCutOwn.x > 1.5) discard;
#elif defined( WEATHER_ACTOR )
  if (overSection(vWeatherWorld)) discard;
#else
  #ifdef WEATHER_ASPECT
    if (sectionTakesGround(vWeatherWorld, vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z))) discard;
  #else
    if (sectionTakes(vWeatherWorld, vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z))) discard;
  #endif
#endif
#if defined( CUT_ABOVE ) || defined( CUT_GROUND )
  #ifdef CUT_ABOVE
    float cutShare = cutTaken(-vViewPosition, vWeatherWorld.y, vCutOwn);
  #else
    float cutShare = cutTaken(-vViewPosition, vWeatherWorld.y, vec2(-1.0, 0.0));
  #endif
  if (cutSkips(cutShare)) discard;
#endif
#ifdef CLIP_THROATS
  if (inThroat(vWeatherWorld)) discard;
#endif
`

/** GLSL once the fragment's colour is settled and `weatherSun` with it: the base of a house the cut takes turns to concrete as it goes, which no snow or rain reaches, in the sky's light alone. */
export const CUT_BASE = /* glsl */ `
#if defined( CUT_ABOVE ) && !defined( WEATHER_TREE )
  if (!uCutGhosts && vCutOwn.x > 0.0) {
    diffuseColor.rgb = mix(diffuseColor.rgb, cutConcrete(vWeatherWorld, weatherNormal), vCutOwn.x);
    weatherSun *= 1.0 - vCutOwn.x;
  }
#endif
`

/** GLSL after the fragment's alpha is written: a ghost's how far it is gone, and the things' in the trench the actors' 2, as no rain splashes there, and a cut house's base its own. */
export const CUT_ALPHA = /* glsl */ `
#if defined( CUT_ABOVE ) || defined( CUT_GROUND )
  if (uCutGhosts) gl_FragColor.a = cutShare;
  else if (underSection(vWeatherWorld) > 0.5) gl_FragColor.a = 2.0;
  #if defined( CUT_ABOVE ) && !defined( WEATHER_TREE )
  else if (vCutOwn.x > 0.0) gl_FragColor.a = ${num(BASE_ALPHA)};
  #endif
#endif
`
