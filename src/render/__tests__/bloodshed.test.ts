import assert from "node:assert/strict"
import { test } from "node:test"

import { Group, type InstancedMesh, Matrix4, Vector3 } from "three"

import { DECK_Z, OVER } from "../../sim/__tests__/viaduct.ts"
import { Game, makeRuntime, setup, Shot, STEP } from "../../sim/index.ts"
import { atGrade } from "../../sim/map/ground.ts"
import type { Flying } from "../../sim/shots.ts"
import { LOOK, stage } from "../../sim/testing.ts"
import { Bloodshed, type BloodScene } from "../bloodshed.ts"
import { RenderClock } from "../clock.ts"
import { DrawEffects, Effects, makeEffects } from "../effects.ts"
import { seeded } from "../figure.ts"
import { solidMaterial } from "../geometry.ts"
import { drawnY, yOf } from "../ground.ts"
import { FADE } from "../marks.ts"
import { PersonNode } from "../people.ts"
import { makeRegistries, People, Vehicles } from "../registries.ts"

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
/** How far a bullet goes through a person, and through a cow, whose near side it meets at (10, 0), m. */
const PERSON = 0.7
const COW = 1.5
/** Someone `through` m across, met at (10, 0) from the origin, `wall` m before a wall. */
const hit = (wall = Infinity, through = PERSON, top = 110) => {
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
      rays: [
        { x: 10, y: 0, z: 101.2, met: through === COW ? "animal" : "person", who: WHO, through },
      ],
      step: 600,
    },
    scene,
  )
  return { blood, scene }
}
const placed = ({ marks }: Bloodshed) => seen(marks.mesh)
/** Where each piece of `mesh` is drawn, the way it faces and its radius. */
const seen = (mesh: InstancedMesh) =>
  Array.from({ length: mesh.count }, (_, i) => {
    const matrix = new Matrix4()
    mesh.getMatrixAt(i, matrix)
    return {
      at: new Vector3().setFromMatrixPosition(matrix),
      faces: new Vector3().setFromMatrixColumn(matrix, 0).normalize(),
      wide: new Vector3().setFromMatrixColumn(matrix, 1).length(),
    }
  })

