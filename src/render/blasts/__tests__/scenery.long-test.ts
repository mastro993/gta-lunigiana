import assert from "node:assert/strict"
import { test } from "node:test"

import { siteOf } from "../../../sim/__tests__/enclosures.ts"
import { lone } from "../../../sim/__tests__/vegetation.ts"
import { unbroken } from "../../../sim/breaches.ts"
import { heightAt, treesIn, wallsNear } from "../../../sim/map/index.ts"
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
        down: new Set(),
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

test("the trees round a blast shed leaves, but none that was down before it", () => {
  const { x, y } = lone(),
    ids = new Set<number>()
  treesIn(x - 16, y - 16, x + 16, y + 16, (_x, _y, _size, id) => void ids.add(id))
  const shed = (down: ReadonlySet<number>) => {
    const scenery = new Scenery(() => 0.5)
    scenery.hit(
      {
        x,
        y,
        ground: () => heightAt(x, y),
        season: JULY,
        wind: { x: 0, y: 0 },
        takes: 0,
        down,
        walls: [],
        player: { x, y },
      },
      0,
    )
    return scenery.meshes[2]!.count
  }
  assert.ok(shed(new Set()) > 0)
  assert.equal(shed(ids), 0)
})
