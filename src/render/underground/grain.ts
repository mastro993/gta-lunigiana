/**
 * The grain of what the cut opens: the noise and the stones the earth section (`./earth`) and the
 * base of a house the see-through cut takes (`../sky/surface-cut`) are drawn with, so the two look
 * cut by the same hand.
 *
 * @module render/underground/grain
 */

/** GLSL: `sectionLattice(c)` and `sectionNoise(p)`, 0 … 1, at a cell and smooth between cells a unit wide, and `sectionStone(p, cell, share)`, 1 on a stone. */
export const GRAIN_GLSL = /* glsl */ `
float sectionLattice(vec2 c) {
  uvec2 u = uvec2(ivec2(c));
  uint h = (u.x * 0x27d4eb2du) ^ (u.y * 0x165667b1u);
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h ^= h >> 13u;
  return float(h) / 4294967296.0;
}
float sectionNoise(vec2 p) {
  vec2 i = floor(p), t = fract(p), s = t * t * (3.0 - 2.0 * t);
  return mix(mix(sectionLattice(i), sectionLattice(i + vec2(1.0, 0.0)), s.x), mix(sectionLattice(i + vec2(0.0, 1.0)), sectionLattice(i + 1.0), s.x), s.y);
}
// Stones set in the ground: a cell of the lattice in "share" of them holds one, its edge rough.
float sectionStone(vec2 p, float cell, float share) {
  vec2 q = p / cell;
  q.x += 0.5 * mod(floor(q.y), 2.0) + 0.4 * sectionNoise(p * 0.7);
  vec2 i = floor(q);
  if (sectionLattice(i + 71.0) > share) return 0.0;
  vec2 off = fract(q) - 0.5 - 0.25 * (vec2(sectionLattice(i), sectionLattice(i + 9.0)) - 0.5);
  return step(length(off * vec2(1.0, 1.0 + sectionLattice(i + 5.0))), 0.18 + 0.2 * sectionLattice(i + 3.0));
}
`
