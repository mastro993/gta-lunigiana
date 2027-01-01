/**
 * The shaders' lattice hash (`weatherLattice`, which surface.test.ts holds verbatim) in JS, a whole-number point to
 * [−1, 1): `ivec2` → `uvec2` is the two's complement Math.imul works in, `>>` on a `uint` is `>>>`.
 */
export const lattice = (i: number, j: number): number => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h ^= h >>> 13
  return (h >>> 0) / 2147483648 - 1
}
