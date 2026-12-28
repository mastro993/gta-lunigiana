/**
 * Rain splashes (the graphics settings' Weather detail, Low and High): drops bursting on the ground,
 * drawn in the post pass (`pipeline.ts`) after the depth effects and before the atmosphere, with no
 * geometry.
 *
 * - Where: texels on a face turned up (the normal from depth, `depth-effects.ts`): ground, roads,
 *   roofs and decks; not walls, nor a texel the outlines darkened (a roof's edge stays a line).
 *   Only texels of alpha 1, or just over it (wet paving, `PAVED_MARK`): the water that mirrors
 *   draws its own rain rings and marks itself by its mirror share, under 1 (`render/sky/water-shader`), and the actor variant (people, animals,
 *   vehicles, trains, and the blood pools, crossing arms and blast debris that share their
 *   material) writes 2 (`ACTOR_ALPHA`, `render/sky/surface`), as a moving roof would carry its
 *   texels through the world's cells and re-roll them every frame. The water's rings, foam and streaks
 *   mirror nothing, so a splash can land on them, and comes and goes with a ring.
 * - Which: each world cell of `SPLASH.cell` m, keyed by the texel's world point (exact from the
 *   depth: the camera is orthographic), splashes in a tick when an integer hash of the cell and the
 *   tick falls under the rain's share (`splashShare`, from the rain at the focus). The hash is
 *   integer arithmetic, the same on every GPU, and the world cell keeps a splash where it fell as the
 *   view scrolls.
 * - When: on the water sparkle's phase (`advanceSparkle` in render/sky/shine), each cell at its own
 *   offset in the tick, so a texel turns on or off at most 3 times a second of sim time (WCAG 2.3.1),
 *   and the splashes hold still where the player asks for less motion.
 * - How: a splash lightens its texel, at least to the sky's light on a white face, so it shows on
 *   a dark road as on a pale roof, at night too (the exposure lifts it with the rest), and more
 *   under a lamp.
 *
 * Off, or with no rain, the pass taps nothing (a uniform the whole frame shares, so the switch
 * compiles nothing); only a cell that splashes reads its neighbours' depths for its normal.
 *
 * @module render/splashes
 */
import { PAVED_MARK } from "./reflections.ts"
import { SPARKLE } from "./sky/shine.ts"

/** The switch's cell, and this frame's rain share and phase, which the sky host writes: the post pass holds them by reference, so write `.value` only. */
export const makeSplashes = () => ({
  uSplashes: { value: false },
  /** The share of up-facing cells that splash in a tick (`splashShare`). */
  uSplashShare: { value: 0 },
  /** The ticks' phase: the water sparkle's (`advanceSparkle`). */
  uSplashPhase: { value: 0 },
})
/** One view's rain splashes. */
export type Splashes = ReturnType<typeof makeSplashes>

/**
 * The splashes (TUNED by eye): a world cell is `cell` m square; a face splashes where its normal's
 * up part is at least `up` (about 37° of slope); at the rain `at` mm/h a share `share` of the cells
 * splash in a tick, growing as the rate^`power`, at most `most`; a splash lifts its texel `lift`
 * times, and at least to `sky` × the sky's light on a white face.
 */
const SPLASH = {
  cell: 0.25,
  up: 0.8,
  at: 10,
  share: 0.02,
  power: 0.5,
  most: 0.05,
  lift: 1.8,
  sky: 1,
} as const

/** The share of the up-facing cells that splash in a tick under `rain` mm/h at the focus. */
export const splashShare = (rain: number): number =>
  rain > 0 ? Math.min(SPLASH.most, SPLASH.share * (rain / SPLASH.at) ** SPLASH.power) : 0

/** Writes this frame's splashes for `rain` mm/h at the focus and the sparkle's `phase` into `splashes`' cells, on or off. */
export const writeSplashes = (splashes: Splashes, rain: number, phase: number): void => {
  splashes.uSplashShare.value = splashShare(rain)
  splashes.uSplashPhase.value = phase
}

const glsl = (v: number): string => v.toFixed(4)

/**
 * The GLSL: the cells' uniforms and `vec3 rainSplashes(vec4 c, vec2 t, float d, bool outlined)`,
 * the colour of target texel `t` (at depth-buffer distance `d`; its alpha 1 but on water and
 * paving that mirror and on actors) with a splash where one falls this tick, none on a texel the outlines
 * darkened. The including shader declares `uRtSize`, `uDepthRange`, `POST_GLSL`'s
 * camera uniforms and `uSkyColor` (`sky/post.ts`), and `DEPTH_GLSL`'s `slopesAt` and `normalOf`
 * (`depth-effects.ts`).
 */
export const SPLASHES_GLSL = /* glsl */ `
  uniform bool uSplashes;
  uniform float uSplashShare;
  uniform float uSplashPhase;

  // pcg3d (Jarzynski and Olano 2020): three well-mixed 32-bit hashes of three integers.
  uvec3 splashHash(ivec3 v) {
    uvec3 u = uvec3(v) * 1664525u + 1013904223u;
    u.x += u.y * u.z; u.y += u.z * u.x; u.z += u.x * u.y;
    u ^= u >> 16u;
    u.x += u.y * u.z; u.y += u.z * u.x; u.z += u.x * u.y;
    return u;
  }
  // A hash's top 24 bits as a number in [0, 1).
  float splashUnit(uint h) { return float(h >> 8u) / 16777216.0; }

  vec3 rainSplashes(vec4 c, vec2 t, float d, bool outlined) {
    if (!uSplashes || uSplashShare <= 0.0 || c.a < 1.0 || c.a >= ${PAVED_MARK.under} || outlined || d > uDepthRange - 1.0) return c.rgb;
    vec2 plane = (t + 0.5 - 0.5 * uRtSize) * uTexel;
    vec3 p = uCamPos + uRight * plane.x + uUp * plane.y - uBack * (1.0 + d);
    ivec2 cell = ivec2(floor(p.xz / ${glsl(SPLASH.cell)}));
    float tick = mod(floor(uSplashPhase + splashUnit(splashHash(ivec3(cell, 0)).x)), ${glsl(SPARKLE.wrap)});
    if (splashUnit(splashHash(ivec3(cell, int(tick) + 1)).y) >= uSplashShare) return c.rgb;
    if (normalOf(slopesAt(t, d)).y < ${glsl(SPLASH.up)}) return c.rgb;
    return max(c.rgb * ${glsl(SPLASH.lift)}, uSkyColor * ${glsl(SPLASH.sky)});
  }
`
