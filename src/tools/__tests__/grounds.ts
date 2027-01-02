// Two grounds round one anchor, for the tests that check a height keeps its bits when a region's
// box grows (dtm.test.ts, terrain.test.ts), and points to sample them at; and the terrain grid's
// windows by their definition, for a ground given by its heights alone.
import { BOX, type Grid, gridLattice, type Span } from "../terrain.ts"

/** The anchor both grounds share. */
const anchor = { x: -400, y: -300 }
/** The ground of a 2 m DTM of 400 × 300 cells round local (0, 0): the DTM's own box. */
export const first = { bounds: { minX: -400, minY: -300, maxX: 400, maxY: 300 }, anchor }
/** `first` grown 2 km west and south, as a part beyond the first would grow it. */
export const grown = { bounds: { minX: -2400, minY: -2300, maxX: 400, maxY: 300 }, anchor }

/** `n` points in the first box, off the lattices (a fixed pseudo-random walk). */
export const points = (n: number): Array<readonly [number, number]> => {
  let seed = 7
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  return Array.from({ length: n }, () => [-399 + 798 * next(), -299 + 598 * next()] as const)
}

/** The window of the grid's nodes `span` holds, each the mean of `at` at the 25 points of its square: what `boxMeans` gives, one point at a time. */
export const makeGrid = (at: (x: number, y: number) => number, span: Span): Grid => {
  const lattice = gridLattice(),
    { cell, x0, y0 } = lattice
  const { i0, j0, cols: w, rows: h } = span
  const z = new Float64Array(w * h)
  for (let j = j0; j < j0 + h; j++)
    for (let i = i0; i < i0 + w; i++) {
      let s = 0
      for (let dy = -BOX; dy <= BOX; dy++)
        for (let dx = -BOX; dx <= BOX; dx++) s += at(x0 + i * cell + dx, y0 + j * cell + dy)
      z[(j - j0) * w + i - i0] = s / (2 * BOX + 1) ** 2
    }
  return { ...lattice, z, span }
}
