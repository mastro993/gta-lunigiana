// Comparison of two lists, for map-diff.ts: multisets (equal items pair up wherever they stand),
// the order of the items two lists share, items equal but for their id, items matched by a key that
// may repeat, what changed between two versions of an item, the box round the changes, and the
// report's counts of them.
import { tupleIndex } from "./tuple-index.ts"

/** A box [minX, minY, maxX, maxY], m; empty while minX > maxX. */
export type Box = [number, number, number, number]

/** A box holding nothing yet. */
export const emptyBox = (): Box => [
  Number.POSITIVE_INFINITY,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
]

/** Grows `box` round the points of a flat [x0, y0, x1, y1, ...] array from value `from` to `to`. */
export const addFlat = (
  box: Box,
  flat: ArrayLike<number>,
  from = 0,
  to: number = flat.length,
): void => {
  for (let k = from; k + 1 < to; k += 2) {
    const x = flat[k]!,
      y = flat[k + 1]!
    if (x < box[0]) box[0] = x
    if (y < box[1]) box[1] = y
    if (x > box[2]) box[2] = x
    if (y > box[3]) box[3] = y
  }
}

/** A number as the report prints it: at most 3 decimals, no trailing zeros. */
export const num = (n: number): string => String(Number(n.toFixed(3)))

/** ", in x a..b, y c..d" for a box that holds something, else "". */
export const boxText = (box: Box): string =>
  box[0] > box[2] ? "" : `, in x ${num(box[0])}..${num(box[2])}, y ${num(box[1])}..${num(box[3])}`

/** "2 changed, 1 added, 3 removed", leaving out the zero counts. */
export const counts = (changed: number, added: number, removed: number): string =>
  [
    changed > 0 ? `${changed} changed` : "",
    added > 0 ? `${added} added` : "",
    removed > 0 ? `${removed} removed` : "",
  ]
    .filter((s) => s !== "")
    .join(", ")

/** JSON with every object's keys sorted, so two items built with their fields in another order compare equal. */
export const canon = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => (p < q ? -1 : 1)))
      : v,
  )

/** The items only `a` has (`removed`, indices into a, ascending) and only `b` has (`added`, indices into b). */
export interface Bag {
  readonly removed: ReadonlyArray<number>
  readonly added: ReadonlyArray<number>
}

/** How many items two lists hold `same` item by item at their head, then at their tail (not overlapping the head). */
const commonEnds = (
  na: number,
  nb: number,
  same: (i: number, j: number) => boolean,
): readonly [number, number] => {
  let head = 0
  while (head < na && head < nb && same(head, head)) head++
  let tail = 0
  while (head + tail < na && head + tail < nb && same(na - 1 - tail, nb - 1 - tail)) tail++
  return [head, tail]
}

/**
 * Two lists of `na` and `nb` items compared as multisets of their keys: equal items pair up
 * wherever they stand. The common head and tail (`same` item by item) are skipped without keys,
 * so a few changes in long, equally ordered lists cost one pass.
 */
export const bagDiff = (
  na: number,
  nb: number,
  keyA: (i: number) => string,
  keyB: (j: number) => string,
  same: (i: number, j: number) => boolean = (i, j) => keyA(i) === keyB(j),
): Bag => {
  const [head, tail] = commonEnds(na, nb, same)
  const left = new Map<string, Array<number>>()
  for (let i = head; i < na - tail; i++) {
    const key = keyA(i),
      list = left.get(key)
    if (list === undefined) left.set(key, [i])
    else list.push(i)
  }
  const added: Array<number> = []
  for (let j = head; j < nb - tail; j++) if (left.get(keyB(j))?.pop() === undefined) added.push(j)
  const removed = [...left.values()].flat().sort((i, j) => i - j)
  return { removed, added }
}

/** `bagDiff` of items by their content (`canon`). */
export const bagOf = (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>): Bag => {
  const ja = a.map(canon),
    jb = b.map(canon)
  return bagDiff(
    a.length,
    b.length,
    (i) => ja[i]!,
    (j) => jb[j]!,
  )
}

/** Whether tuple `i` of `a` and tuple `j` of `b` hold the same numbers. */
const sameTuple = (
  a: ArrayLike<number>,
  i: number,
  b: ArrayLike<number>,
  j: number,
  stride: number,
): boolean => {
  for (let k = 0; k < stride; k++) if (a[i * stride + k] !== b[j * stride + k]) return false
  return true
}

