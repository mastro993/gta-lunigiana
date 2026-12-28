import "./use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { walkBy } from "../../body.ts"
import { settleFooting } from "../../footing.ts"
import { MANUZZI_STANDS, manuzziStair, manuzziStandPoint } from "../cesena-access.ts"
import { groundZ } from "../ground.ts"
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
