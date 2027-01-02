import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Vec2 } from "@typeonce/ritmo-math"

import type { Aim } from "../controls.ts"
import { crosshairAt } from "../crosshair.ts"
import { GUNS } from "../guns.ts"
import { atGrade } from "../map/ground.ts"
import type { Hittable } from "../shots.ts"
import { facing, ON_BATTISTI, TOWARD } from "../testing.ts"
import { axesAt } from "../view.ts"

const { range } = GUNS.basco92
const me = ON_BATTISTI,
  z = atGrade(me.x, me.y)
const DEGREE = Math.PI / 180

/** The point `d` m from the player, `off` degrees beside the street's way. */
const ahead = (d: number, off = 0) => ({
  x: me.x + Ops.cos(me.angle + off * DEGREE) * d,
  y: me.y + Ops.sin(me.angle + off * DEGREE) * d,
})
const person = (at: Vec2.Vec2): Hittable => ({
  id: 7,
  kind: "person",
  axis: { ax: at.x, ay: at.y, bx: at.x, by: at.y },
  r: 0.35,
  z: atGrade(at.x, at.y),
  height: 1.75,
  still: true,
})
/** The pointer over what the picture draws `up` m of height over `at`. */
const pointer = (at: Vec2.Vec2, up = 0, yaw = 0): Aim => {
  const on = Vec2.add(at, Vec2.scale(axesAt(yaw).up, up * Math.sqrt(3)))
  return { by: "pointer", x: on.x - me.x, y: on.y - me.y, yaw }
}
const stick = (d: number, off = 0): Aim => ({
  by: "stick",
  x: ahead(d, off).x - me.x,
  y: ahead(d, off).y - me.y,
  yaw: 0,
})
const from = (aim: Aim, bodies: ReadonlyArray<Hittable> = [], pose = me) =>
  crosshairAt(pose, atGrade(pose.x, pose.y), aim, range, bodies, [])

test("the crosshair stands on the ground under the pointer, and at the gun's range past it", () => {
  const near = from(pointer(ahead(12)))
  assert.ok(Vec2.distance(near, ahead(12)) < 1, `${Vec2.distance(near, ahead(12))} m off`)
  for (const yaw of [0, 2.1]) {
    const far = from(pointer(ahead(60), 0, yaw))
    assert.ok(Math.abs(Vec2.distance(far, me) - range) <= 0.1)
  }
  assert.ok(Vec2.distance(from(pointer(me)), me) >= 0.99, "and never under the player's feet")
})

test("up or down a slope the crosshair stands where the picture draws the ground under the pointer", () => {
  const { up } = axesAt(0),
    rise = Math.sqrt(3)
  /** Whether no ground nearer the camera is drawn over `at`. */
  const shows = (at: Vec2.Vec2) =>
    Array.from({ length: 100 }, (_, i) => (i + 1) / 2).every((d) => {
      const front = Vec2.subtract(at, Vec2.scale(up, d))
      return atGrade(front.x, front.y) < atGrade(at.x, at.y) + d / rise
    })
  for (const way of [1, -1]) {
    let on = 0,
      off = 0
    for (let x = -3000; x <= 3000; x += 200)
      for (let y = -3000; y <= 3000; y += 200) {
        const at = Vec2.add({ x, y }, Vec2.scale(up, 9 * way)),
          higher = atGrade(at.x, at.y) - atGrade(x, y)
        if (Math.abs(higher) < 2 || Math.abs(higher) > 20 || !shows(at) || !shows({ x, y }))
          continue
        const drawn = Vec2.scale(up, 9 * way + higher * rise)
        const found = from({ by: "pointer", ...drawn, yaw: 0 }, [], { x, y, angle: 0 })
        if (Vec2.distance(found, at) < 0.5) on++
        else off++
      }
    // A few lie at a cliff's edge or by a deck, where a step of the search goes by.
    assert.ok(on > 300 && off <= 0.01 * on, `${on} on the ground drawn, ${off} off it`)
  }
})

