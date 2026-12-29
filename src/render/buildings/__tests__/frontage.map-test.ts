// The fronts on the real maps (issue #163, docs/specs/building-types.md): the post office the spec
// names shows its sign, and what the town centres hang on their fronts keeps clear of the streets.
import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing } from "../../../sim/collide.ts"
import { SIGNS } from "../../../sim/map/building-types.ts"
import type { Building } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { terrainY } from "../../ground.ts"
import { PALETTE } from "../../palette.ts"
import { residentAround } from "../../testing.ts"
import { columnsOf, doorEdge } from "../facades.ts"
import { frontageOf } from "../frontage.ts"
import { lookOf } from "../recipes.ts"
import { TRADES } from "../signs.ts"
import { pointOn, wallsOf } from "../walls.ts"
import { drawn, facesOf } from "./shapes.ts"

/** The front of `b`, where it has a wall that carries a door. */
const frontWall = (b: Building) => {
  const edge = doorEdge(b),
    wall = wallsOf(b.outer)[edge]
  return wall !== undefined && columnsOf(b, edge, wall.len).some(({ door }) => door)
    ? wall
    : undefined
}

test("Pontremoli's post office shows the Poste's yellow and blue on its front, by day and in the glow layer", () => {
  const [x, y] = [-19975, 23712],
    found: Array<Building> = []
  residentAround([{ x, y }], 60)
  buildingsIn(x, y, x, y, (_i, b) => {
    if (b.sign === "post" && pointInRing(x, y, b.outer)) found.push(b)
  })
  assert.equal(found.length, 1)
  const { solid, glow } = drawn(found[0]!),
    wall = frontWall(found[0]!)!
  for (const hex of [PALETTE.signYellow, PALETTE.posteBlue]) {
    assert.ok(facesOf(solid, hex).length >= 2)
    const quad = facesOf(glow, hex)
    assert.equal(quad.length, 2)
    for (const { at } of quad)
      for (const k of [0, 3, 6]) {
        const dx = at[k]! - wall.ax,
          dy = -at[k + 2]! - wall.ay,
          out = dx * wall.dy - dy * wall.dx,
          over = at[k + 1]! - terrainY(...pointOn(wall, wall.len / 2, 1))
        assert.ok(out > 0.2 && out < 0.3, `${out} m off the front`)
        assert.ok(over > 2 && over < 4.5, `${over} m over the ground`)
      }
  }
})

test("nine in ten of the buildings with a trade's sign and a front show its board, and each sign has some", (t) => {
  for (const sign of SIGNS) {
    if (TRADES[sign].board === undefined) continue
    const all = wholeMap().buildings.filter(
        (b) => b.sign === sign && b.type !== "ruin" && frontWall(b) !== undefined,
      ),
      boards = all.filter((b) => frontageOf(b, lookOf(b))?.board !== undefined)
    t.diagnostic(`${sign}: ${boards.length} of ${all.length}`)
    assert.ok(boards.length > 0 && boards.length >= 0.9 * all.length, sign)
  }
})

test("most town halls and barracks fly the flag", (t) => {
  for (const type of ["town-hall", "police"] as const) {
    const all = wholeMap().buildings.filter(
        (b) => b.type === type && b.annexOf === undefined && (frontWall(b)?.len ?? 0) >= 5,
      ),
      flying = all.filter((b) => {
        residentAround([{ x: b.outer[0]!, y: b.outer[1]! }], 100)
        return facesOf(drawn(b).solid, PALETTE.flagGreen).length > 0
      })
    t.diagnostic(`${type}: ${flying.length} of ${all.length}`)
    assert.ok(flying.length > 0.7 * all.length, `${type}: ${flying.length} of ${all.length}`)
  }
})
