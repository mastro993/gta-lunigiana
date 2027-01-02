import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import {
  aimSlide,
  axesAt,
  followYaw,
  nearestSeat,
  QUARTER,
  restAxes,
  screenAxes,
  VIEW_REACH,
} from "../view.ts"

const near = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) < 1e-12 && Math.abs(a.y - b.y) < 1e-12

test("at any quarter turn a view turned by yaw has the quarter turn's screen axes", () => {
  for (const turns of [0, 1, 2, 3, -1, 6]) {
    const turned = axesAt(turns * QUARTER),
      seat = screenAxes(turns)
    assert.ok(near(turned.up, seat.up) && near(turned.right, seat.right), `turns ${turns}`)
  }
})

test("the driving view's screen-up points along the car's heading, screen-right a quarter clockwise of it", () => {
  for (const heading of [0, 1, -2.5, Math.PI, 7]) {
    const { up, right } = restAxes(0, heading)
    assert.ok(near(up, { x: Ops.cos(heading), y: Ops.sin(heading) }), `up at ${heading}`)
    assert.ok(near(right, { x: Ops.sin(heading), y: -Ops.cos(heading) }), `right at ${heading}`)
  }
  assert.equal(restAxes(3, undefined), screenAxes(3), "on foot, the seat's own axes")
})

test("the nearest seat is counted on from the last count, so it winds with the view instead of jumping a whole turn", () => {
  assert.equal(
    nearestSeat(0, followYaw(-Math.PI / 4)),
    0,
    "a car heading south-east: the home seat",
  )
  assert.equal(nearestSeat(0, 0.7), 0)
  assert.equal(nearestSeat(0, 0.9), 1)
  assert.equal(nearestSeat(4, 0), 4, "seat 0, counted a whole turn on")
  assert.equal(nearestSeat(-1, 2 * Math.PI - 0.1), 0, "a whole turn more of yaw is the same seat")
  assert.equal(nearestSeat(7, 3 * QUARTER), 7)
  assert.equal(nearestSeat(7, 2 * QUARTER), 6)
})

/** Half the picture on foot, 33.75 m tall on the screen, as the ground it shows from 30° up: twice as far up the screen. */
const picture = (aspect: number) => ({ x: (33.75 / 2) * aspect, y: 33.75 })

test("aiming slides the view until the crosshair is in the picture, and shows no ground past the view's reach", () => {
  for (const [name, aspect] of [
    ["4:3", 4 / 3],
    ["16:9", 16 / 9],
    ["19.5:9", 19.5 / 9],
    ["21:9", 21 / 9],
  ] as const) {
    const half = picture(aspect)
    // Every class's range, the pistol's 25 m to the sniper rifle's 80 m.
    for (const range of [15, 25, 30, 45, 50, 55, 65, 80])
      for (let degree = 0; degree < 360; degree++) {
        const at = (degree * Math.PI) / 180,
          aim = { x: range * Ops.cos(at), y: range * Ops.sin(at) },
          slide = aimSlide(aim, half),
          say = `${name}, ${range} m at ${degree}°`
        const corner = Ops.hypot(half.x + Math.abs(slide.x), half.y + Math.abs(slide.y))
        assert.ok(corner <= VIEW_REACH + 1e-9, `${say}: a corner ${corner} m off`)
        // How much of the way to the crosshair lies in the picture.
        const shown = Math.min(
          1,
          (half.x + Math.abs(slide.x)) / Math.abs(aim.x),
          (half.y + Math.abs(slide.y)) / Math.abs(aim.y),
        )
        assert.ok(shown === 1, `${say}: only ${shown * range} m shows`)
      }
  }
})

test("a crosshair well inside the picture slides nothing, and one past its edge stands 3 m inside it", () => {
  const half = picture(16 / 9)
  assert.deepEqual(aimSlide({ x: 20, y: -25 }, half), { x: 0, y: 0 })
  assert.deepEqual(aimSlide({ x: -60, y: 0 }, half), { x: -33, y: 0 })
  assert.deepEqual(aimSlide({ x: 0, y: 50 }, half), { x: 0, y: 19.25 })
})
