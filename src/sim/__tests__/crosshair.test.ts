import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Vec2 } from "@typeonce/ritmo-math"

import type { Aim } from "../controls.ts"
import { crosshairAt } from "../crosshair.ts"
import { GUN_KEYS, GUNS } from "../guns.ts"
import { atGrade } from "../map/ground.ts"
import type { Hittable } from "../shots.ts"
import { facing, ON_BATTISTI, TOWARD } from "../testing.ts"
import { axesAt } from "../view.ts"
import { BENEATH, CENTRELINE, DECK_Z, ROAD_Z } from "./viaduct.ts"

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

test("on a viaduct's deck neither a pointer on the bare deck nor a stick takes who stands on the road under it", () => {
  const { along, at } = CENTRELINE,
    pose = { x: at.x - along.x * 8, y: at.y - along.y * 8, angle: 0 },
    under = { ...person(BENEATH), z: ROAD_Z },
    on = { ...person({ x: at.x + along.x * 4, y: at.y + along.y * 4 }), z: DECK_Z }
  const aimed = (aim: Aim, body: Hittable) => crosshairAt(pose, DECK_Z, aim, range, [body], [])
  const to = ({ axis }: Hittable) => ({ x: axis.ax - pose.x, y: axis.ay - pose.y })
  // The view turned so that the deck runs up the screen, either way: it is drawn over the road for its whole length.
  const { up } = axesAt(0),
    base = Ops.atan2(along.y, along.x) - Ops.atan2(up.y, up.x)
  for (const yaw of [base, base + Math.PI]) {
    const over = (body: Hittable): Aim => ({
      by: "pointer",
      ...Vec2.add(to(body), Vec2.scale(axesAt(yaw).up, (body.z + 0.9 - DECK_Z) * Math.sqrt(3))),
      yaw,
    })
    const found = aimed(over(under), under)
    assert.ok(!found.person && Math.abs(found.ground - DECK_Z) < 1, `on the deck, ${found.ground}`)
    assert.ok(aimed(over(on), on).person, "someone on the deck")
  }
  const lean = (body: Hittable): Aim => ({ by: "stick", ...to(body), yaw: 0 })
  assert.ok(!aimed(lean(under), under).person)
  assert.ok(aimed(lean(on), on).person)
})

test("a person a rise of the ground hides from the camera is not aimed at, and one it hides from the player turns nothing red", () => {
  const { up } = axesAt(0)
  /** Whether the ground between `a`, `over` m over it, and `b` rises over the straight line between them. */
  const risesOver = (a: Vec2.Vec2, za: number, b: Vec2.Vec2, zb: number, by: number) =>
    Array.from({ length: 39 }, (_, i) => (i + 1) / 40).some((t) => {
      const p = Vec2.add(a, Vec2.scale(Vec2.subtract(b, a), t))
      return atGrade(p.x, p.y) > za + (zb - za) * t + by
    })
  const shown = (at: Vec2.Vec2, z: number) =>
    !risesOver(at, z, Vec2.subtract(at, Vec2.scale(up, 60)), z + 60 / Math.sqrt(3), -0.3)
  let veiled = 0,
    behind = 0,
    open = 0
  for (let x = -3000; x <= 3000; x += 150)
    for (let y = -3000; y <= 3000; y += 150)
      for (let way = 0; way < 4; way++) {
        const pose = { x, y, angle: 0 },
          z = atGrade(x, y),
          at = Vec2.add(pose, { x: Ops.cos(way * 1.57) * 18, y: Ops.sin(way * 1.57) * 18 }),
          body = person(at)
        // The pointer looks 30 m up from the player's level.
        if (!shown(pose, z) || Math.abs(body.z - z) > 12) continue
        const on = Vec2.add(at, Vec2.scale(up, (body.z + 0.9 - z) * Math.sqrt(3))),
          found = from({ by: "pointer", x: on.x - x, y: on.y - y, yaw: 0 }, [body], pose),
          stuck = from({ by: "stick", x: at.x - x, y: at.y - y, yaw: 0 }, [body], pose)
        if (
          risesOver(
            at,
            body.z + 0.9,
            Vec2.subtract(at, Vec2.scale(up, 25)),
            body.z + 0.9 + 25 / Math.sqrt(3),
            1,
          )
        ) {
          veiled++
          assert.ok(!found.person, `hidden from the camera at ${x}, ${y}, way ${way}`)
        }
        if (risesOver(pose, z + 1.4, at, body.z + 1.05, 0.3)) {
          behind++
          assert.ok(!found.person && !stuck.person, `behind a rise at ${x}, ${y}, way ${way}`)
        } else if (shown(at, body.z) && found.person && stuck.person) open++
      }
  assert.ok(veiled > 20 && behind > 20 && open > 200, `${veiled} ${behind} ${open}`)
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

test("every gun's crosshair stops at its own range past it, and takes the person whose head is under the pointer", () => {
  const at = ahead(12)
  for (const gun of GUN_KEYS) {
    const reach = GUNS[gun].range
    const far = crosshairAt(me, z, pointer(ahead(reach * 1.5)), reach, [], [])
    const off = Vec2.distance(far, me) - reach
    assert.ok(Math.abs(off) <= 0.1, `${gun}: ${off} m past its range`)
    const head = crosshairAt(me, z, pointer(at, 1.7), reach, [person(at)], [])
    assert.ok(head.person && Vec2.distance(head, at) < 0.1, `${gun}: not on the person`)
  }
})
