/**
 * Smooth gradients, the present pass's last step: a 4 × 4 ordered (Bayer) dither of under one 8-bit
 * step, added to the sRGB value just before the canvas rounds it, so a slow gradient (fog, the sea, the
 * dusk sky's veil) steps between two neighbouring levels in a fixed pattern instead of in bands.
 * One step is the same size in the dark and in the light, which is why it comes after the transfer.
 *
 * The pattern is keyed to the world's texel, not to the screen's: `ditherOrigin` is the snapped
 * camera's texel index (mod 4), added to the texel's place in the target, so the pattern scrolls
 * with the ground and never shimmers. It moves one level at most and never past it: a colour that
 * already sits on a level (a flat face, the lamp's white) rounds to itself, so only a gradient changes.
 * The switch is a `uniform bool`, so turning it on compiles nothing and off the pass returns the colour
 * it always did.
 *
 * @module render/dither
 */
import { Vector2 } from "three"

/** The switch's cell and the camera's texel index (mod 4), which the present pass holds by reference: write `.value` only. */
export const makeDither = () => ({
  uSmoothGradients: { value: false },
  uDitherOrigin: { value: new Vector2() },
})
/** One view's dither inputs. */
export type Dither = ReturnType<typeof makeDither>

/** The 4 × 4 Bayer matrix of thresholds 0 … 15, row by row. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const

/** The dither's peak, as a share of one 8-bit step either side of the level: under a half, so a colour on a level stays there. */
const PEAK = 0.47

/** The texel index (mod 4, never negative) of a snapped camera at texel (`sx`, `sy`) over a target `margin` texels deeper than the screen. */
export const ditherOrigin = (sx: number, sy: number, margin: number): [number, number] => [
  (((sx - margin) % 4) + 4) % 4,
  (((sy - margin) % 4) + 4) % 4,
]

/** The offset, in 8-bit steps, the dither adds at the world's texel (`x`, `y`): −`PEAK` … +`PEAK`, sixteen levels. */
export const ditherAt = (x: number, y: number): number =>
  (((BAYER[(y & 3) * 4 + (x & 3)] as number) + 0.5) / 16 - 0.5) * 2 * PEAK

/**
 * The GLSL: the switch's uniforms and `vec3 dither(vec3 srgb, vec2 t)`, the canvas colour `srgb` of the
 * target texel `t` with the dither added when the switch is on.
 */
export const DITHER_GLSL = /* glsl */ `
  uniform bool uSmoothGradients;
  uniform vec2 uDitherOrigin;
  const float BAYER[16] = float[16](${BAYER.map((v) => `${v}.0`).join(", ")});

  vec3 dither(vec3 srgb, vec2 t) {
    if (!uSmoothGradients) return srgb;
    ivec2 w = ivec2(mod(t + uDitherOrigin, 4.0));
    return srgb + ((BAYER[w.y * 4 + w.x] + 0.5) / 16.0 - 0.5) * ${(2 * PEAK).toFixed(2)} / 255.0;
  }
`
