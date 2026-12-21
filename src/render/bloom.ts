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
 *   blurring along it.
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

/** The blur, in ¼ cells (4 texels): a Gaussian of `sigma` cut at `radius` cells; `strength` scales the light the present pass adds. */
const BLOOM = { sigma: 1, radius: 2, strength: 1 } as const

/** The blur's weights at 0 … `radius` cells from the centre, summing to 1 over both sides, so the blur moves light without adding any. */
const weights = (() => {
  const raw = Array.from({ length: BLOOM.radius + 1 }, (_, d) =>
    Math.exp(-(d * d) / (2 * BLOOM.sigma ** 2)),
  )
  const sum = raw[0]! + 2 * raw.slice(1).reduce((a, b) => a + b, 0)
  return raw.map((w) => w / sum)
})()

/**
 * The farthest texel whose light reaches a screen texel: a lit texel's light fills its own ¼ cell (up
 * to 3 texels on), the blur carries it `radius` cells of 4 texels on, and the present pass's bilinear
 * read takes a cell's light up to 2 texels past its edge.
 */
const REACH = 3 + 4 * BLOOM.radius + 2

/** The bloom's cells, which its passes hold by reference: `uBloom` is the switch (`applyGraphics`), `uBloomPhase` the world texel of the target's corner mod 4 (`PixelView.render`). */
export const makeBloom = () => ({
  uBloom: { value: false },
  uBloomPhase: { value: new Vector2() },
})
/** One view's bloom cells. */
export type Bloom = ReturnType<typeof makeBloom>

/** The farthest texel the bloom reads past the one it lights, 0 with it off: the margin the scene's target needs on each side. */
export const bloomReach = (on: Bloom): number => (on.uBloom.value ? REACH : 0)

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

  vec3 cellAt(ivec2 s) {
    return any(lessThan(s, ivec2(0))) || any(greaterThanEqual(s, ivec2(uFromSize))) ? vec3(0.0) : texelFetch(tFrom, s, 0).rgb;
  }

  void main() {
    ivec2 axis = ivec2(uAxis), m = ivec2(gl_FragCoord.xy);
    int shift = int(dot(floor(uBloomPhase / 2.0), uAxis));
    ivec2 first = m + axis * (m - shift);
    const float WEIGHTS[${weights.length}] = float[${weights.length}](${weights.map(glsl).join(", ")});
    vec3 sum = WEIGHTS[0] * (cellAt(first) + cellAt(first + axis));
    for (int d = 1; d < ${weights.length}; d++) {
      ivec2 ahead = first + 2 * d * axis, behind = first - 2 * d * axis;
      sum += WEIGHTS[d] * (cellAt(ahead) + cellAt(ahead + axis) + cellAt(behind) + cellAt(behind + axis));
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