test("the pointer over a person's drawn head, body or feet aims at the person", () => {
  const at = ahead(12)
  for (const yaw of [0, 1, 4])
    for (const up of [0.05, 0.9, 1.7]) {
      const level = person(at).z - z,
        found = from(pointer(at, up + level, yaw), [person(at)])
      assert.ok(found.person, `${up} m up, the view turned by ${yaw}`)
      assert.ok(Vec2.distance(found, at) < 0.01)
    }
  assert.ok(!from(pointer(at, 2.6), [person(at)]).person, "over their head")
  assert.ok(!from(pointer(ahead(12, 8), 0.9), [person(at)]).person, "beside them")
  // Out of range, they are not aimed at.
  assert.ok(!from(pointer(ahead(range + 3), 0.9), [person(ahead(range + 3))]).person)
})

test("of two people drawn over each other the pointer takes the one in front", () => {
  const { up } = axesAt(0),
    front = ahead(10),
    back = Vec2.add(front, Vec2.scale(up, 1))
  const found = from(pointer(front, 1.2), [person(back), person(front)])
  assert.ok(Vec2.distance(found, front) < 0.01)
})

test("a stick takes the person nearly in its way; a pointer takes nobody it is not on", () => {
  for (const off of [-3, 3]) {
    const at = ahead(15, off)
    const found = from(stick(1), [person(at)])
    assert.ok(found.person && Vec2.distance(found, at) < 0.01, `a person ${off}° off`)
    assert.ok(!from(pointer(ahead(15)), [person(at)]).person)
  }
  const past = from(stick(1), [person(ahead(15, 5))])
  assert.ok(!past.person && Math.abs(Vec2.distance(past, me) - range) < 0.01)
  // The nearer of two, whichever is more in line.
  const nearer = from(stick(1), [person(ahead(15)), person(ahead(9, 3))])
  assert.ok(Vec2.distance(nearer, ahead(9, 3)) < 0.01)
})

test("a person behind a house turns no crosshair red under the pointer", () => {
  const pose = { ...facing(5), angle: TOWARD },
    yaw = TOWARD + Math.PI / 4
  const red = (d: number) => {
    const at = facing(d),
      up = person(at).z - atGrade(pose.x, pose.y) + 0.9,
      on = Vec2.add(at, Vec2.scale(axesAt(yaw).up, up * Math.sqrt(3)))
    return from({ by: "pointer", x: on.x - pose.x, y: on.y - pose.y, yaw }, [person(at)], pose)
      .person
  }
  assert.ok(red(2))
  assert.ok(!red(-4))
})

test("a stick never takes a person behind a house, and at rest aims the way the player faces", () => {
  const pose = { ...facing(6), angle: TOWARD }
  const lean: Aim = { by: "stick", x: Ops.cos(TOWARD), y: Ops.sin(TOWARD), yaw: 0 }
  assert.ok(!from(lean, [person(facing(-4))], pose).person)
  assert.ok(from(lean, [person(facing(1))], pose).person)
  const rest = from({ by: "stick", x: 0, y: 0, yaw: 0 })
  assert.ok(Vec2.distance(rest, ahead(range)) < 0.01)
})

test("while a hill hides the player the pointer takes the ground at their level, not the slope in front of it", () => {
  /** A spot round Monzone with the ground 20 m toward the camera higher than the sight line to their feet. */
  const { up } = axesAt(0)
  const find = () => {
    for (let x = -3000; x <= 3000; x += 40)
      for (let y = -3000; y <= 3000; y += 40) {
        const front = Vec2.subtract({ x, y }, Vec2.scale(up, 20))
        if (atGrade(front.x, front.y) > atGrade(x, y) + 20 / Math.sqrt(3) + 2)
          return { x, y, angle: 0 }
      }
    return assert.fail("no steep slope near Monzone")
  }
  const pose = find()
  const found = from({ by: "pointer", x: 6, y: 2, yaw: 0 }, [], pose)
  assert.ok(Vec2.distance(found, { x: pose.x + 6, y: pose.y + 2 }) < 0.01)
})
