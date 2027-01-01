/**
 * Shine in the lit materials (the graphics settings' Shine): a specular term on the weather
 * variants' direct-light step (`render/sky/surface`), for the key light and the night lights alike
 * (on the roads, the night lights only), quantised to two steps (a half glint and a full one) so it
 * reads as the game's pixels do. The sun and the moon sparkle on the water, whose normal a
 * world-locked hash tilts cell by cell and re-rolls as the sparkle's phase runs (`advanceSparkle`);
 * lamps and headlights streak on wet roads, the highlight stretched toward the camera over the
 * asphalt's grain, and the puddles mirror them whole; the sun glints on the vehicles' bodies,
 * through their own material on the actor program (`uGloss`), and by day on the windows' glass
 * (`render/sky/windows`). Only the water, road, terrain (its paving, as the roads), solid (its glass)
 * and actor variants shine (`SHINE`); off (`uShine`, a uniform the whole frame shares, never a
 * `#define`), they light every fragment as before.
 *
 * @module render/sky/shine
 */
import { Ops } from "@typeonce/ritmo-math"

import { glslFloat as num } from "./uniforms.ts"

/**
 * The sparkle's phase: `hz` ticks a second of sim time, wrapped on `wrap` ticks (a whole number, so a
 * cell's tick runs on across the wrap). Each water cell re-rolls its normal once a tick, at its own
 * offset in it, so a texel turns on or off at most `hz` times a second: WCAG 2.3.1 allows three
 * flashes a second.
 */
export const SPARKLE = { hz: 3, wrap: 64 } as const

/**
 * Each shining variant's highlight (TUNED by eye, 2026-12-18): the half vector within `outer` radians
 * of the shine normal lights the half glint, `half` of the full one, and within `inner` the full
 * glint, the light's colour × `gain`; the angle toward the camera counts `stretch` times shorter (a
 * streak running toward the viewer, as lamps draw on a wet road). A world-locked hash tilts the
 * normal by up to `tilt` (a slope, each way along the map's axes) per `cell` m square. `key` is how
 * much the key light (the sun or the moon) glints, against the night lights' 1.
 */
const WET_ROAD = {
  outer: 0.05,
  inner: 0.025,
  half: 0.35,
  gain: 0.5,
  stretch: 8,
  tilt: 0.03,
  cell: 0.25,
  key: 0,
} as const
const SHINE = {
  water: {
    outer: 0.1,
    inner: 0.05,
    half: 0.35,
    gain: 0.5,
    stretch: 1,
    tilt: 1,
    cell: 0.25,
    key: 1,
  },
  road: WET_ROAD,
  terrain: WET_ROAD,
  actor: { outer: 0.25, inner: 0.1, half: 0.15, gain: 0.4, stretch: 1, tilt: 0, cell: 1, key: 1 },
  // The windows' glass: old panes stand a little off square, each streak on them its own way.
  solid: {
    outer: 0.08,
    inner: 0.035,
    half: 0.35,
    gain: 0.8,
    stretch: 1,
    tilt: 0.15,
    cell: 0.25,
    key: 1,
  },
} as const

type Shining = keyof typeof SHINE

/** Whether the weather variant `variant` shines; the rest are lit as plain Lambert. */
export const isShining = (variant: string): variant is Shining => Object.hasOwn(SHINE, variant)

/** How much a vehicle's body shines: its material's own `uGloss` (every other actor's is 0). */
export const VEHICLE_GLOSS = 1

/** The GLSL defines of a shining variant's highlight, its cones' thresholds as the tangent's square. */
export const shineDefines = (variant: Shining): string => {
  const { outer, inner, half, gain, stretch, tilt, cell, key } = SHINE[variant]
  return [
    "#define SHINE",
    `#define SHINE_OUTER ${num(Ops.tan(outer) ** 2)}`,
    `#define SHINE_INNER ${num(Ops.tan(inner) ** 2)}`,
    `#define SHINE_HALF ${num(half)}`,
    `#define SHINE_GAIN ${num(gain)}`,
    `#define SHINE_STRETCH ${num(stretch)}`,
    `#define SHINE_TILT ${num(tilt)}`,
    `#define SHINE_CELL ${num(cell)}`,
    `#define SHINE_KEY ${num(key)}`,
    `#define SPARKLE_WRAP ${num(SPARKLE.wrap)}`,
    ...(variant === "solid" ? ["#define SHINE_PLAN"] : []),
  ]
    .map((line) => `${line}\n`)
    .join("")
}

/**
 * The fragment's declarations, after the weather helpers: the switch, the sparkle's phase and the
 * material's own gloss; then what the surface block sets for the lights: how much this fragment
 * shines (0: matte), how far the hash tilts its normal, and the normal its highlight takes (view
 * space); and how much the light being added glints (1 for the night lights, but 0 in the windows'
 * glass; `SHINE_KEY` once the key light's loop sets it, `SHINE_KEY_LIGHT`).
 */
