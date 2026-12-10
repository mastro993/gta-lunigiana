// A hash index over the tuples of a flat list, for diff-lists.ts and map-diff-dense.ts. It lives in
// typed arrays because a JS Map or Set holds at most 2^24 entries, and the Cisa-sized Lunigiana
// map holds 18,207,636 trees, one tuple each.

const scratch = new Float64Array(1),
  words = new Uint32Array(scratch.buffer)

/** One 32-bit word folded into hash `h` (murmur3's round). */
const mix = (h: number, word: number): number => {
  let k = Math.imul(word, 0xcc9e2d51)
  k = (k << 15) | (k >>> 17)
  k = Math.imul(k, 0x1b873593)
  h ^= k
  h = (h << 13) | (h >>> 19)
  return (Math.imul(h, 5) + 0xe6546b64) | 0
}

/** The hash of the `width` numbers from `v[base]` (a −0 hashes as 0, as `===` reads them equal). */
const hashOf = (v: ArrayLike<number>, base: number, width: number): number => {
  let h = 0
  for (let k = 0; k < width; k++) {
    scratch[0] = v[base + k]! + 0
    h = mix(mix(h, words[0]!), words[1]!)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/** Whether the `width` numbers of `a` from `i` and of `b` from `j` are equal. */
const sameNumbers = (
  a: ArrayLike<number>,
  i: number,
  b: ArrayLike<number>,
  j: number,
  width: number,
): boolean => {
  for (let k = 0; k < width; k++) if (a[i + k] !== b[j + k]) return false
  return true
}

/** The tuples of one list, grouped by their first `width` numbers. */
export interface TupleIndex {
  /** For each indexed tuple, the next lower index in the list holding an equal tuple, -1 for none. */
  readonly before: Int32Array
  /**
   * The highest indexed tuple whose first `width` numbers equal tuple `j` of `other` (`stride`
   * numbers a tuple), -1 when none does; the tuples equal to it follow down `before`.
   */
  readonly latest: (other: ArrayLike<number>, j: number, stride: number) => number
}

/** The index of tuples `from` to `to - 1` of `flat` (`stride` numbers a tuple), grouped by their first `width` numbers. */
export const tupleIndex = (
  flat: ArrayLike<number>,
  stride: number,
  width: number,
  from: number,
  to: number,
): TupleIndex => {
  // open addressing, at most half full: slots hold the highest index of their group
  const size = 2 ** Math.max(3, 32 - Math.clz32(Math.max(1, 2 * (to - from) - 1))),
    slots = new Int32Array(size).fill(-1),
    before = new Int32Array(to)
  const slotOf = (other: ArrayLike<number>, base: number): number => {
    let s = hashOf(other, base, width) & (size - 1)
    while (slots[s] !== -1 && !sameNumbers(flat, slots[s]! * stride, other, base, width))
      s = (s + 1) & (size - 1)
    return s
  }
  for (let i = from; i < to; i++) {
    const s = slotOf(flat, i * stride)
    before[i] = slots[s]!
    slots[s] = i
  }
  return { before, latest: (other, j, otherStride) => slots[slotOf(other, j * otherStride)]! }
}