/** A flat multiset diff (`flatDiff`): the added and removed tuples, and the tuples both lists hold in a's order. */
export interface Paired extends Bag {
  /** The tuples of `a` that `b` holds as many copies of, ascending, but for the common head and tail. */
  readonly kept: Int32Array
  /** Where each `kept` tuple stands in `b`; the copies of a tuple pair up in their order. */
  readonly at: Int32Array
}

/**
 * `bagDiff` over flat tuples of `stride` numbers (wall segments, trees, graph nodes), the indices
 * counting tuples, in typed arrays so that lists of over 2^24 tuples compare (a JS Map holds no
 * more). Equal tuples pair up wherever they stand, the copies of one in their order; the common
 * head and tail are skipped. A tuple with a copy added or removed is left out of `kept`, as which
 * copy went is unknown (a wrong guess would shift all between the copies).
 */
export const flatDiff = (a: ArrayLike<number>, b: ArrayLike<number>, stride: number): Paired => {
  const na = a.length / stride,
    nb = b.length / stride
  const [head, tail] = commonEnds(na, nb, (i, j) => sameTuple(a, i, b, j, stride))
  const endA = na - tail,
    endB = nb - tail
  const index = tupleIndex(a, stride, stride, head, endA)
  // a's copy of each tuple still unpaired, by the group's highest index (-2 until it is touched)
  const next = new Int32Array(na).fill(-2),
    partner = new Int32Array(na).fill(-1),
    unsure = new Uint8Array(na)
  // a group, by its highest index, with a copy added or removed: every copy of it is left out
  const leave = (top: number) => {
    if (unsure[top] === 0) for (let i = top; i >= 0; i = index.before[i]!) unsure[i] = 1
  }
  const added: Array<number> = [],
    removed: Array<number> = []
  // from the last copy back, so the copies of a tuple pair up in their order
  for (let j = endB - 1; j >= head; j--) {
    const top = index.latest(b, j, stride)
    const i = top < 0 ? -1 : next[top] === -2 ? top : next[top]!
    if (i >= 0) {
      partner[i] = j
      next[top] = index.before[i]!
    } else {
      added.push(j)
      if (top >= 0) leave(top)
    }
  }
  added.reverse()
  for (let i = head; i < endA; i++)
    if (partner[i]! < 0) {
      removed.push(i)
      leave(index.latest(a, i, stride))
    }
  const kept = new Int32Array(endA - head),
    at = new Int32Array(endA - head)
  let n = 0
  for (let i = head; i < endA; i++)
    if (partner[i]! >= 0 && unsure[i] === 0) {
      kept[n] = i
      at[n++] = partner[i]!
    }
  return { removed, added, kept: kept.subarray(0, n), at: at.subarray(0, n) }
}

/** The counts of a multiset diff of flat tuples and the box round the first `coords` numbers of each changed tuple. */
export const flatLine = (
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  stride: number,
  coords: number,
  bag: Bag = flatDiff(a, b, stride),
): string | undefined => {
  if (bag.added.length + bag.removed.length === 0) return undefined
  const box = emptyBox()
  for (const i of bag.removed) addFlat(box, a, i * stride, i * stride + coords)
  for (const j of bag.added) addFlat(box, b, j * stride, j * stride + coords)
  return `${counts(0, bag.added.length, bag.removed.length)}${boxText(box)}`
}

/** For each of `v`'s values, whether it is on one longest strictly increasing run through them (patience sorting). */
const onLongestRun = (v: ArrayLike<number>): Uint8Array => {
  // ends[k]: the index of the least value ending a run of k + 1 values so far; before[n]: the index
  // of the value before n on its run, -1 for none
  const ends = new Int32Array(v.length),
    before = new Int32Array(v.length),
    on = new Uint8Array(v.length)
  let length = 0
  for (let n = 0; n < v.length; n++) {
    let lo = 0,
      hi = length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (v[ends[mid]!]! < v[n]!) lo = mid + 1
      else hi = mid
    }
    before[n] = lo > 0 ? ends[lo - 1]! : -1
    ends[lo] = n
    if (lo === length) length++
  }
  for (let n = length > 0 ? ends[length - 1]! : -1; n >= 0; n = before[n]!) on[n] = 1
  return on
}

/**
 * The fewest items of two flat lists that must move to put the items both hold in one order, as
 * indices into `a`, ascending; none when they keep their order. `pairs` is their diff (`flatDiff`):
 * the items it keeps pair up in their order, and those off a longest run that keeps its order in
 * both lists moved.
 */