test("a hit throws a spray away from the shooter, out of the victim's far side, gone within seconds", () => {
  for (const through of [PERSON, COW]) {
    const { blood } = hit(Infinity, through)
    blood.update(T, 0)
    const { mesh } = blood.spray
    assert.ok(mesh.count >= 8, `${mesh.count} drops`)
    for (const { at } of seen(mesh))
      assert.ok(at.x > 10 + through - 0.15, `${through} m: a drop at ${at.x}`)
    blood.update(T + 0.1, 0)
    for (const { at } of seen(mesh))
      assert.ok(at.x > 10 + through, `${through} m: a drop flew to ${at.x}`)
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
  // Two metres from the victim's middle, however big they are.
  assert.ok(hit(COW / 2 + 1.7, COW).blood.marks.mesh.count > 0)
  assert.equal(hit(COW / 2 + 2.1, COW).blood.marks.mesh.count, 0)
  // On a low wall they keep under its top.
  const low = hit(1.5, PERSON, 101).blood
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

/** The blood `DrawEffects` draws of a person hit at (x, y) standing at `z`, from 5 m to the west, who then runs `out` m along `angle`: the spray that lies, and the drops. */
const drawn = ({ x, y, z, angle }: { x: number; y: number; z: number; angle: number }, out = 6) => {
  const group = new Group(),
    effects = makeEffects(group, { reduced: () => false, yaw: () => 0 }),
    { people, vehicles } = makeRegistries(group),
    clock = { alpha: 0 }
  const made = makeRuntime({
    seed: 1,
    services: Game.Runtime.services(
      Game.Runtime.service(Effects, effects),
      Game.Runtime.service(Vehicles, vehicles),
      Game.Runtime.service(People, people),
      Game.Runtime.service(RenderClock, clock),
    ),
  })
  assert.ok(made.ok)
  const runtime = made.value,
    draw = () => assert.ok(runtime.tick(Game.Schedule(DrawEffects)).ok)
  assert.ok(runtime.tick(setup, stage({ x: x - 5, y, angle: 0 })).ok)
  const node = people.ensure(WHO, () => new PersonNode(LOOK, solidMaterial, 1))
  node.position.set(x, yOf(z), -y)
  node.rotation.y = angle
  node.speed = 4
  const ray = { x, y, z: z + 1.05, met: "person", who: WHO, through: PERSON } as const
  runtime.send(Shot, { gun: "basco92", shooter: 1, x: x - 5, y, z: z + 1.4, rays: [ray], step: 0 })
  draw()
  // The drops of the spray that lie still between two frames, before the first of them goes.
  const sprayAt = (s: number) => {
    clock.alpha = s * STEP.hz
    draw()
    return seen(effects.blood.spray.mesh)
  }
  const before = sprayAt(0.85),
    spray = sprayAt(0.87).filter(({ at }) => before.some((b) => b.at.distanceTo(at) < 1e-6))
  for (let d = 0; d < out; d += 0.1) {
    node.walked += 0.1
    node.position.x += 0.1 * Math.cos(angle)
    node.position.z -= 0.1 * Math.sin(angle)
    node.position.y = drawnY(node.position.x, -node.position.z, node.position.y)
    draw()
  }
  return { spray, drops: placed(effects.blood) }
}

test("on a viaduct the spray and the drops lie on its deck", ({ mock }) => {
  mock.method(Math, "random", seeded(1))
  const { spray, drops } = drawn({ ...OVER, z: DECK_Z }),
    deck = yOf(DECK_Z)
  assert.ok(spray.length > 0 && drops.length >= 3, `${spray.length} and ${drops.length}`)
  for (const { at } of [...spray, ...drops])
    assert.ok(at.y > deck - 0.3 && at.y < deck + 0.4, `${at.y - deck} m off the deck`)
})

test("on a hillside the spray lies on the ground and the drops face off it, whichever way it falls", ({
  mock,
}) => {
  mock.method(Math, "random", seeded(1))
  const level = (x: number, y: number) => drawnY(x, y, yOf(atGrade(x, y)))
  /** An even slope of 20–60% round the spot that falls toward `angle`. */
  const hillside = (angle: number) => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    for (let x = -700; x < 700; x += 7)
      for (let y = -700; y < 700; y += 7) {
        const z = level(x, y),
          falls = (a: number, b: number) => z - level(x + a * c - b * s, y + a * s + b * c)
        const grade = falls(1, 0)
        if (
          grade > 0.2 &&
          grade < 0.6 &&
          [-1, 2, 4, 6].every((d) => Math.abs(falls(d, 0) - grade * d) < 0.05) &&
          [-1, 1].every((d) => Math.abs(falls(3, d) - 3 * grade) < 0.1)
        )
          return { x, y, z: atGrade(x, y), angle, grade }
      }
    return assert.fail(`no even slope toward ${angle}`)
  }
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const spot = hillside(angle),
      { spray, drops } = drawn(spot, 4)
    assert.ok(spray.length > 0)
    for (const { at } of spray)
      assert.ok(
        Math.abs(at.y - level(at.x, -at.z) - 0.04) < 0.1,
        `spray ${at.y - level(at.x, -at.z)}`,
      )
    assert.ok(drops.length >= 2, `${drops.length} drops`)
    const off = new Vector3(Math.cos(angle), 1 / spot.grade, -Math.sin(angle)).normalize()
    for (const { at, faces } of drops) {
      assert.ok(Math.abs(at.y - level(at.x, -at.z)) < 0.08, `drop ${at.y - level(at.x, -at.z)}`)
      assert.ok(faces.dot(off) > Math.cos(0.15), `${(faces.angleTo(off) * 180) / Math.PI}° off`)
    }
  }
})
