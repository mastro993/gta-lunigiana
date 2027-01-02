import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { wallsAlong } from "../body.ts"
import { GUNS } from "../guns.ts"
import { atGrade, groundZ } from "../map/ground.ts"
import { flight, type Hittable, MUZZLE } from "../shots.ts"
import { facing, MID, TOWARD } from "../testing.ts"
import { across, siteOf } from "./enclosures.ts"
import { OVER } from "./viaduct.ts"

const { range } = GUNS.basco92

/** Someone standing at `at`, on the ground or on a level `z`. */
const person = (at: Vec2.Vec2, z = atGrade(at.x, at.y)): Hittable => ({
  id: 7,
  kind: "person",
  axis: { ax: at.x, ay: at.y, bx: at.x, by: at.y },
  r: 0.35,
  z,
  height: 1.75,
  still: true,
})

/** Fires level from `from`, standing at `z`, straight at `target`, aimed at it unless `aim` says else. */
const fire = (
  from: Vec2.Vec2,
  target: Vec2.Vec2,
  bodies: ReadonlyArray<Hittable>,
  { z = atGrade(from.x, from.y), aim = target } = {},
) =>
  flight(
    {
      x: from.x,
      y: from.y,
      z,
      angle: Ops.atan2(target.y - from.y, target.x - from.x),
      climb: 0,
      range,
      aim,
    },
    bodies,
    [],
  )
const far = (a: Vec2.Vec2, b: Vec2.Vec2) => Ops.hypot(a.x - b.x, a.y - b.y)

test("with nothing in its way a bullet hits whom it is aimed at, and misses past the gun's range", () => {
  const from = facing(5)
  const along = (d: number) => ({
    x: from.x + Ops.cos(TOWARD + Math.PI / 2) * d,
    y: from.y + Ops.sin(TOWARD + Math.PI / 2) * d,
  })
  const hit = fire(from, along(6), [person(along(6))])
  assert.equal(hit.met, "person")
  assert.equal(hit.who, 7)
  assert.ok(Math.abs(far(hit, from) - 5.65) < 0.01)
  const beside = {
    x: along(6).x + Ops.cos(TOWARD) * 0.5,
    y: along(6).y + Ops.sin(TOWARD) * 0.5,
  }
  assert.notEqual(fire(from, along(6), [person(beside)]).who, 7, "half a metre beside it")
  assert.ok(far(fire(from, along(6), []), from) <= range + 1e-9)
})

test("a house stops a bullet at its wall, whoever stands behind it", () => {
  const from = facing(10),
    behind = facing(-3)
  const ray = fire(from, behind, [person(behind)])
  assert.equal(ray.met, "wall")
  assert.ok(far(ray, MID) < 0.3, `${far(ray, MID)} m from the wall's face`)
  // Its face looks back at the shooter: the mark is drawn on it.
  assert.ok(Ops.cos(ray.faces! - (TOWARD + Math.PI)) > 0.99)
})

test("a rise of the ground stops a bullet short of who stands behind it", () => {
  /** The way from (x, y) at `angle`, when the hill between its ends stands over the line from muzzle to chest, with no wall on it. */
  const crest = (x: number, y: number, angle: number) => {
    const to = { x: x + Ops.cos(angle) * 20, y: y + Ops.sin(angle) * 20 },
      z = atGrade(x, y),
      over = groundZ(x + Ops.cos(angle) * 10, y + Ops.sin(angle) * 10, z, true)
    return over > z + MUZZLE + 0.2 &&
      over > atGrade(to.x, to.y) + 1.75 + 0.2 &&
      wallsAlong("drive", x, y, to.x - x, to.y - y, 0).length === 0
      ? { from: { x, y }, to }
      : undefined
  }
  const find = () => {
    for (let x = 1600; x <= 2000; x += 20)
      for (let y = -1100; y <= -700; y += 20)
        for (const angle of [0, 0.8, 1.6, 2.4]) {
          const found = crest(x, y, angle)
          if (found !== undefined) return found
        }
    return assert.fail("no crest near Monzone")
  }
  const { from, to } = find()
  const ray = fire(from, to, [person(to)])
  assert.equal(ray.met, "ground")
  assert.ok(far(ray, from) < 10)
  assert.ok(Math.abs(ray.z - groundZ(ray.x, ray.y, ray.z, true)) < 0.1, "it ends on the ground")
})

test("a bridge's parapet stops a bullet fired on the deck, and the deck's people one fired under it", () => {
  const side = (d: number) => ({
    x: OVER.x - Ops.sin(OVER.angle) * d,
    y: OVER.y + Ops.cos(OVER.angle) * d,
  })
  const deck = groundZ(OVER.x, OVER.y, 1e4, true),
    under = atGrade(OVER.x, OVER.y)
  assert.ok(deck > under + 3)
  for (const way of [-12, 12]) {
    const ray = fire(OVER, side(way), [person(side(way), deck)], { z: deck })
    assert.equal(ray.met, "wall", `${way} m off the deck's side`)
  }
  // Under the bridge, who stands on the deck overhead is out of the bullet's way.
  assert.notEqual(fire(side(2), side(-2), [person(OVER, deck)], { z: under }).met, "person")
})

test("a garden wall stops a bullet, but not that of who stands within 1 m of it", () => {
  const site = siteOf("wall"),
    to = across(site, 5),
    shot = (before: number) => fire(across(site, -before), to, [person(to)])
  assert.equal(shot(6).met, "wall")
  assert.equal(shot(1.15).met, "wall")
  assert.equal(shot(0.85).met, "person")
  // The cover is the shooter's: behind it, the other is hit by nobody farther off.
  assert.equal(fire(to, across(site, -0.85), [person(across(site, -0.85))]).met, "wall")
})

test("hedges and fences let a bullet through", () => {
  for (const kind of ["hedge", "fence"] as const) {
    const site = siteOf(kind),
      to = across(site, 5)
    assert.equal(fire(across(site, -5), to, [person(to)]).met, "person", kind)
  }
})

test("a vehicle stops a bullet, but one standing within 1 m is cover to fire over, unless it is the target", () => {
  const from = facing(10),
    at = (d: number) => facing(10 - d),
    along = (p: Vec2.Vec2, d: number) => ({
      x: p.x + Ops.cos(TOWARD + Math.PI / 2) * d,
      y: p.y + Ops.sin(TOWARD + Math.PI / 2) * d,
    })
  /** A car broadside on, its near side `gap` m from the shooter. */
  const car = (gap: number, still = true): Hittable => {
    const middle = at(gap + 0.75),
      [a, b] = [along(middle, -1), along(middle, 1)]
    return {
      id: 9,
      kind: "vehicle",
      axis: { ax: a.x, ay: a.y, bx: b.x, by: b.y },
      r: 0.75,
      z: atGrade(from.x, from.y),
      height: 1.45,
      still,
    }
  }
  const to = at(7)
  assert.equal(fire(from, to, [car(3), person(to)]).who, 9)
  assert.equal(fire(from, to, [car(1.1), person(to)]).who, 9)
  assert.equal(fire(from, to, [car(0.9), person(to)]).who, 7)
  assert.equal(fire(from, to, [car(0.9, false), person(to)]).who, 9, "a car moving past")
  assert.equal(fire(from, to, [car(0.9), person(to)], { aim: at(1.6) }).who, 9, "aimed at")
})
