import assert from "node:assert/strict"
import { test } from "node:test"

import type { Descriptor } from "@typeonce/ritmo"
import { Random } from "@typeonce/ritmo-math"
import { Group, type InstancedMesh, Matrix4, Vector3 } from "three"

import { STATION } from "../../audio/director/testing.ts"
import { Game, Impact, makeRuntime, setup } from "../../sim/index.ts"
import { groundZ } from "../../sim/map/ground.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { treesIn } from "../../sim/map/walls.ts"
import { noTrains } from "../../sim/rail/testing.ts"
import { seasonOn, seasonal } from "../../sim/sky/leaves.ts"
import { parkedCar } from "../../sim/spawning.ts"
import { ON_BATTISTI, stage, World } from "../../sim/testing.ts"
import { VEHICLES } from "../../sim/vehicles.ts"
import { vehicleNode } from "../actors.ts"
import { lookOf } from "../buildings/recipes.ts"
import { RenderClock } from "../clock.ts"
import {
  CRASH,
  type CrashBody,
  CrashDebris,
  type CrashScene,
  GLASS,
  thrownBy,
} from "../crash-debris.ts"
import { DrawEffects, Effects, makeEffects } from "../effects.ts"
import { solidMaterial } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { makeRegistries, People, Vehicles } from "../registries.ts"
import { summerHex } from "../sky/season.ts"
import { crownHex } from "../tree-models.ts"
import { treeSeason } from "../tree-species.ts"

type Hit = Descriptor.Descriptor.Value<typeof Impact>

/** The ground under every crash of the made-up scenes, three y. */
const GROUND = 100
/** A Panda at map (x, y) facing `angle`, its centre of mass half a metre over the ground, its glass whole unless burnt out. */
const panda = (x: number, y = 0, angle = 0, glass = true): CrashBody => ({
  model: "panda",
  x,
  y,
  angle,
  centre: GROUND + 0.5,
  glass,
})
/** Half a Panda's length: a hit this far ahead of its centre is on its front. */
const NOSE = VEHICLES.panda.length / 2
/** A scene of the vehicles `bodies` by id on level ground, each wall struck a rock face (it sparks), in summer. */
const scene = (bodies: Readonly<Record<number, CrashBody>>): CrashScene => ({
  body: (id) => bodies[id],
  struck: () => ({ kind: "bank", cover: "rock" }),
  season: seasonOn(Date.UTC(2026, 6, 15) / 1000),
  wind: { x: 0, y: 0 },
  player: { x: 0, y: 0 },
  ground: () => GROUND,
})
/** A hit of `car` (1 by default) at (x, y) at `speed` m/s against a `hit`. */
const hit = (kind: Hit["hit"], speed: number, x = NOSE, y = 0, more: Partial<Hit> = {}): Hit => ({
  hit: kind,
  x,
  y,
  speed,
  mass: 1,
  car: 1,
  ...more,
})
/** A fixed sequence: every piece flies the same way every run. */
const seeded = (seed = 7) => {
  const random = Random.make(seed)
  return () => random.next()
}
/** Where instance `i` of `mesh` is. */
const where = (mesh: InstancedMesh, i: number): Vector3 => {
  const m = new Matrix4()
  mesh.getMatrixAt(i, m)
  return new Vector3().setFromMatrixPosition(m)
}
const counts = (debris: CrashDebris) => debris.meshes.map((mesh) => mesh.count)

test("a vehicle hitting a wall or another at 8 m/s throws sparks from the point of contact, back off the wall; at 3 m/s nothing", () => {
  for (const kind of ["wall", "car"] as const) {
    const debris = new CrashDebris(seeded())
    debris.impact(
      hit(kind, 3, NOSE, 0, { other: 2 }),
      scene({ 1: panda(0), 2: panda(4, 0, Math.PI) }),
      0,
    )
    debris.update(0.01)
    assert.deepEqual(counts(debris), [0, 0, 0, 0], `${kind} at 3 m/s`)
    debris.impact(
      hit(kind, 8, NOSE, 0, { other: 2 }),
      scene({ 1: panda(0), 2: panda(4, 0, Math.PI) }),
      0,
    )
    debris.update(0.01)
    const { mesh } = debris.sparks
    assert.ok(mesh.count >= 10, `${kind}: ${mesh.count} sparks`)
    for (let i = 0; i < mesh.count; i++) {
      const at = where(mesh, i)
      // A hundredth of a second out, every spark within 0.1 m of the contact (at the car's centre's height).
      assert.ok(at.distanceTo(new Vector3(NOSE, GROUND + 0.5, 0)) < 0.1, `${kind}: ${at.toArray()}`)
    }
    if (kind === "wall") {
      debris.update(0.15)
      // The wall stands ahead of the car's nose: the sparks fly back off it, toward the car.
      for (let i = 0; i < mesh.count; i++) assert.ok(where(mesh, i).x < NOSE, "back off the wall")
    }
  }
  // Just under the threshold, still nothing.
  const debris = new CrashDebris(seeded())
  debris.impact(hit("wall", CRASH.hard - 0.01), scene({ 1: panda(0) }), 0)
  debris.update(0.01)
  assert.deepEqual(counts(debris), [0, 0, 0, 0])
})

