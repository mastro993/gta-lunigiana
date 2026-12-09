import assert from "node:assert/strict"
import { test } from "node:test"

import { type Building, MAP } from "../../sim/map/index.ts"
import { bellsOf } from "../bells.ts"

/** A 6 m square church `h` m tall centred on (x, y). */
const church = (id: number, x: number, y: number, h: number): Building => ({
  id,
  kind: "church",
  h,
  z0: 0,
  style: "church",
  tint: 0,
  outer: [x - 3, y - 3, x + 3, y - 3, x + 3, y + 3, x - 3, y + 3],
})

/** The district disc named `name` whose centre lies within 50 m of (x, y). */
const disc = (name: string, x: number, y: number) => {
  const d = MAP.districts.find((q) => q.name === name && Math.hypot(q.x - x, q.y - y) < 50)
  assert.ok(d !== undefined, `${name}'s disc near (${x}, ${y})`)
  return d
}

// Regression (issue #23): the bells were kept one per district name, so Comano's hamlet Castello's
// 8.9 m tower silenced Bagnone's hamlet Castello's 8.5 m one, 11.4 km away, which rang before.
test("each district rings its tallest church, two districts of one name each their own", () => {
  const bagnone = disc("Castello", -9687.6, 19614.8),
    comano = disc("Castello", 791.6, 15179.4)
  const bells = bellsOf([
    church(1, bagnone.x, bagnone.y, 8.5),
    church(2, comano.x, comano.y, 8.9),
    church(3, comano.x + 20, comano.y, 7.7),
  ])
  assert.deepEqual(
    bells.map((b) => b.id),
    [1, 2],
  )
})
