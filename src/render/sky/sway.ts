/**
 * How the trees bend: in the wind, a gust front rolling across the woods as fast as the wind blows
 * (`rollGusts`), and away from a blast (`render/sky/shoves`). The tree's vertex shader runs
 * `TREE_SWAY` after its rest pose; `applySway` writes the frame's wind.
 *
 * @module render/sky/sway
 */
import type { Vector3 } from "three"

import { SHOVE_PARS } from "./shoves.ts"
import { glslFloat as num, SKY_UNIFORMS } from "./uniforms.ts"

/**
 * How far the wind bends a crown's top (its `bend` weight 1), its sway amplitude: none below `from`
 * m/s at the focus, then `perMs` m per m/s, at most `most` m in a storm, twice that at a gust's peak
 * in a full crosswind (design values; until #150 a crown moved whole, 0.12 m at most).
 */
const SWAY = { from: 2, perMs: 0.03, most: 0.6 } as const
/** How far the canopies lean downwind on screen, in sway amplitudes, at full crosswind. */
const LEAN = 0.5
/**
 * The canopies' two gusts, whole turns of each as the front's phase runs once through FRONT_WRAP:
 * the second turns 296 times for the first's 162, so the front keeps its shape and runs on across
 * the wrap (in a wind of 10.8 m/s, 1.7 and 3.1 rad/s; design values).
 */
const GUST_TURNS = [162, 296] as const
/**
 * A gust front the wind carries downwind at its own speed: the first gust's wavelength along the
 * wind, m (the second's 162/296 of it), and each tree's jitter on it, rad of the first gust, about
 * ±4 m of the front (design values).
 */
const GUST_FRONT = { wavelength: 40, jitter: 0.6 } as const
/** The gust front's phase along the wind, rad of the first gust a metre downwind. */
const FRONT_PER_M = (2 * Math.PI) / GUST_FRONT.wavelength
/** `rollGusts` wraps the front's phase on this, rad of the first gust: both gusts turn whole times in it. */
const FRONT_WRAP = 2 * Math.PI * GUST_TURNS[0]
/** How far a tree bends against a broadleaf in leaf: an evergreen (a conifer, pine, olive or holm oak) half as far, a bare deciduous tree's branches half as far again (design values). */
const BENDS = { evergreen: 0.5, bare: 1.5 } as const

/** GLSL a tree's vertex stage declares for `TREE_SWAY`. */
export const SWAY_PARS = /* glsl */ `
uniform float uSway;
uniform float uSwayLean;
uniform float uTexelsPerMetre;
uniform vec3 uSwayAxis;
uniform vec3 uDownwind;
uniform float uGustShift;
attribute float bend;
${SHOVE_PARS}
`

/**
 * GLSL after a tree's rest pose: its bend. Each vertex moves by its `bend` weight (0 up to the crown's
 * base, 1 at its top: render/tree-models) times how far its tree's kind bends (`BENDS`) and gust, in whole
 * texels of its own along the camera's right, so a crown shears in texel steps (the static world
 * never shimmers) and the trunk under its base stays; a blast's shove besides, every way, smooth and
 * soon over. The move is converted back into the model's
 * frame through its turned, leaned and scaled axes (the instance matrix is R·S: each axis i takes
 * mᵢ·w / |mᵢ|², so a leaning crown taller than it is wide moves level). The gust's phase runs
 * with the tree's place downwind (`GUST_FRONT`) and the front's phase the wind carries on at its
 * speed (`rollGusts`), so a gust rolls across the woods as fast as the wind blows, and as the wind
 * turns the front swings round the player. A felled tree lies still. The shadow pass draws the rest pose.
 */
