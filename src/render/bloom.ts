/**
 * Bloom, a graphics switch: lamps, lit windows, headlights, signal lamps, fire, blasts and bolts spill
 * light into the texels round them. Its passes run between the post pass and the present pass
 * (`pipeline.ts`), and only while the switch is on.
 *
 * - Bright pass, at ½ of the texels: each cell is the mean of its 2 × 2 texels' light past full
 *   brightness (`c - limit(c)`), the light the present pass's limit would otherwise dim away, its
 *   hue kept. At a clear noon only the signal lamps have any; at sunset a few faces turned to the
 *   low sun do too, and glow faintly.
 * - Blur, at ¼: two draws of one program, each halving one axis (the mean of two ½ cells) and
 *   blurring along it, as far in metres whatever the picture's size: the cells stay 2 and 4 texels,
 *   and the blur's spread and radius, uniforms set by `PixelView.resize`, grow with the texels
 *   (`bloomBlur`).
 * - Present: each texel adds the ¼ grid's light, bilinear at the texel's centre, before the limit,
 *   so the glow steps texel by texel and never blurs across the texel grid.
 *
 * The cells are keyed to the world's texels, not the target's: the ½ cells start on even world
 * texels and the ¼ cells on multiples of 4, by `uBloomPhase`, the world texel of the target's
 * corner mod 4, which the snapped camera sets each frame. So a lamp's glow never shimmers as the
 * view scrolls.
 *
 * @module render/bloom
 */
import { Vector2 } from "three"

import { LIMIT_GLSL } from "./sky/post.ts"

/**
 * The blur, in ¼ cells (4 texels), tuned on a picture 270 texels tall (`PixelView.tuned` of 1): a
 * Gaussian of `sigma` cells cut at `radius`; `strength` scales the light the present pass adds;
 * `most` is the widest radius its weights' uniform holds (a picture up to about 880 texels tall;
 * no window draws over 675).
 */
const BLOOM = { sigma: 1, radius: 2, strength: 1, most: 8 } as const

/**
 * What the cells add to the glow's spread, texels²: the ¼ cell's box of 4 texels, the ½ cell's of
 * 2 and the present pass's bilinear read across a ¼ cell. They do not grow with the picture, so the
 * blur takes the rest of the spread a finer picture needs.
 */
const CELLS_SPREAD = 16 / 12 + 4 / 12 + 16 / 6

/**
 * The farthest texel whose light reaches a screen texel past the lit one, from a blur of `radius`
 * cells: a lit texel's light fills its own ¼ cell (up to 3 texels on), the blur carries it `radius`
 * cells of 4 texels on, and the present pass's bilinear read takes a cell's light up to 2 texels past
 * its edge.
 */
const reachOf = (radius: number): number => 3 + 4 * radius + 2

/**
 * The blur for a picture of `tuned` texels to the tuned one's (`PixelView.tuned`), so the glow keeps
 * its metres: the Gaussian whose spread, with the cells', is `tuned` times the tuned one's, and the
 * radius that takes a lamp's light, on average over where it lies in its ¼ cell, as far as the tuned
 * one's (1.6 m on foot). Its weights at 0 … `most` cells from the centre sum to 1 over both sides up
 * to `radius`, so the blur moves light without adding any.
 */
const bloomBlur = (
  tuned: number,
): { readonly radius: number; readonly weights: ReadonlyArray<number> } => {
  const spread = (BLOOM.sigma * 4) ** 2 + CELLS_SPREAD
  const sigma = Math.sqrt(Math.max(tuned * tuned * spread - CELLS_SPREAD, 1)) / 4
  // The mean reach over a lamp's place in its cell is 1.5 texels short of `reachOf`.
  const mean = (reachOf(BLOOM.radius) - 1.5) * tuned
  const radius = Math.min(BLOOM.most, Math.max(1, Math.round((mean + 1.5 - reachOf(0)) / 4)))
  const raw = Array.from({ length: BLOOM.most + 1 }, (_, d) =>
    d > radius ? 0 : Math.exp(-(d * d) / (2 * sigma ** 2)),
  )
  const sum = raw[0]! + 2 * raw.slice(1).reduce((a, b) => a + b, 0)
  return { radius, weights: raw.map((w) => w / sum) }
}

/**
 * The bloom's cells, which its passes hold by reference: `uBloom` is the switch (`applyGraphics`),
 * `uBloomPhase` the world texel of the target's corner mod 4 (`PixelView.render`), and
 * `uBloomRadius` and `uBloomWeights` the blur (`bloomBlur`, `PixelView.resize`).
 */
