// The swell's `swellAt` as its shader text has it, run in JS: its GLSL is scalar but for the points it
// reads and hands the noise, so its own text runs with the few GLSL functions it calls given here. No
// number of it is copied, and a change to it reaches the tests.
import assert from "node:assert/strict"
import { compileFunction } from "node:vm"

import { SWELL_PARS } from "../swell.ts"
import { SKY_UNIFORMS } from "../uniforms.ts"

/** A point of the GLSL's. */
interface Vec2 {
  readonly x: number
  readonly y: number
}

/** The weather helpers' lattice hash (`weatherLattice` in render/sky/surface). */
const lattice = (i: number, j: number): number => {
  let h = (Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0
  return ((h ^ (h >>> 13)) >>> 0) / 2147483648 - 1
}

/** Their noise on a lattice repeating every `period` cells (`weatherCloudNoise`). */
const noise = ({ x, y }: Vec2, period: number): number => {
  const i = Math.floor(x),
    j = Math.floor(y),
    smooth = (t: number) => t * t * (3 - 2 * t),
    mod = (a: number) => a - period * Math.floor(a / period),
    sx = smooth(x - i),
    row = (k: number) => {
      const west = lattice(mod(i), mod(k))
      return west + (lattice(mod(i + 1), mod(k)) - west) * sx
    },
    south = row(j)
  return south + (row(j + 1) - south) * smooth(y - j)
}

const body = /float swellAt\(vec2 p\) \{([\s\S]*?)\n\}/.exec(SWELL_PARS)?.[1]
assert.ok(body !== undefined, "swellAt's body")
const GIVEN = {
  weatherCloudNoise: noise,
  dot: (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y,
  vec2: (x: number, y: number): Vec2 => ({ x, y }),
  float: Number,
  fract: (v: number) => v - Math.floor(v),
  mix: (a: number, b: number, t: number) => a + (b - a) * t,
  clamp: (v: number, least: number, most: number) => Math.min(most, Math.max(least, v)),
}
const run = compileFunction(body.replaceAll(/\bfloat (\w+) =/g, "const $1 ="), [
  ...Object.keys(GIVEN),
  "uSwell",
  "uSwellWay",
  "uSwellAt",
  "p",
]) as (...given: ReadonlyArray<unknown>) => number

/** What the swell multiplies the sea's colour by at map point (x, y), on the cells `applySwell` wrote: over 1 on a crest, under 1 in a trough. */
export const swellAt = (x: number, y: number): number =>
  run(
    ...Object.values(GIVEN),
    SKY_UNIFORMS.uSwell.value,
    SKY_UNIFORMS.uSwellWay.value,
    SKY_UNIFORMS.uSwellAt.value,
    { x, y },
  )
