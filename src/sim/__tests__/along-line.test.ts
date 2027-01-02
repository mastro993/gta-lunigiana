import assert from "node:assert/strict"
import { test } from "node:test"

import { lengthsOf, placeOn, pointBeside, segmentsNear } from "../along-line.ts"
import { segDist2 } from "../collide.ts"

/** A hairpin: 100 m east in 5 m segments, a doubled vertex, round its bend and back west 8 m north of itself. */
const HAIRPIN = [
  ...Array.from({ length: 21 }, (_, k) => [5 * k, 0]),
  [100, 0],
  [104, 4],
  ...Array.from({ length: 21 }, (_, k) => [100 - 5 * k, 8]),
].flat()
const LENGTHS = lengthsOf(HAIRPIN),
  TOTAL = LENGTHS.reduce((a, b) => a + b)

test("a point beside a line lies that far down it and right of travel, held to the line's ends", () => {
  const beside = (along: number, right: number) => pointBeside(HAIRPIN, LENGTHS, along, right)
  assert.deepEqual(beside(12, 0), { x: 12, y: 0 })
  assert.deepEqual(beside(12, 3), { x: 12, y: -3 }, "south of the way east")
  assert.deepEqual(beside(TOTAL - 12, 3), { x: 12, y: 11 }, "north of the way back")
  assert.deepEqual(beside(-5, 2), { x: 0, y: -2 })
  assert.deepEqual(beside(TOTAL + 5, 2), { x: 0, y: 10 })
  for (let along = 0; along <= TOTAL; along += 0.7) {
    const { x, y } = beside(along, 0)
    assert.ok(Math.abs(placeOn(HAIRPIN, x, y) - along) < 1e-9, `${along} m down it`)
  }
})

test("a line whose ends are doubled is held to them as one whose ends are not", () => {
  const line = [0, 0, 0, 0, 10, 0, 10, 0],
    lengths = lengthsOf(line)
  assert.deepEqual(pointBeside(line, lengths, -5, 2), { x: 0, y: -2 })
  assert.deepEqual(pointBeside(line, lengths, 15, 2), { x: 10, y: -2 })
})

test("the segments near some points hold the one nearest each, on a hairpin whose other leg runs beside it", () => {
  // Turned off the axes, so that what lies a reach to any side of the points is another segment.
  const line = HAIRPIN.map((_, k) =>
      k % 2 === 0
        ? 0.6 * HAIRPIN[k]! - 0.8 * HAIRPIN[k + 1]!
        : 0.8 * HAIRPIN[k - 1]! + 0.6 * HAIRPIN[k]!,
    ),
    lengths = lengthsOf(line)
  /** The nearest of `segments` to (x, y): the first of those as near. */
  const nearest = (x: number, y: number, segments: ReadonlyArray<number>) => {
    let best = Infinity,
      at = -1
    for (const k of segments) {
      const { d2 } = segDist2(
        x,
        y,
        line[2 * k]!,
        line[2 * k + 1]!,
        line[2 * k + 2]!,
        line[2 * k + 3]!,
      )
      if (d2 < best) [best, at] = [d2, k]
    }
    return at
  }
  const every = [...lengths.keys()]
  let least = Infinity
  // A model's wheels, 2 m either side of the line, over 10 m runs of it; then past the middle between the legs.
  for (const right of [2, 5])
    for (let from = 0; from + 10 <= TOTAL; from += 1.3) {
      const points = [0, 2.5, 5, 7.5, 10].flatMap((on) =>
          [-right, right].map((side) => pointBeside(line, lengths, from + on, side)),
        ),
        near = segmentsNear(line, points, right + 0.01)
      least = Math.min(least, near.length)
      for (const { x, y } of points) assert.equal(nearest(x, y, near), nearest(x, y, every))
    }
  assert.ok(least < every.length / 4, `${least} of ${every.length} segments at the fewest`)
})
