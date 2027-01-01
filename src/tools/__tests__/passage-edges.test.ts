import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { footReach, ONE_LEVEL, ROAD_PAD } from "../../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../../sim/tuning.ts"
import { gridGround } from "../build-ground.ts"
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
/** How far either side of the street's line its walkers stand on its floor, m, and past its ends along it (`onVerge` in src/sim/map/ground-model.ts). */
const REACH = footReach("unclassified", 5),
  HALF = 5 / 2 + ROAD_PAD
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
      assert.ok(
        Math.abs(off(x, y) - REACH) < 0.15 ||
          (Math.abs(Math.max(-x, x - 10) - HALF) < 0.15 && off(x, y) < REACH),
        `at the floor's edge: (${x}, ${y})`,
      )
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

// Regression: the wall round a street passage's open end stood at its walkers' reach, but the game's floor stops its carriageway's
// half past the line's end (`onVerge` in src/sim/map/ground-model.ts), and a walker heading straight out of a 5 m service passage
// 5 m over the ground fell at 2.85 m, before meeting it.
test("passageEdges: on the game's ground, whoever heads out of a passage's open end meets its wall before its floor ends", () => {
  const passage: RoadF = {
      id: 1,
      cls: "service",
      w: 5,
      surface: "asphalt",
      private: false,
      tunnel: true,
      passage: true,
      pts: [
        { x: -20, y: 0 },
        { x: 0, y: 0 },
      ],
    },
    line = { pts: [-20, 0, 0, 0], z: [100, 100] },
    cols = 21,
    rows = 21,
    ground = gridGround(
      {
        cell: 4,
        cols,
        rows,
        x0: -40,
        y0: -40,
        ax: -40,
        ay: -40,
        z: new Float64Array(cols * rows).fill(95),
      },
      [passage],
      [line],
    ),
    floor = ground.roadLevel(0, -10, 0)!,
    walls = pieces(passageEdges(ground, [passage], [line]))
  assert.ok(walls.length > 0)
  for (const degrees of [0, 15, 30, 45, 60, 90]) {
    const ux = Ops.cos((degrees * Math.PI) / 180),
      uy = Ops.sin((degrees * Math.PI) / 180)
    // The first wall on the way out from the line's end, m: the walker's centre stops a body's radius short of it, or more.
    let wall = Infinity
    for (const {
      line: [ax, ay, bx, by],
    } of walls) {
      const ex = bx! - ax!,
        ey = by! - ay!,
        det = ux * -ey + uy * ex
      if (Math.abs(det) < 1e-12) continue
      const s = (ax! * -ey + ay! * ex) / det,
        v = (ux * ay! - uy * ax!) / det
      // Through a joint of two pieces, on either.
      if (s >= 0 && v >= -1e-9 && v <= 1 + 1e-9) wall = Math.min(wall, s)
    }
    let fall = Infinity
    for (let s = 0; s < 8 && fall === Infinity; s += 0.01)
      if (ground.footZ(s * ux, s * uy, floor) < floor - ONE_LEVEL) fall = s
    assert.ok(
      wall - PERSON_RADIUS <= fall,
      `${degrees}° off the way out: the wall ${wall.toFixed(2)} m out, the floor ending ${fall.toFixed(2)} m out`,
    )
  }
})