export const TREE_SWAY = /* glsl */ `
#if defined( WEATHER_TREE ) && defined( USE_INSTANCING )
{
  vec3 root = instanceMatrix[3].xyz;
  float lag = ${num(GUST_FRONT.jitter)} * weatherLattice(floor(root.xz)) - ${num(FRONT_PER_M)} * dot(root, uDownwind) + uGustShift;
  float gust = uSwayLean + sin(lag) + 0.5 * sin(${num(GUST_TURNS[1] / GUST_TURNS[0])} * lag);
  float bends = 1.0;
  #ifdef USE_INSTANCING_COLOR
    bends = seasonKind() == 0 ? ${num(BENDS.evergreen)} : seasonInLeaf() || seasonMarcescent() ? 1.0 : ${num(BENDS.bare)};
  #endif
  float texels = floor(uSway * bends * bend * gust * uTexelsPerMetre + 0.5);
  mat3 m = mat3(instanceMatrix);
  vec3 w = uSwayAxis * (texels / uTexelsPerMetre);
  if (uShoveCount > 0) {
    // A small crown gives less, in metres, than a tall one.
    vec2 thrown = bend * min(1.0, 0.16 * length(m[1])) * blastShove(root.xz);
    w += vec3(thrown.x, -0.3 * length(thrown), thrown.y);
  }
  // A felled tree lies still.
  w *= step(0.7 * length(m[1]), m[1].y);
  transformed += vec3(dot(m[0], w) / dot(m[0], m[0]), dot(m[1], w) / dot(m[1], m[1]), dot(m[2], w) / dot(m[2], m[2]));
}
#endif
`

/** The way `wind` (m/s, sim frame) blows, a unit vector in three space (0 in still air), into `out`. */
const downwindOf = (wind: { readonly x: number; readonly y: number }, out: Vector3): Vector3 => {
  const speed = Math.hypot(wind.x, wind.y),
    toward = speed > 0 ? 1 / speed : 0
  // Three x is east, three z is south.
  return out.set(wind.x * toward, 0, -wind.y * toward)
}

/** Writes the frame's wind at the focus (m/s, sim frame), the gust front's phase and the view's axis and zoom into the uniforms. */
export const applySway = (s: {
  readonly wind: { readonly x: number; readonly y: number }
  readonly gustShift: number
  readonly texelsPerMetre: number
  readonly viewRight: { readonly x: number; readonly y: number; readonly z: number }
}): void => {
  const u = SKY_UNIFORMS
  u.uSway.value = Math.min(
    SWAY.most,
    SWAY.perMs * Math.max(0, Math.hypot(s.wind.x, s.wind.y) - SWAY.from),
  )
  downwindOf(s.wind, u.uDownwind.value)
  u.uGustShift.value = s.gustShift
  // The wind's share along the camera's right.
  u.uSwayLean.value = LEAN * u.uDownwind.value.dot(s.viewRight)
  u.uSwayAxis.value.set(s.viewRight.x, s.viewRight.y, s.viewRight.z)
  u.uTexelsPerMetre.value = s.texelsPerMetre
}

/** The gust front as `rollGusts` left it: the way the wind blew (three space) and the front's phase, rad of the first gust. */
export interface GustFront {
  readonly downwind: Vector3
  shift: number
}

/**
 * Carries the gust front `dt` sim seconds on downwind at the speed of the wind at the focus (m/s,
 * sim frame), turns it to that wind and shifts it so a tree at `focus` (three space) keeps its
 * gust, in float64, wrapped into [0, FRONT_WRAP); returns the front's phase. Turned round the map's
 * origin, a turning wind would sweep the gusts of the trees kilometres from it through many turns a
 * second; round the player, those on screen move at most about 2.5 rad/s per 100 m from the focus
 * as a breeze turns about at sunrise.
 */
export const rollGusts = (
  front: GustFront,
  wind: { readonly x: number; readonly y: number },
  focus: { readonly x: number; readonly y: number; readonly z: number },
  dt: number,
): number => {
  const was = front.downwind.dot(focus),
    carried = Math.hypot(wind.x, wind.y) * dt
  const shift =
    front.shift + FRONT_PER_M * (carried + downwindOf(wind, front.downwind).dot(focus) - was)
  front.shift = ((shift % FRONT_WRAP) + FRONT_WRAP) % FRONT_WRAP
  return front.shift
}
