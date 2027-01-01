/**
 * Shoves: the blasts' push on what bends. Each blast throws the crowns and the grass round it away
 * from it as its shock reaches them, harder the nearer, and they swing back and forth until they
 * rest. The tree's and the ground cover's vertex shaders read the last blasts' places and ages, so
 * a whole wood sways with nothing moved on the CPU. Felled trees are render/felled's.
 *
 * @module render/sky/shoves
 */
import { Vector4 } from "three"

import { glslFloat as num } from "./uniforms.ts"

/** Blasts felt at once: a later one takes the oldest's place. */
const AT_ONCE = 8
/** How far a shove reaches, m, how fast it runs out (m/s), how far it bends a crown's top beside the blast (m), how fast it swings (rad/s) and dies (1/s), and when it is over (s). TUNED. */
export const SHOVE = { reach: 32, runs: 70, bends: 2.6, swings: 6.5, dies: 1.5, lasts: 4 } as const

/** The shoves' uniform cells: each blast's place (three x, z), age (s) and strength, and how many are felt. */
export const SHOVE_UNIFORMS = {
  uShoves: { value: Array.from({ length: AT_ONCE }, () => new Vector4()) },
  uShoveCount: { value: 0 },
}

/** The blasts felt now, oldest first: three-space place, birth (sim s) and strength. */
let felt: ReadonlyArray<{
  readonly x: number
  readonly z: number
  readonly born: number
  readonly size: number
}> = []

/** A blast at three-space (x, z), born at sim time `born` (s), `size` times as strong as a car's. */
export const shove = (x: number, z: number, born: number, size = 1): void => {
  felt = [...felt, { x, z, born, size }].slice(-AT_ONCE)
}

/** Writes the blasts felt at sim time `now` (s) into the uniforms. */
export const applyShoves = (now: number): void => {
  // A clock set back leaves no blast of the future.
  if (felt.length > 0) felt = felt.filter(({ born }) => now - born < SHOVE.lasts && born <= now + 1)
  SHOVE_UNIFORMS.uShoveCount.value = felt.length
  felt.forEach(({ x, z, born, size }, k) =>
    SHOVE_UNIFORMS.uShoves.value[k]!.set(x, z, Math.max(0, now - born), size),
  )
}

/** GLSL a vertex stage declares: how far the blasts throw a crown's top at three-space (x, z), m away from them, and back toward them as it swings. */
export const SHOVE_PARS = /* glsl */ `
uniform vec4 uShoves[${AT_ONCE}];
uniform int uShoveCount;
vec2 blastShove(vec2 at) {
  vec2 sum = vec2(0.0);
  for (int k = 0; k < uShoveCount; k++) {
    vec2 away = at - uShoves[k].xy;
    float dist = length(away), t = uShoves[k].z - dist / ${num(SHOVE.runs)}, near = 1.0 - dist / ${num(SHOVE.reach)};
    if (t > 0.0 && near > 0.0)
      sum += away / max(dist, 0.1) * (uShoves[k].w * ${num(SHOVE.bends)} * near * near * exp(-${num(SHOVE.dies)} * t) * sin(${num(SHOVE.swings)} * t));
  }
  return sum;
}
`
