/**
 * The ghosts over the world, in the post pass: what the see-through cut takes (`render/see-through`)
 * is drawn apart, into its own target, and laid here over the world drawn without it, its shape and
 * its outline still to be read. The player behind it shows clear of it. It stays whole where nothing
 * lies behind it but the inside of a hill or ground far past the player: a hole there shows nothing.
 *
 * @module render/ghosts
 */
import { BASE_ALPHA } from "./see-through.ts"
import { glslFloat as num } from "./sky/uniforms.ts"

/** How much of what is wholly gone still covers the world behind it, a house's own base (`BASE_ALPHA`), and of its outline. */
const KEPT = { face: 0.25, base: 0.06, line: 0.5 } as const
/** A ghost is whole again where what lies behind it is this much farther than the player, m: from `near`, all of it at `far`. */
const PAST = { near: 40, far: 90 } as const

/**
 * GLSL for the post pass, which declares `depthAt`, `uRtSize`, `uDepthRange`, the outline's uniforms
 * and the camera's (`POST_GLSL`): `deeperAround(t, d)` is how much deeper than d the deepest texel beside t lies,
 * as seen with the ghosts, and `ghostOver(c, t, d, player)` lays the ghost at t over the world's texel c (its alpha
 * the scene's) d m deep, the player `player` m deep.
 */
export const GHOST_GLSL = /* glsl */ `
uniform bool uCutOn;
uniform vec3 uCutCentre;
uniform float uCutReach;
uniform sampler2D tGhost;
uniform sampler2D tGhostDepth;
float ghostAt(vec2 t) { return texture2D(tGhostDepth, (t + 0.5) / uRtSize).r * uDepthRange; }
float outerAt(vec2 t) { return uCutOn ? min(ghostAt(t), depthAt(t)) : depthAt(t); }
float deeperAround(vec2 t, float d) {
  return max(
    max(outerAt(t + vec2(1.0, 0.0)), outerAt(t - vec2(1.0, 0.0))),
    max(outerAt(t + vec2(0.0, 1.0)), outerAt(t - vec2(0.0, 1.0)))) - d;
}
void ghostOver(inout vec4 c, vec2 t, inout float d, float player) {
  if (!uCutOn) return;
  float g = ghostAt(t);
  if (g >= uDepthRange - 1.0 || g >= d) return;
  vec3 away = uCutCentre - uCamPos;
  vec2 off = (t + 0.5 - 0.5 * uRtSize) * uTexel - vec2(dot(away, uRight), dot(away, uUp));
  // The player's own texels: an actor's (alpha 2), near their middle.
  if (c.a > 1.9 && c.a < 2.1 && length(off) < uCutReach && abs(d - player) < uCutReach) return;
  vec4 over = texture2D(tGhost, (t + 0.5) / uRtSize);
  bool line = deeperAround(t, g) > uOutlineMetres;
  if (line) over.rgb *= uOutlineDarken;
  float face = abs(c.a - ${num(BASE_ALPHA)}) < 0.1 ? ${num(KEPT.base)} : ${num(KEPT.face)};
  float keep = mix(face, 1.0, smoothstep(${num(PAST.near)}, ${num(PAST.far)}, d - player));
  float left = mix(1.0, line ? max(keep, ${num(KEPT.line)}) : keep, over.a);
  c.rgb = mix(c.rgb, over.rgb, left);
  if (left >= 0.5) d = g;
}
`
