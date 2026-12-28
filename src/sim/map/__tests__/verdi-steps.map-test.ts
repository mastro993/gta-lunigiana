import "./use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { walkBy } from "../../body.ts"
import { settleFooting } from "../../footing.ts"
import { groundZ } from "../ground.ts"
import { tileFromDisk } from "../source.ts"
import { provideTile, tilesOver } from "../tiles.ts"

const x = 463.54,
  y = -438

test("Teatro Verdi: a pedestrian climbs to the guarded landing and descends back to the garden", () => {
  for (const key of tilesOver(x - 10, y - 10, x + 10, y + 10)) provideTile(tileFromDisk(key))
  let at = { x, y },
    footing = groundZ(x, y)
  const start = footing
  const move = (sign: number) => {
    const stepped = walkBy(at, { x: -0.00145 * sign, y: 0.1 * sign }, 0.32, footing)
    assert.ok(!stepped.blocked, "the stair entrance must be clear on foot")
    at = stepped.position
    const next = settleFooting(at.x, at.y, footing)
    assert.ok(Math.abs(next - footing) < 0.35, "feet should gain or lose one riser at a time")
    footing = next
  }
  for (let k = 0; k < 53; k++) move(1)
  assert.ok(footing - start >= 1.8, "feet must reach the upper landing")
  assert.ok(footing - groundZ(at.x, at.y) >= 1.8, "the stairs are not car ground")
  assert.ok(
    walkBy(at, { x: 1.4, y: 0 }, 0.32, footing).blocked,
    "the outer railing guards the landing",
  )
  for (let k = 0; k < 53; k++) move(-1)
  assert.ok(Math.abs(footing - start) < 0.03)
})