export const SHINE_PARS = /* glsl */ `
#ifdef SHINE
uniform bool uShine;
uniform float uSparkle;
uniform float uGloss;
float shineGloss = 0.0;
float shineTilt = 0.0;
vec3 shineNormal = vec3(0.0, 0.0, 1.0);
float shineLight = 1.0;
#endif
`

/**
 * At the head of the key light's loop in three's `lights_fragment_begin`, which runs after the
 * headlights' (spot) and the lamps' (point) loops: from here the light added is the key light's.
 */
export const SHINE_KEY_LIGHT = /* glsl */ `
#ifdef SHINE
		shineLight = SHINE_KEY;
#endif`

/**
 * After three's Lambert light functions: the direct-light step lights the face as Lambert does, then
 * adds the glint, the light's colour × the steps of the half vector's slope off the shine normal (its
 * part toward the camera shrunk by the stretch). Every direct light takes it: the headlights' spots,
 * the street lamps' points and, by `SHINE_KEY`, the key light.
 */
export const SHINE_DIRECT = /* glsl */ `
#ifdef SHINE
void RE_Direct_Shine( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Lambert( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float gloss = shineGloss * shineLight;
  if ( uShine && gloss > 0.0 && dot( geometryNormal, directLight.direction ) > 0.0 ) {
    vec3 h = normalize( directLight.direction + geometryViewDir );
    #ifdef SHINE_PLAN
      vec3 zenith = viewMatrix[1].xyz;
      h = normalize( h - zenith * dot( h, zenith ) );
    #endif
    float up = dot( h, shineNormal );
    vec3 toward = geometryViewDir - shineNormal * dot( geometryViewDir, shineNormal );
    float towardSquared = dot( toward, toward );
    float along = towardSquared > 1e-6 ? dot( h, toward ) * inversesqrt( towardSquared ) : 0.0;
    float sideways = max( 1.0 - up * up - along * along, 0.0 );
    float slope = ( along * along / ( SHINE_STRETCH * SHINE_STRETCH ) + sideways ) / max( up * up, 1e-6 );
    float steps = up > 0.0 ? SHINE_HALF * step( slope, SHINE_OUTER ) + ( 1.0 - SHINE_HALF ) * step( slope, SHINE_INNER ) : 0.0;
    reflectedLight.directDiffuse += directLight.color * ( SHINE_GAIN * gloss * steps );
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Shine
#endif
`

/** In a paved surface's block, after its snow and puddles: wet paving shines by its wetness, off the snow; a puddle is smooth (no grain). */
export const ROAD_SHINE = /* glsl */ `
  shineGloss = PAVED * wet * (1.0 - snow);
  shineTilt = SHINE_TILT * (1.0 - puddle);
`

/**
 * At the end of the surface block, before the lights: the water shines whole and an actor by its
 * material's gloss; then the shine normal, tilted by a hash of its cell (the water's re-rolled each
 * tick of the sparkle's phase, at the cell's own offset in it).
 */
export const SHINE_FRAGMENT = /* glsl */ `
#ifdef SHINE
  #ifdef WEATHER_WATER
    shineGloss = 1.0;
    shineTilt = SHINE_TILT;
  #elif defined( WEATHER_ACTOR )
    shineGloss = uGloss;
  #endif
  #ifdef WEATHER_WINDOWS
    // The face's own: one from derivatives wobbles over it, and speckles a strip that stands at a step's edge.
    shineNormal = normalize(mat3(viewMatrix) * vFaceNormal);
  #else
    shineNormal = normal;
  #endif
  if (uShine && shineGloss > 0.0 && shineTilt > 0.0) {
    #ifdef WEATHER_WINDOWS
      vec2 shineCell = windowStreak;
    #else
      vec2 shineCell = floor(weatherMap / SHINE_CELL);
    #endif
    #ifdef WEATHER_WATER
      float shineTick = mod(floor(uSparkle + 0.5 + 0.5 * weatherLattice(shineCell + vec2(3301.0, 1601.0))), SPARKLE_WRAP);
    #else
      float shineTick = 0.0;
    #endif
    vec2 shineSlope = shineTilt * vec2(weatherLattice(shineCell + vec2(61.0, 7.0) * shineTick + vec2(9001.0, 5003.0)), weatherLattice(shineCell + vec2(29.0, 83.0) * shineTick + vec2(7013.0, 2909.0)));
    shineNormal = normalize(shineNormal + mat3(viewMatrix) * vec3(shineSlope.x, 0.0, shineSlope.y));
  }
#endif
`

/** The sparkle's phase `dt` s of sim time on from `phase`, wrapped; held still where the player asks for less motion (`reduced`). */
export const advanceSparkle = (phase: number, dt: number, reduced: boolean): number =>
  reduced ? phase : (phase + Math.max(0, dt) * SPARKLE.hz) % SPARKLE.wrap
