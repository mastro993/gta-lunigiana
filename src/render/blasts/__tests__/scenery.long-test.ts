import assert from "node:assert/strict"
import { test } from "node:test"

import { siteOf } from "../../../sim/__tests__/enclosures.ts"
import { unbroken } from "../../../sim/breaches.ts"
import { heightAt, wallsNear } from "../../../sim/map/index.ts"
import { seasonOn } from "../../../sim/sky/leaves.ts"
import { Scenery } from "../scenery.ts"

const JULY = seasonOn(Date.UTC(2026, 6, 15) / 1000)

test("a blast throws the rails of the fence it takes, and none of one it leaves or that is already gone", () => {
  const { x, y } = siteOf("fence"),
    walls = wallsNear("drive", x - 5, y - 5, x + 5, y + 5).map((w) => ({ ...w }))
  const thrown = (takes: number, standing = walls as ReadonlyArray<(typeof walls)[number]>) => {
    const scenery = new Scenery(() => 0.5)
    scenery.hit(
      {
        x,
        y,
        ground: () => heightAt(x, y),
        season: JULY,
        wind: { x: 0, y: 0 },
        takes,
        walls: standing,
        player: { x, y },
      },
      0,
    )
    return scenery.meshes[0]!.count
  }
  assert.ok(thrown(4) >= 4, `${thrown(4)} rails`)
  assert.equal(thrown(0), 0)
  assert.equal(thrown(4, unbroken(walls, [{ x, y, r: 6 }])), 0)
})
