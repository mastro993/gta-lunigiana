import assert from "node:assert/strict"
import { test } from "node:test"

import { BUILDING_TYPES } from "../../../sim/map/building-types.ts"
import { yOf } from "../../ground.ts"
import { columnsOf, doorEdge, eaveOf, RHYTHMS, storeysOf } from "../facades.ts"
import { house, oblong, placed } from "./shapes.ts"

const { x, y } = { x: house().outer[0]!, y: house().outer[1]! }

test("every type's columns stand whole on their wall, clear of its corners and of one another, at any length", () => {
  for (const type of BUILDING_TYPES)
    for (let len = 2.5; len < 40; len += 0.37)
      for (let id = 1; id <= 5; id++) {
        const b = house({
            id,
            type,
            outer: placed(oblong(len, 8), 0, x, y),
            front: id % 2 === 0 ? 0 : 1,
          }),
          columns = columnsOf(b, 0, len),
          what = `${type} ${id} on ${len.toFixed(2)} m`
        let end = 0.4 - 1e-9
        for (const { s, half } of columns) {
          assert.ok(
            half > 0.2 && s - half >= end,
            `${what}: a column from ${s - half}, the last to ${end}`,
          )
          end = s + half
        }
        assert.ok(end <= len - 0.4 + 1e-9, `${what}: the last ends at ${end}`)
        assert.equal(
          columns.some((c) => c.door),
          id % 2 === 0 && "door" in RHYTHMS[type],
        )
      }
})

test("a wall under 2.5 m or against another building carries no opening", () => {
  assert.deepEqual(columnsOf(house(), 0, 2.4), [])
  assert.ok(columnsOf(house(), 0, 2.5).length > 0)
  assert.deepEqual(columnsOf(house({ shared: [0] }), 0, 12), [])
})

test("the door is on the front, else on the longest wall no other building stands against", () => {
  assert.equal(doorEdge(house()), 0)
  assert.equal(doorEdge(house({ front: 3 })), 3)
  assert.equal(doorEdge(house({ shared: [0, 1] })), 2)
  assert.equal(doorEdge(house({ shared: [0, 1, 2, 3] })), -1)
})

test("storeys keep their type's height, with a metre of raised ground floor at most, and shrink to fit low walls", () => {
  const storeys = (h: number) => {
    const b = house({ h })
    return storeysOf(b, yOf(b.z0) + h)
  }
  // The villetta's are 2.9 m: Aulla's two-storey ones stand 7.4 to 8.2 m to the eaves.
  assert.deepEqual(storeys(6), { count: 2, height: 2.9 })
  assert.equal(storeys(8.2).count, 2)
  assert.ok(Math.abs(storeys(8.2).height - 3.6) < 1e-9)
  assert.equal(storeys(2.5).count, 1)
  assert.ok(Math.abs(storeys(2.5).height - 2.5) < 1e-9)
  assert.equal(storeys(15).count, 5)
})

test("the eaves stand over the lowest ground by the walls' height at least", () => {
  const b = house()
  assert.ok(eaveOf(b) >= yOf(b.z0) + b.h)
})
