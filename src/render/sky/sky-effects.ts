/**
 * The post pass's two atmosphere effects besides the fog (`post.ts`), each behind a graphics switch, a
 * `uniform bool` the whole frame shares (`applyGraphics`), so turning one on or off compiles nothing and
 * an effect that is off does no work. Neither reads a neighbouring texel, so neither widens the target's margin.
 *
 * - Distance haze: ground deeper than the focus plane fades toward the sky's colour (`uHazeColour`, the
 *   hemisphere's sky as a white face returns it, written by `writePost`) by how much deeper it lies,
 *   so a ridge behind a ridge stands lighter than the one before it. Ground the flat view reaches
 *   (about 50 m deeper at the widest zoom) is untouched, as is the clear colour past the map's edge.
 *   It comes before the fog, so the fog and the exposure veil it with the rest.
 * - Golden hour: the picture takes the tint of the sun's elevation (`uGolden`, `goldenTint` in
 *   `light.ts`), after the exposure and the grades, sparing the texels past full brightness (lamps and
 *   what they light keep their colour). At noon and at night the tint is exactly 1.
 *
 * @module render/sky/sky-effects
 */

/** The switches' cells, which the post pass holds by reference: write `.value` only. */
export const makeSkyEffects = () => ({
  uDistanceHaze: { value: false },
  uGoldenHour: { value: false },
})
/** One view's atmosphere-effect switches. */
export type SkyEffects = ReturnType<typeof makeSkyEffects>

/**
 * Distance haze: past `clear` m deeper than the focus plane the ground gives `most` of itself to the sky's
 * colour as 1 − e^(−(depth past `clear`) / `scale`), so ground 150 m, 300 m and 600 m deeper stands in distinct layers.
 */
const HAZE = { clear: 60, scale: 200, most: 0.65 } as const
/** Golden hour spares texels from `from` to `to` (linear, after the exposure) past which a lamp's light starts. */
const SPARE = { from: 0.6, to: 1.2 } as const

/** Depth-buffer distance of the focus plane, m (pipeline's DISTANCE less the near plane). */
const FOCUS_DEPTH = 500

const glsl = (v: number): string => v.toFixed(4)

/**
 * The GLSL: the switches' uniforms, `vec3 distanceHaze(vec3 c, vec2 t)` for the linear colour `c` of target texel `t`
 * (it reads the texel's depth itself), and `vec3 goldenHour(vec3 c)`. The including shader
 * declares `tDepth`, `uDepthRange` and `POST_GLSL`'s `uHazeColour` and `uGolden`.
 */
export const SKY_EFFECTS_GLSL = /* glsl */ `
  uniform bool uDistanceHaze;
  uniform bool uGoldenHour;

  // Its own fetch of the depth at target texel t, not the outlines' d: sharing it let the compiler rearrange the
  // outline test, and a texel lost its outline with the haze off.
  vec3 distanceHaze(vec3 c, vec2 t) {
    if (!uDistanceHaze) return c;
    float d = texelFetch(tDepth, ivec2(t), 0).r * uDepthRange;
    if (d > uDepthRange - 1.0) return c;
    float beyond = 1.0 + d - ${glsl(FOCUS_DEPTH)};
    float share = ${glsl(HAZE.most)} * (1.0 - exp(-max(beyond - ${glsl(HAZE.clear)}, 0.0) / ${glsl(HAZE.scale)}));
    return mix(c, uHazeColour, share);
  }

  vec3 goldenHour(vec3 c) {
    if (!uGoldenHour) return c;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // 1 + (tint - 1) × share, not a mix: with the tint at exactly 1 (noon, night) no texel moves, whatever its brightness.
    return c * (1.0 + (uGolden - 1.0) * (1.0 - smoothstep(${glsl(SPARE.from)}, ${glsl(SPARE.to)}, l)));
  }
`
