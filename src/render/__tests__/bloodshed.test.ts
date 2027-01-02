import assert from "node:assert/strict"
import { test } from "node:test"

import { Matrix4, Vector3 } from "three"

import { STEP } from "../../sim/index.ts"
import type { Flying } from "../../sim/shots.ts"
import { LOOK } from "../../sim/testing.ts"
import { Bloodshed, type BloodScene } from "../bloodshed.ts"
import { solidMaterial } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { FADE } from "../marks.ts"
import { PersonNode } from "../people.ts"

/** Sim time of the shot, s, and its victim. */
const T = 600 * STEP.dt
const WHO = 7
const DT = 1 / 60

/** Level ground 100 m a.s.l., under water past y = 50, with a wall up to `top` m a.s.l. across the way at x = `wall`. */
const sceneWith = (wall: number, top: number): BloodScene => ({
  behind: ({ x, y, z, angle, climb, range }: Flying) => {
    const d = (wall - x) / Math.cos(angle)
    return d < 0 || d > range
      ? undefined
      : { x: wall, y: y + Math.sin(angle) * d, z: z + 1.4 + climb * d, faces: Math.PI, top }
  },
  ground: () => 100,
  flooded: (_x, y) => y > 50,
})
/** Someone at (10, 0) hit from the origin, `wall` m before a wall. */
const hit = (wall = Infinity, met: "person" | "animal" = "person", top = 110) => {
  let seed = 0
  const blood = new Bloodshed(() => (seed = (seed + 0.37) % 1)),
    scene = sceneWith(10 + wall, top)
  blood.update(T, 0)
  blood.shed(
    {
      gun: "basco92",
      shooter: 1,
      x: 0,
      y: 0,
      z: 101.4,
      rays: [{ x: 10, y: 0, z: 101.2, met, who: WHO }],
      step: 600,
    },
    scene,
  )
  return { blood, scene }
}
const placed = ({ marks }: Bloodshed) =>
  Array.from({ length: marks.mesh.count }, (_, i) => {
    const matrix = new Matrix4()
    marks.mesh.getMatrixAt(i, matrix)
    return {
      at: new Vector3().setFromMatrixPosition(matrix),
      faces: new Vector3().setFromMatrixColumn(matrix, 0).normalize(),
      wide: new Vector3().setFromMatrixColumn(matrix, 1).length(),
    }
  })

test("a hit throws a spray away from the shooter, out of the victim's far side, gone within seconds", () => {
  for (const met of ["person", "animal"] as const) {
    const { blood } = hit(Infinity, met)
    blood.update(T, 0)
    const { mesh } = blood.spray
    assert.ok(mesh.count >= 8, `${mesh.count} drops`)
    for (let i = 0; i < mesh.count; i++) {
      const matrix = new Matrix4()
      mesh.getMatrixAt(i, matrix)
      const { x } = new Vector3().setFromMatrixPosition(matrix)
      assert.ok(x > 10.35, `${met}: a drop at ${x}`)
    }
    blood.update(T + 0.1, 0)
    const matrix = new Matrix4()
    mesh.getMatrixAt(0, matrix)
    assert.ok(new Vector3().setFromMatrixPosition(matrix).x > 10.7)
    blood.update(T + 5, 0)
    assert.equal(mesh.count, 0)
  }
})

test("a wall 1.5 m behind the victim keeps marks on its face, one at 3 m none", () => {
  const { blood } = hit(1.5)
  blood.update(T, 0)
  const marks = placed(blood)
  assert.ok(marks.length >= 3, `${marks.length} marks`)
  for (const { at, faces } of marks) {
    assert.ok(at.x < 11.5 && at.x > 11.4, `${at.x}`)
    assert.ok(Math.abs(at.z) < 1.5 && Math.abs(at.y - yOf(101.2)) < 1, `${at.y}, ${at.z}`)
    assert.ok(faces.x < -0.999)
  }
  assert.equal(hit(3).blood.marks.mesh.count, 0)
  // On a low wall they keep under its top.
  const low = hit(1.5, "person", 101).blood
  low.update(T, 0)
  assert.equal(low.marks.mesh.count, 7)
  for (const { at, wide } of placed(low)) assert.ok(at.y + wide <= yOf(101) + 1e-4)
})

test("the marks last a minute in the dry and go faster in the rain", () => {
  const lasts = (rain: number) => {
    const { blood } = hit(1.5)
    let s = 0
    for (; blood.marks.mesh.count > 0; s += 0.5) blood.update(T + s, rain)
    return s
  }
  const dry = lasts(0)
  assert.ok(Math.abs(dry - FADE) <= 1, `${dry} s dry`)
  assert.ok(lasts(2) < dry * 0.6, `${lasts(2)} s in the rain`)
  assert.ok(lasts(5) < dry / 3, `${lasts(5)} s in a storm`)
})

/** The marks the victim leaves going `seconds` at `speed` m/s along y = `y` after the shot; they are someone else when `who` says. */
const left = (speed: number, { seconds = 5, y = 0, who = WHO, dead = false } = {}) => {
  const { blood, scene } = hit(),
    node = new PersonNode(LOOK, solidMaterial, 1)
  node.speed = speed
  node.dead = dead
  node.position.set(10, yOf(100), -y)
  let now = T
  for (let n = 0; n < seconds / DT; n++) {
    now += DT
    node.walked += speed * DT
    node.position.x += speed * DT
    blood.person(who, node, scene, now)
    blood.update(now, 0)
  }
  return { marks: placed(blood), x: node.position.x }
}

test("a hurt person who runs leaves drops on the ground behind them, for a while", () => {
  const { marks, x } = left(4)
  assert.ok(marks.length >= 5, `${marks.length} drops in 20 m`)
  for (const { at, faces } of marks) {
    assert.ok(at.x > 9.5 && at.x < x + 0.1 && Math.abs(at.z) < 0.5, `${at.x}, ${at.z}`)
    assert.ok(Math.abs(at.y - yOf(100)) < 0.1 && faces.y > 0.999)
  }
  assert.equal(left(4, { seconds: 40 }).marks.length, left(4, { seconds: 25 }).marks.length)
})

test("nobody else, walking, dead or over water, leaves any", () => {
  assert.equal(left(4, { who: WHO + 1 }).marks.length, 0)
  assert.equal(left(1.2).marks.length, 0)
  assert.equal(left(4, { dead: true }).marks.length, 0)
  assert.equal(left(4, { y: 60 }).marks.length, 0)
})
