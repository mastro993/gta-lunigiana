/**
 * A set of small whole numbers as bits: number k is bit k % 8 of byte k >> 3. Every lane class's
 * dead ends (`src/sim/route.ts`) and the farm edges (`MAP.farmEdges`) are one each: a `Set` of a
 * class's dead-end steps held 2.2 MB on the whole map where its bits hold 0.1 MB.
 *
 * @module bits
 */

/** Bits over the numbers 0 to some count. */
export type Bits = Uint8Array

/** Bits for the numbers 0 to `count` − 1, none set. */
export const newBits = (count: number): Bits => new Uint8Array(Math.ceil(count / 8))

/** Whether number `k` is set in `bits` (a number past their count is not). */
export const hasBit = (bits: Bits, k: number): boolean =>
  (((bits[k >> 3] ?? 0) >> (k & 7)) & 1) === 1

/** Sets number `k` in `bits`. */
export const setBit = (bits: Bits, k: number): void => {
  bits[k >> 3]! |= 1 << (k & 7)
}