test("a hit over 10 m/s on a face with glass bursts it: the shards fall to the ground on the car's side of the wall and lie there for seconds, and a face bursts once", () => {
  const debris = new CrashDebris(seeded()),
    at = scene({ 1: panda(0) }),
    glass = debris.glass.mesh
  debris.impact(hit("wall", CRASH.glass - 0.1), at, 0)
  debris.update(0.01)
  assert.equal(glass.count, 0, "under 10 m/s the glass holds")
  debris.impact(hit("wall", 12), at, 1)
  debris.update(1.01)
  const burst = glass.count
  assert.ok(burst >= 12, `${burst} shards`)
  // Two seconds on every shard lies on the ground, and still does at the shortest time a shard lies.
  for (const t of [3, 1 + GLASS.lie[0] - 0.1]) {
    debris.update(t)
    assert.equal(glass.count, burst, `at ${t} s`)
    for (let i = 0; i < glass.count; i++)
      assert.ok(Math.abs(where(glass, i).y - GROUND) < 0.05, `on the ground at ${t} s`)
  }
  // Thrown back off the wall at x = NOSE, toward the car: none lies inside or behind it.
  for (let i = 0; i < glass.count; i++) assert.ok(where(glass, i).x < NOSE, "off the wall")
  // The front's glass is gone: hit there again, none; a side still has its glass.
  const later = 1 + GLASS.lie[0] - 0.1
  debris.impact(hit("wall", 20), at, later)
  debris.update(later)
  assert.equal(glass.count, burst, "the front bursts once")
  debris.impact(hit("wall", 20, 0, 1), at, later)
  debris.update(later)
  assert.ok(glass.count > burst, "the side bursts")
  // Long after, every shard is gone.
  debris.update(30)
  assert.equal(glass.count, 0)
})

test("each shard lies on the ground where it lands, on a road that slopes away from the contact", () => {
  const debris = new CrashDebris(seeded()),
    glass = debris.glass.mesh,
    // Rising to the north and falling to the east, by 10 and 5 cm a metre.
    slope = (x: number, y: number) => GROUND + 0.1 * y - 0.05 * x
  debris.impact(
    hit("car", 20, NOSE, 0, { other: 2 }),
    { ...scene({ 1: panda(0), 2: panda(2 * NOSE, 0, Math.PI) }), ground: slope },
    0,
  )
  debris.update(3)
  assert.ok(glass.count > 0)
  for (let i = 0; i < glass.count; i++) {
    const at = where(glass, i)
    assert.ok(Math.abs(at.y - slope(at.x, -at.z)) < 0.05, `shard ${i} on the ground`)
  }
})

test("a crash bursts both vehicles' glass, a rollover the side's, a landing on the wheels none", () => {
  const debris = new CrashDebris(seeded()),
    glass = debris.glass.mesh
  // Car 2 faces car 1 nose to nose: the hit lands on both fronts.
  debris.impact(
    hit("car", 15, NOSE, 0, { other: 2 }),
    scene({ 1: panda(0), 2: panda(2 * NOSE, 0, Math.PI) }),
    0,
  )
  debris.update(0.01)
  const both = glass.count
  debris.impact(hit("ground", 15, 0, 0, { face: "under" }), scene({ 1: panda(0) }), 0)
  debris.update(0.01)
  assert.equal(glass.count, both, "bottoming out breaks no glass")
  debris.impact(hit("ground", 15, 0, 0, { face: "roof" }), scene({ 1: panda(0) }), 0)
  debris.update(0.01)
  assert.ok(glass.count > both, "a roll onto the roof breaks the side's")
  const one = new CrashDebris(seeded())
  one.impact(hit("wall", 15), scene({ 1: panda(0) }), 0)
  one.update(0.01)
  assert.equal(both, 2 * one.glass.mesh.count, "two fronts, twice one front's shards")
  assert.equal(counts(debris)[0], 0, "no dust off a vehicle")
})