export const outOfOrder = ({ kept, at }: Paired): Array<number> => {
  const on = onLongestRun(at)
  return Array.from(kept.filter((_, n) => on[n] === 0))
}

/** Pairs of items two lists hold equal in every field but a differing `id`, and how many of a's items the other holds equal, the id aside. */
export interface Renumbered {
  /** Each pair's index into a and into b, in a's order. */
  readonly pairs: ReadonlyArray<readonly [number, number]>
  /** How many of a's items pair with one of b's equal in every field but `id`: the pairs and the identical twins. */
  readonly shared: number
}

/**
 * The items of `a` and `b` equal in every field but `id` whose id differs, one to one: items with
 * an identical twin drop out wherever they stand, as in `keyedDiff`, then the rest pair up by their
 * other fields in order of occurrence, so copies (the pieces that share an id) pair in their order.
 */
export const renumbered = <T extends { readonly id: number }>(
  a: ReadonlyArray<T>,
  b: ReadonlyArray<T>,
): Renumbered => {
  const bag = bagOf(a, b)
  const bare = (item: T) => canon({ ...item, id: 0 })
  const later = new Map<string, Array<number>>()
  for (const j of bag.added) {
    const key = bare(b[j]!),
      list = later.get(key)
    if (list === undefined) later.set(key, [j])
    else list.push(j)
  }
  const pairs: Array<readonly [number, number]> = []
  for (const i of bag.removed) {
    const j = later.get(bare(a[i]!))?.shift()
    if (j !== undefined) pairs.push([i, j])
  }
  return { pairs, shared: a.length - bag.removed.length + pairs.length }
}

/** Items matched by key: the versions that differ (`changed`), and the items only `a` or only `b` has. */
interface Keyed<T> {
  readonly removed: ReadonlyArray<T>
  readonly added: ReadonlyArray<T>
  readonly changed: ReadonlyArray<readonly [T, T]>
}

/**
 * Two lists matched by `key`, which may repeat (roads cut from one OSM way share its id): items
 * with an identical twin drop out wherever they stand, then the rest pair up by key in order of
 * occurrence (`changed`); those left over are `removed` from a or `added` in b.
 */
export const keyedDiff = <T>(
  a: ReadonlyArray<T>,
  b: ReadonlyArray<T>,
  key: (item: T) => string | number,
): Keyed<T> => {
  const bag = bagOf(a, b)
  const later = new Map<string | number, Array<T>>()
  for (const j of bag.added) {
    const item = b[j]!,
      list = later.get(key(item))
    if (list === undefined) later.set(key(item), [item])
    else list.push(item)
  }
  const removed: Array<T> = [],
    changed: Array<readonly [T, T]> = []
  for (const i of bag.removed) {
    const item = a[i]!,
      twin = later.get(key(item))?.shift()
    if (twin === undefined) removed.push(item)
    else changed.push([item, twin])
  }
  return { removed, added: [...later.values()].flat(), changed }
}

const isNumbers = (v: unknown): v is ReadonlyArray<number> =>
  Array.isArray(v) && v.every((x) => typeof x === "number")

const shown = (v: unknown): string =>
  v === undefined ? "(none)" : typeof v === "number" ? num(v) : JSON.stringify(v)

/**
 * What differs between two versions of an item, one phrase per field: `cls "tertiary" ->
 * "secondary"`, `z max diff 0.4 (3 of 12 values)` for number arrays of one length, `pts 12 -> 14
 * values`, or `holes changed` for anything nested.
 */
export const fieldChanges = (x: object, y: object): Array<string> => {
  const u: Record<string, unknown> = { ...x },
    v: Record<string, unknown> = { ...y }
  const out: Array<string> = []
  for (const k of new Set([...Object.keys(u), ...Object.keys(v)])) {
    const p = u[k],
      q = v[k]
    if (canon(p) === canon(q)) continue
    if (isNumbers(p) && isNumbers(q)) {
      if (p.length !== q.length) {
        out.push(`${k} ${p.length} -> ${q.length} values`)
        continue
      }
      let max = 0,
        n = 0
      for (let i = 0; i < p.length; i++) {
        const d = Math.abs(p[i]! - q[i]!)
        if (d > 0) n++
        if (d > max) max = d
      }
      out.push(`${k} max diff ${num(max)} (${n} of ${p.length} values)`)
    } else if (typeof p === "object" || typeof q === "object") out.push(`${k} changed`)
    else out.push(`${k} ${shown(p)} -> ${shown(q)}`)
  }
  return out
}
