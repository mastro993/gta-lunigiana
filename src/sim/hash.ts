/**
 * An integer hash for numbers a game draws from its seed and a key alone, with no random stream:
 * each day's weather plan (sky/plan.ts) and each parked spot's car (population/parked.ts); and the
 * map's scatter, its trees and their guess (map/format/tree-guess.ts), to [0, 1) by `hash01`.
 *
 * @module hash
 */

/** murmur3's 32-bit finaliser: a bijection that spreads every bit of `x` over every bit out. */
export const mix = (x: number): number => {
  const a = Math.imul(x ^ (x >>> 16), 0x85ebca6b),
    b = Math.imul(a ^ (a >>> 13), 0xc2b2ae35)
  return (b ^ (b >>> 16)) >>> 0
}

/** Deterministic hash of integers to [0, 1). */
export const hash01 = (...ns: ReadonlyArray<number>): number => {
  let h = 0x9e3779b9
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 0x85ebca6b)
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35)
    h ^= h >>> 16
  }
  return (h >>> 0) / 4294967296
}