test("a fence broken through crushes the glass by the speed it cost alone, and a burnt-out shell has none to burst", () => {
  const debris = new CrashDebris(seeded()),
    at = scene({ 1: panda(0) }),
    glass = debris.glass.mesh
  // Through a fence at 14 m/s, losing 1.2 m/s: sparks, and the front's glass holds.
  debris.impact(hit("wall", 14, NOSE, 0, { broke: { kind: "fence", lost: 1.2 } }), at, 0)
  debris.update(0.01)
  assert.equal(glass.count, 0, "the fence cost too little to burst it")
  assert.ok(debris.sparks.mesh.count > 0, "the fence still sparks")
  // A real crash on the same face afterwards still bursts it.
  debris.impact(hit("wall", 15), at, 0.5)
  debris.update(0.51)
  assert.ok(glass.count > 0, "the front still had its glass")
  // A wreck that blew up has no glass left, however hard it is struck.
  const shell = new CrashDebris(seeded())
  shell.impact(hit("wall", 20), scene({ 1: panda(0, 0, 0, false) }), 0)
  shell.update(0.01)
  assert.equal(shell.glass.mesh.count, 0, "no glass from a burnt-out shell")
  assert.ok(shell.sparks.mesh.count > 0, "its metal still sparks")
})

test("a person or an animal struck throws no spark and no glass, however hard", () => {
  const debris = new CrashDebris(seeded())
  for (const kind of ["person", "animal"] as const)
    debris.impact(hit(kind, 25, NOSE, 0, { other: 2 }), scene({ 1: panda(0) }), 0)
  debris.update(0.01)
  assert.deepEqual(counts(debris), [0, 0, 0, 0])
})

test("in a pile-up the pools never grow past their size, and the oldest pieces give way to the newest", () => {
  const debris = new CrashDebris(seeded()),
    bodies: Record<number, CrashBody> = {}
  // Forty cars, each 10 m from the last, crash into walls a frame apart, both fronts and a side each.
  for (let car = 1; car <= 40; car++) {
    bodies[car] = panda(10 * car)
    const at = scene(bodies),
      now = car / 60
    for (const [dx, dy] of [
      [NOSE, 0],
      [-NOSE, 0],
      [0, 1],
    ] as const)
      debris.impact(hit("wall", 25, 10 * car + dx, dy, { car }), at, now)
    debris.update(now)
  }
  debris.impact(
    hit("wall", 25, 410 + NOSE, 0, { car: 41 }),
    scene({ ...bodies, 41: panda(410) }),
    1,
  )
  debris.update(1)
  // The glass and the dust, which last longest, fill their pools and stay full.
  for (const mesh of [debris.glass.mesh, debris.dust.mesh])
    assert.equal(mesh.count, mesh.instanceMatrix.count)
  // The newest crash's glass is all there, the first's gone.
  const near = (x: number) =>
    Array.from({ length: debris.glass.mesh.count }, (_, i) => where(debris.glass.mesh, i)).filter(
      (at) => Math.abs(at.x - x) < 5,
    ).length
  assert.ok(near(410) >= 12, `${near(410)} shards at the newest crash`)
  assert.equal(near(10), 0, "none left at the first")
})

test("while the game is paused the debris stands still; as play goes on it moves", () => {
  const debris = new CrashDebris(seeded()),
    positions = () =>
      debris.meshes.flatMap((mesh) =>
        Array.from({ length: mesh.count }, (_, i) => where(mesh, i).toArray()),
      )
  debris.impact(hit("wall", 15), scene({ 1: panda(0) }), 0)
  debris.update(0.1)
  const paused = positions()
  debris.update(0.1)
  assert.deepEqual(positions(), paused)
  debris.update(0.15)
  assert.notDeepEqual(positions(), paused)
})

/** Summer and winter at the map. */
const SUMMER = seasonOn(Date.UTC(2026, 6, 15) / 1000),
  WINTER = seasonOn(Date.UTC(2026, 0, 15) / 1000)

