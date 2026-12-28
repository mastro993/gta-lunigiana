import "./use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { walkBy } from "../../body.ts"
import { settleFooting } from "../../footing.ts"
import { MANUZZI_STANDS, manuzziPoint, manuzziStair, manuzziStandPoint } from "../cesena-access.ts"
import { footZ, groundZ } from "../ground.ts"
import { tileFromDisk } from "../source.ts"
import { provideTile, tilesOver } from "../tiles.ts"

test("the Manuzzi exterior stairs lead into every stand and back to the concourse", () => {
  for (const stand of MANUZZI_STANDS) {
    const stair = manuzziStair(stand)
    const point = (s: number, t: number) => manuzziStandPoint(stand, s, t)
    const mid = stand.back + stair.width / 2
    let [x, y] = point(stair.start - 0.6, mid)
    for (const key of tilesOver(x - 45, y - 45, x + 45, y + 45)) provideTile(tileFromDisk(key))
    let z = groundZ(x, y)
    const start = z
    const walk = (s: number, t: number) => {
      const [toX, toY] = point(s, t)
      const result = walkBy({ x, y }, { x: toX - x, y: toY - y }, 0.32, z)
      assert.ok(!result.blocked, "the route from the concourse into the stand must be clear")
      x = result.position.x
      y = result.position.y
      const next = settleFooting(x, y, z)
      assert.ok(Math.abs(next - z) < 0.65, "feet should follow the treads without a jump")
      z = next
    }
    const ascend = Array.from(
      { length: 1 + Math.ceil((stair.center - stair.start + 0.55) * 10) },
      (_, k) => Math.min(stair.center, stair.start - 0.55 + k * 0.1),
    )
    for (const s of ascend) {
      walk(s, mid)
      if (s > stair.start + 0.6 && s < stair.a - 0.45) {
        const [insideX, insideY] = point(s, stand.back - 0.25)
        assert.ok(
          walkBy({ x, y }, { x: insideX - x, y: insideY - y }, 0.32, z).blocked,
          "the wall beside the flight must keep walkers on the steps until the landing",
        )
      }
    }
    assert.ok(z - start > 5, "the exterior stair must gain the height of the stand")
    const [railX, railY] = point(stair.center, stand.back + stair.width + 0.75)
    assert.ok(walkBy({ x, y }, { x: railX - x, y: railY - y }, 0.32, z).blocked)
    walk(stair.center, stand.back + 0.25)
    walk(stair.center, stand.back - 0.4)
    assert.ok(Math.abs(z - stair.top) < 0.04, "the rear tread joins the landing")
    assert.ok(z - groundZ(x, y) > 5, "the steps must not carry vehicles")
    walk(stair.center, stand.back + 0.25)
    walk(stair.center, mid)
    for (const s of ascend.toReversed()) walk(s, mid)
    walk(stair.start - 0.6, mid)
    assert.ok(Math.abs(z - start) < 0.04)
  }
})

test("the Manuzzi rear aisles lead through both corners, but the lower end rows stay enclosed", () => {
  const east = MANUZZI_STANDS[1]
  for (const end of [MANUZZI_STANDS[2], MANUZZI_STANDS[3]]) {
    const point = (u: number, v: number) => manuzziPoint(u, end.sign * v)
    const [x0, y0] = point(end.to, end.back)
    for (const key of tilesOver(x0 - 45, y0 - 45, x0 + 45, y0 + 45)) provideTile(tileFromDisk(key))
    let [x, y] = point(end.to - 2, end.back - 0.45)
    const top = manuzziStair(end).top
    let z = footZ(x, y)
    assert.ok(Math.abs(z - top) < 0.04)
    const walk = (u: number, v: number) => {
      const [toX, toY] = point(u, v)
      const result = walkBy({ x, y }, { x: toX - x, y: toY - y }, 0.32, z)
      assert.ok(!result.blocked, "a baked wall closes the rear aisle")
      x = result.position.x
      y = result.position.y
      z = settleFooting(x, y, z)
      assert.ok(Math.abs(z - top) < 0.04, "footing leaves the rear tread")
    }
    for (let u = end.to - 1.9; u < east.back - 0.45; u += 0.1) walk(u, end.back - 0.45)
    const [outsideX, outsideY] = point(east.back + 1, end.back - 0.45)
    assert.ok(walkBy({ x, y }, { x: outsideX - x, y: outsideY - y }, 0.32, z).blocked)
    const edge = end.sign < 0 ? -east.from : east.to
    for (let v = end.back - 0.45; v > edge - 2; v -= 0.1) walk(east.back - 0.45, v)
    const [lowerX, lowerY] = point(end.to - 1, end.first + 3.225)
    const [wallX, wallY] = point(end.to + 1, end.first + 3.225)
    assert.ok(
      walkBy(
        { x: lowerX, y: lowerY },
        { x: wallX - lowerX, y: wallY - lowerY },
        0.32,
        footZ(lowerX, lowerY),
      ).blocked,
    )
  }
})
