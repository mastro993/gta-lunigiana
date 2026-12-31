import assert from "node:assert/strict"
import { test } from "node:test"

import { footReach, ONE_LEVEL } from "../../sim/map/kinds.ts"
import type { RoadF } from "../features.ts"
import { type EdgeGround, passageEdges } from "../passage-edges.ts"

/** Under a house: a building passage. */
const PASSAGE: Partial<RoadF> = { tunnel: true, passage: true }
/** A 5 m street along y 0 from x 0 to 10, under a house (a building passage) unless `as` says otherwise. */
const street = (as = PASSAGE): RoadF => ({
  id: 1,
  cls: "unclassified",
  w: 5,
  surface: "asphalt",
  private: false,
  pts: [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
  ],
  ...as,
})
const LINE = { pts: [0, 0, 10, 0] }
/** How far either side of the street's line its walkers stand on its floor, m. */
const REACH = footReach("unclassified", 5)
/** The floor at 100 m; the footing past it 100 m but north of y 2, where a bank falls to `bank` (and east of x `on`, where a street goes on at the floor's level). */
const ground = (bank: number, on = Infinity): EdgeGround => ({
  footZ: (x, y) => (y > 2 && x < on ? bank : 100),
  roadLevel: () => 100,
})
/** The walls' pieces as [ax, ay, bx, by], with their levels. */
const pieces = ({ walls, levels }: ReturnType<typeof passageEdges>) =>
  levels.map((level, k) => ({ level, line: walls.slice(4 * k, 4 * k + 4) }))
/** How far (x, y) lies from the street's line, m. */
const off = (x: number, y: number) => Math.hypot(x - Math.min(10, Math.max(0, x)), y)

// Regression: a passage's floor holds its street's level out to its walkers' reach, past its house too, and in Gragnola a walker
// fleeing along the floor of 700763260 stepped off its side onto the stream's bank 5 m under it.
test("passageEdges: a passage's floor is walled at its level along its edge where the bank past it falls a level, and nowhere else", () => {
  const walls = pieces(passageEdges(ground(95), [street()], [LINE]))
  assert.ok(walls.length > 0)
  assert.ok(walls.every(({ level }) => level === 100))
  for (const { line } of walls)
    for (const [x, y] of [
      [line[0]!, line[1]!],
      [line[2]!, line[3]!],
    ] as const) {
      assert.ok(y > 0, `on the bank's side alone: (${x}, ${y})`)
      assert.ok(Math.abs(off(x, y) - REACH) < 0.15, `at the floor's edge: (${x}, ${y})`)
    }
  const north = walls.filter(({ line }) => line[1] === line[3] && Math.abs(line[1]! - REACH) < 0.1)
  assert.ok(
    Math.max(...north.map(({ line }) => Math.max(line[0]!, line[2]!))) -
      Math.min(...north.map(({ line }) => Math.min(line[0]!, line[2]!))) >
      9.9,
    "all along its side",
  )
})

test("passageEdges: no wall where the bank falls less than a level, nor where a street goes on at the floor's level", () => {
  assert.deepEqual(passageEdges(ground(100 - ONE_LEVEL + 0.2), [street()], [LINE]).walls, [])
  const walls = pieces(passageEdges(ground(95, 10), [street()], [LINE]))
  assert.ok(walls.length > 0)
  assert.ok(
    walls.every(({ line }) => line[0]! < 10.2 && line[2]! < 10.2),
    "none round the end a street goes on from",
  )
})

test("passageEdges: only a building passage's floor: a street at grade, a bored tunnel and a bridge have walls of their own or none", () => {
  for (const as of [{}, { tunnel: true }, { bridge: true }] as const)
    assert.deepEqual(passageEdges(ground(95), [street(as)], [LINE]).walls, [])
})