test("what a hit throws, by what it struck: a house sparks and gives off dust in its walls' colour, a broadleaf tree sheds leaves in its crown's colour in summer and none bare in winter, an earth bank only dust", () => {
  let house: Parameters<typeof lookOf>[0] | undefined
  buildingsIn(STATION.x - 100, STATION.y - 100, STATION.x + 100, STATION.y + 100, (_, b) => {
    house ??= b
  })
  assert.ok(house !== undefined)
  assert.deepEqual(thrownBy({ kind: "building", building: house }, 0, 0, SUMMER), {
    sparks: true,
    dust: lookOf(house).wallHex,
  })
  // The first deciduous tree near the station that loses its leaves in winter (not a marcescent oak).
  const found: Array<{ x: number; y: number; size: number; id: number }> = []
  treesIn(STATION.x - 300, STATION.y - 300, STATION.x + 300, STATION.y + 300, (x, y, size, id) =>
    found.push({ x, y, size, id }),
  )
  const tree = found.find((t) => {
    const season = treeSeason(t.x, t.y, t.id)
    return season !== undefined && seasonal(season.kind) && !season.marcescent
  })
  assert.ok(tree !== undefined)
  const kind = treeSeason(tree.x, tree.y, tree.id)!.kind,
    summer = thrownBy({ kind: "tree", ...tree }, tree.x, tree.y, SUMMER)
  assert.equal(summer.sparks, false)
  assert.ok(seasonal(kind))
  assert.equal(summer.leaves?.hex, summerHex(kind, crownHex(kind)))
  assert.deepEqual(thrownBy({ kind: "tree", ...tree }, tree.x, tree.y, WINTER), { sparks: false })
  assert.deepEqual(thrownBy({ kind: "bank", cover: "meadow" }, 0, 0, SUMMER).sparks, false)
})

test("DrawEffects throws a crash's debris at the drawn moment, and holds it still while the sim stands still", () => {
  const group = new Group(),
    effects = makeEffects(group, { reduced: () => false, yaw: () => 0 }),
    { people, vehicles } = makeRegistries(group)
  const made = makeRuntime({
    seed: 1,
    services: Game.Runtime.services(
      Game.Runtime.service(Effects, effects),
      Game.Runtime.service(Vehicles, vehicles),
      Game.Runtime.service(People, people),
      Game.Runtime.service(RenderClock, { alpha: 0 }),
    ),
  })
  assert.ok(made.ok)
  const runtime = made.value
  // Two Pandas nose to nose a car length ahead of the player on Via Cesare Battisti.
  const ahead = (out: number, turn: number) => ({
    x: ON_BATTISTI.x + Math.cos(ON_BATTISTI.angle) * out,
    y: ON_BATTISTI.y + Math.sin(ON_BATTISTI.angle) * out,
    angle: ON_BATTISTI.angle + turn,
  })
  const a = ahead(6, 0),
    b = ahead(6 + 2 * NOSE, Math.PI)
  assert.ok(
    runtime.tick(
      noTrains,
      setup,
      stage(ON_BATTISTI, {
        cars: [parkedCar("panda", 0xb8312b, a), parkedCar("panda", 0x3d6155, b)],
      }),
    ).ok,
  )
  const ids = runtime.inspect(World).vehicles.map(({ id }) => id)
  assert.equal(ids.length, 2)
  for (const [id, pose] of [
    [ids[0]!, a],
    [ids[1]!, b],
  ] as const) {
    const node = vehicles.ensure(id, () => vehicleNode("panda", 0xb8312b, solidMaterial))
    node.position.set(pose.x, yOf(groundZ(pose.x, pose.y)) + VEHICLES.panda.cg, -pose.y)
  }
  const nose = ahead(6 + NOSE, 0)
  runtime.send(Impact, {
    hit: "car",
    x: nose.x,
    y: nose.y,
    speed: 8,
    mass: 1,
    car: ids[0]!,
    other: ids[1]!,
  })
  assert.ok(runtime.tick(Game.Schedule(DrawEffects)).ok)
  const sparks = effects.crashes.sparks.mesh
  assert.ok(sparks.count >= 10, `${sparks.count} sparks`)
  const still = Array.from({ length: sparks.count }, (_, i) => where(sparks, i).toArray())
  assert.ok(runtime.tick(Game.Schedule(DrawEffects)).ok)
  assert.deepEqual(
    Array.from({ length: sparks.count }, (_, i) => where(sparks, i).toArray()),
    still,
  )
})
