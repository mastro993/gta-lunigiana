import assert from "node:assert/strict"
import { test } from "node:test"

import { coverAt } from "../../sim/map/cover.ts"
import { isWood, MAP, TILE, treesIn } from "../../sim/map/index.ts"
import { tilesOver } from "../../sim/map/tiles.ts"
import { EDGE, edgeAround, edgeOf, standOver } from "../tree-shape.ts"

/**
 * Where a tree at (x, y) stands open among `others` (x, y pairs), worked out pair by pair: for each
 * neighbour within EDGE, the gap from its bearing to the next one's counter-clockwise; the widest,
 * when half the round or more, is open at its middle: the middles of all as wide.
 */
const bruteOpen = (x: number, y: number, others: ReadonlyArray<number>): Array<number> => {
  const bearings: Array<number> = []
  for (let k = 0; k < others.length; k += 2) {
    const dx = others[k]! - x,
      dy = others[k + 1]! - y,
      d2 = dx * dx + dy * dy
    if (d2 > 0 && d2 <= EDGE * EDGE) bearings.push(Math.atan2(dy, dx))
  }
  const gaps = bearings.map((from) => {
    let gap = 2 * Math.PI
    for (const to of bearings) {
      const turn = (((to - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      if (turn > 0) gap = Math.min(gap, turn)
    }
    return { from, gap }
  })
  // Trees stand on whole metres: a gap within 1e-9 of another (or of half the round) is as wide.
  const widest = Math.max(...gaps.map(({ gap }) => gap))
  return widest < Math.PI - 1e-9
    ? []
    : gaps.filter(({ gap }) => gap > widest - 1e-9).map(({ from, gap }) => from + gap / 2)
}

/** Whether bearing `got` is one of `expected` (NaN for none), the same angle whatever its turn. */
const sameOpen = (got: number, expected: ReadonlyArray<number>): boolean =>
  expected.length === 0
    ? Number.isNaN(got)
    : expected.some((e) => Math.abs(Math.sin((got - e) / 2)) < 1e-9)

test("edgeOf: by Monzone a wood's tree stands open at the middle of the widest gap, half the round or more, between its neighbours within EDGE, as pair by pair says; the same from any box round it, and from none", () => {
  // A 300 m square of woods inside tile 0_0, EDGE and more from its seams, and every tree round it.
  const [x0, y0, x1, y1] = [600, 600, 900, 900]
  assert.deepEqual(tilesOver(x0 - EDGE, y0 - EDGE, x1 + EDGE, y1 + EDGE), ["0_0"])
  const all: Array<number> = []
  treesIn(x0 - 2 * EDGE, y0 - 2 * EDGE, x1 + 2 * EDGE, y1 + 2 * EDGE, (x, y) => all.push(x, y))
  const stand = standOver(x0, y0, x1, y1)
  let open = 0,
    closed = 0
  for (let k = 0; k < all.length; k += 2) {
    const x = all[k]!,
      y = all[k + 1]!
    if (x < x0 || x > x1 || y < y0 || y > y1 || !isWood(coverAt(x, y))) continue
    const expected = bruteOpen(x, y, all),
      got = edgeOf(stand, x, y)
    assert.ok(sameOpen(got, expected), `(${x}, ${y}): ${got}, not ${expected}`)
    // A box of its own, or one just round the tree: the same.
    assert.ok(sameOpen(edgeAround(x, y), expected), `(${x}, ${y}) alone`)
    if (Number.isNaN(got)) closed++
    else open++
  }
  assert.ok(open > 10 && closed > 5 * open, `${open} open, ${closed} closed`)
  // A spot with no tree within EDGE stands open nowhere.
  let empty: readonly [number, number] | undefined
  for (let x = x0; x <= x1 && empty === undefined; x += 5)
    for (let y = y0; y <= y1 && empty === undefined; y += 5)
      if (!all.some((_, n) => n % 2 === 0 && Math.hypot(all[n]! - x, all[n + 1]! - y) <= EDGE))
        empty = [x, y]
  assert.ok(empty !== undefined, "a clearing")
  assert.ok(Number.isNaN(edgeAround(...empty)), "no neighbour")
})

test("edgeOf: a tree by the map's west edge has the mirrors of the trees by it for neighbours, as the apron draws them", () => {
  const { minX } = MAP.bounds
  // The west edge's trees within EDGE of it on the two tiles meeting at Monzone's row (y 0), their
  // mirrors across it.
  let checked = 0,
    open = 0
  for (const key of tilesOver(minX, -TILE, minX + 1, TILE - 1)) {
    const j = Number(key.split("_")[1])
    const all: Array<number> = []
    treesIn(minX, j * TILE - 2 * EDGE, minX + 3 * EDGE, (j + 1) * TILE + 2 * EDGE, (x, y) => {
      all.push(x, y)
      if (x - minX < EDGE) all.push(2 * minX - x, y)
    })
    for (let k = 0; k < all.length; k += 2) {
      const x = all[k]!,
        y = all[k + 1]!
      if (x < minX || x - minX >= EDGE || y < j * TILE || y >= (j + 1) * TILE) continue
      if (y - MAP.bounds.minY < 2 * EDGE || MAP.bounds.maxY - y < 2 * EDGE) continue
      const got = edgeAround(x, y)
      assert.ok(sameOpen(got, bruteOpen(x, y, all)), `(${x}, ${y}): ${got}`)
      checked++
      if (!Number.isNaN(got)) open++
    }
  }
  assert.ok(checked > 1000, `${checked} trees by the edge`)
  assert.ok(open < checked / 4, `${open} of ${checked} open: the mirrors close the edge`)
})
