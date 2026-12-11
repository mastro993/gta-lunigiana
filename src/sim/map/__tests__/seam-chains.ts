// What the seam tests of the Cisa's, the Zeri's and any later part read a road line by: its pieces
// joined into chains where they share a vertex, and the vertices a car reaches along them.
import assert from "node:assert/strict"

/** A point (x, y), m. */
export type At = readonly [number, number]
/** Where the shipped coordinates round: 0.1 m. */
export const ROUNDING = 0.1

/** A piece of a line: its flat (x, y) vertices, and whether it is the line's own (a `link` only joins its pieces: a roundabout with no ref, a slip road). */
export interface Piece {
  readonly pts: ReadonlyArray<number>
  readonly link?: true
  /** Whether it may be driven from its first vertex to its last only. */
  readonly oneway?: boolean
}

/** What a chain of pieces reaches and crosses. */
export interface Chain {
  readonly pieces: number
  /** Whether it holds a piece of the line itself. */
  readonly own: boolean
  readonly maxY: number
  readonly minY: number
  /** Whether it has a vertex at `at`. */
  readonly holds: (at: At) => boolean
  /** Whether a segment of it runs from one side of `axis = at` to the other (or has a vertex on it). */
  readonly crosses: (axis: "x" | "y", at: number) => boolean
}

/** The pieces joined into chains: two pieces are in one chain where they share a vertex. */
export const chainsOf = (pieces: ReadonlyArray<Piece>): Array<Chain> => {
  const parent = pieces.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)))
  const at = new Map<string, number>()
  pieces.forEach(({ pts }, i) => {
    for (let k = 0; k < pts.length; k += 2) {
      const key = `${pts[k]},${pts[k + 1]}`,
        j = at.get(key)
      if (j === undefined) at.set(key, i)
      else parent[find(i)] = find(j)
    }
  })
  const members = new Map<number, Array<Piece>>()
  pieces.forEach((piece, i) => members.set(find(i), [...(members.get(find(i)) ?? []), piece]))
  return [...members.values()].map((chain) => {
    const ys = chain.flatMap(({ pts }) => pts.filter((_, k) => k % 2 === 1))
    return {
      pieces: chain.length,
      own: chain.some((p) => p.link !== true),
      maxY: Math.max(...ys),
      minY: Math.min(...ys),
      holds: ([x, y]) =>
        chain.some(({ pts }) => {
          for (let k = 0; k < pts.length; k += 2)
            if (Math.abs(pts[k]! - x) <= ROUNDING && Math.abs(pts[k + 1]! - y) <= ROUNDING)
              return true
          return false
        }),
      crosses: (axis, value) =>
        chain.some(({ pts }) => {
          const o = axis === "x" ? 0 : 1
          for (let k = 0; k + 2 < pts.length; k += 2)
            if ((pts[k + o]! - value) * (pts[k + 2 + o]! - value) <= 0) return true
          return false
        }),
    }
  })
}

/**
 * Every vertex a car can reach from the vertex at `from` along the `pieces`, driving each way a
 * piece allows (`back`: every vertex from which a car can reach `from`).
 */
export const driven = (pieces: ReadonlyArray<Piece>, from: At, back = false): Array<At> => {
  const next = new Map<string, Array<string>>()
  const link = (a: string, b: string) => next.set(a, [...(next.get(a) ?? []), b])
  for (const { pts, oneway } of pieces)
    for (let k = 0; k + 2 < pts.length; k += 2) {
      const a = `${pts[k]},${pts[k + 1]}`,
        b = `${pts[k + 2]},${pts[k + 3]}`
      link(back ? b : a, back ? a : b)
      if (oneway !== true) link(back ? a : b, back ? b : a)
    }
  const start = [...next.keys()].find((k) => {
    const [x, y] = k.split(",").map(Number)
    return Math.abs(x! - from[0]) <= ROUNDING && Math.abs(y! - from[1]) <= ROUNDING
  })
  assert.ok(start !== undefined, `no piece has a vertex at (${from})`)
  const seen = new Set([start]),
    todo = [start]
  for (let k = todo.pop(); k !== undefined; k = todo.pop())
    for (const n of next.get(k) ?? [])
      if (!seen.has(n)) {
        seen.add(n)
        todo.push(n)
      }
  return [...seen].map((k) => k.split(",").map(Number) as unknown as At)
}
