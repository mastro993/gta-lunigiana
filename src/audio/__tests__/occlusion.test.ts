import assert from "node:assert/strict"
import { test } from "node:test"

import { type Building, heightAt } from "../../sim/map/index.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { pathDifference } from "../occlusion.ts"
import { HELD, residentAround } from "../testing.ts"

// The tiles round the meadow, Monzone Alto and Monte San Giorgio in memory, as around the player in the game: every path
// reads the exact terrain.
residentAround(
  [
    { x: -329, y: 1078 },
    { x: 5, y: -326 },
    { x: 985.7, y: -563.4 },
  ],
  HELD,
)

/** A point `up` m above the ground at (x, y). */
const at = (x: number, y: number, up = 1.6) => ({ x, y, z: heightAt(x, y) + up })

test("an open, flat meadow hides nothing", () => {
  assert.equal(pathDifference(at(-329, 1078), at(-269, 1078)), 0)
})

test("the 30 m church tower of Monzone Alto shadows the street behind it, but not from above its roof", () => {
  assert.ok(pathDifference(at(-20, -326), at(30, -326)) > 10)
  assert.equal(pathDifference(at(-20, -326, 200), at(30, -326, 200)), 0)
})

test("a bell at the top of the 30 m tower rings out over its own walls", () => {
  // Monzone Alto's church tower, the tallest building of its block (the map's tallest stand elsewhere).
  // The broad phase hands every building of the 64 m cells the box touches, whose corner the whole
  // map's buildings set, so the block is those whose box meets it.
  const block: Array<Building> = []
  buildingsIn(-20, -340, 30, -310, (_, building, [x0, y0, x1, y1]) => {
    if (x1 >= -20 && x0 <= 30 && y1 >= -340 && y0 <= -310) block.push(building)
  })
  const tower = block.reduce((a, b) => (b.h > a.h ? b : a))
  assert.ok(tower.kind === "church" && tower.h > 29, `${tower.kind} ${tower.h} m`)
  const xs = tower.outer.filter((_, k) => k % 2 === 0),
    ys = tower.outer.filter((_, k) => k % 2 === 1)
  const bell = {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
    z: tower.z0 + tower.h,
  }
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4,
      below = { x: bell.x + 50 * Math.cos(a), y: bell.y + 50 * Math.sin(a), z: bell.z - 5 }
    assert.equal(pathDifference(bell, below), 0, `towards ${45 * k}°`)
    assert.equal(pathDifference(below, bell), 0, `from ${45 * k}°`)
  }
})

test("Monte San Giorgio stands between its two flanks, with no building on the way", () => {
  const west = at(785.7, -563.4),
    east = at(1185.7, -563.4)
  let buildings = 0
  buildingsIn(west.x, west.y, east.x, east.y, () => buildings++)
  assert.equal(buildings, 0)
  assert.ok(pathDifference(west, east) > 10)
  assert.equal(pathDifference(west, west), 0)
})

test("a search for an edge over `enough` m gives one where there is one, and else the exact largest", () => {
  // From Monzone Alto's street, the meadow and Monte San Giorgio outward, 40 to 960 m: flat ways, walls and hills.
  for (const from of [at(-20, -326), at(-329, 1078), at(985.7, -563.4)])
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12,
        r = 40 + 40 * k,
        to = at(from.x + r * Math.cos(a), from.y + r * Math.sin(a)),
        exact = pathDifference(from, to)
      // At least the deepest of the ground's samples, one every 7 m from 3 m in (a wall may be deeper).
      for (let s = 3; s <= r - 3; s += 7) {
        const top = heightAt(from.x + s * Math.cos(a), from.y + s * Math.sin(a))
        if (top <= from.z + ((to.z - from.z) * s) / r) continue
        const over = Math.hypot(s, top - from.z) + Math.hypot(r - s, top - to.z)
        assert.ok(exact >= over - Math.hypot(r, to.z - from.z) - 1e-6, `${exact} m, ${s} m along`)
      }
      for (const enough of [0, 0.05, 1, 30]) {
        const found = pathDifference(from, to, enough)
        if (exact > enough) assert.ok(found > enough && found <= exact, `${found} of ${exact} m`)
        else assert.equal(found, exact)
      }
    }
})