export const makeBloom = () => {
  const { radius, weights } = bloomBlur(1)
  return {
    uBloom: { value: false },
    uBloomPhase: { value: new Vector2() },
    uBloomRadius: { value: radius },
    uBloomWeights: { value: [...weights] },
  }
}
/** One view's bloom cells. */
export type Bloom = ReturnType<typeof makeBloom>

/** Sets `on`'s blur for a picture of `tuned` texels to the tuned one's (`bloomBlur`). */
export const spreadBloom = (on: Bloom, tuned: number): void => {
  const { radius, weights } = bloomBlur(tuned)
  on.uBloomRadius.value = radius
  on.uBloomWeights.value = [...weights]
}

/** The farthest texel the bloom reads past the one it lights, 0 with it off: the margin the scene's target needs on each side. */
export const bloomReach = (on: Bloom): number =>
  on.uBloom.value ? reachOf(on.uBloomRadius.value) : 0

/** The ½ grid's and the ¼ grid's sizes for a target of `size` texels: enough cells to cover it at any phase. */
export const bloomSizes = (
  size: Vector2,
): { readonly half: Vector2; readonly quarter: Vector2 } => ({
  half: new Vector2(Math.floor(size.x / 2) + 1, Math.floor(size.y / 2) + 1),
  quarter: new Vector2(Math.floor(size.x / 4) + 2, Math.floor(size.y / 4) + 2),
})

const glsl = (v: number): string => v.toFixed(4)

/** The bright pass, once per ½ cell (`gl_FragCoord` is the cell): the mean of its four texels' light past full brightness, a texel off the target dark. */
export const BRIGHT_FRAGMENT = /* glsl */ `
  uniform sampler2D tGraded;
  uniform vec2 uRtSize;
  uniform vec2 uBloomPhase;
  ${LIMIT_GLSL}

  void main() {
    ivec2 size = ivec2(uRtSize);
    // The cell's first texel: cells start on even world texels.
    ivec2 first = 2 * ivec2(gl_FragCoord.xy) - ivec2(mod(uBloomPhase, 2.0));
    vec3 past = vec3(0.0);
    for (int y = 0; y < 2; y++) {
      for (int x = 0; x < 2; x++) {
        ivec2 t = first + ivec2(x, y);
        if (any(lessThan(t, ivec2(0))) || any(greaterThanEqual(t, size))) continue;
        vec3 c = texelFetch(tGraded, t, 0).rgb;
        past += c - limit(c);
      }
    }
    gl_FragColor = vec4(0.25 * past, 1.0);
  }`

/**
 * The blur, once per output cell: along `uAxis` the source is twice as fine, so an output cell is
 * the mean of its two source cells (the ¼ cells start on multiples of 4 world texels, the ½ on even
 * ones, so a ¼ cell's first ½ cell is offset by half the phase, rounded down), blurred along the
 * axis. Across it the two grids match. Drawn along x from the ½ grid, then along y into the ¼ grid.
 */
export const BLUR_FRAGMENT = /* glsl */ `
  uniform sampler2D tFrom;
  uniform vec2 uFromSize;
  uniform vec2 uAxis;
  uniform vec2 uBloomPhase;
  uniform int uBloomRadius;
  uniform float uBloomWeights[${BLOOM.most + 1}];

  vec3 cellAt(ivec2 s) {
    return any(lessThan(s, ivec2(0))) || any(greaterThanEqual(s, ivec2(uFromSize))) ? vec3(0.0) : texelFetch(tFrom, s, 0).rgb;
  }

  void main() {
    ivec2 axis = ivec2(uAxis), m = ivec2(gl_FragCoord.xy);
    int shift = int(dot(floor(uBloomPhase / 2.0), uAxis));
    ivec2 first = m + axis * (m - shift);
    vec3 sum = uBloomWeights[0] * (cellAt(first) + cellAt(first + axis));
    for (int d = 1; d <= uBloomRadius; d++) {
      ivec2 ahead = first + 2 * d * axis, behind = first - 2 * d * axis;
      sum += uBloomWeights[d] * (cellAt(ahead) + cellAt(ahead + axis) + cellAt(behind) + cellAt(behind + axis));
    }
    gl_FragColor = vec4(0.5 * sum, 1.0);
  }`

/**
 * The present pass's GLSL: the switch's and the ¼ grid's uniforms and `vec3 bloomAt(vec2 t)`, the
 * light target texel `t` takes from the ¼ grid, bilinear at its centre (the grid's sampler filters
 * linearly).
 */
export const BLOOM_GLSL = /* glsl */ `
  uniform bool uBloom;
  uniform sampler2D tBloom;
  uniform vec2 uBloomSize;
  uniform vec2 uBloomPhase;

  vec3 bloomAt(vec2 t) { return ${glsl(BLOOM.strength)} * texture2D(tBloom, (t + 0.5 + uBloomPhase) / (4.0 * uBloomSize)).rgb; }
`
