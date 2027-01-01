import assert from "node:assert/strict"
import { test } from "node:test"

import { Matrix4, Vector3 } from "three"

import { LOOK } from "../../sim/testing.ts"
import { type VehicleModel, VEHICLE_MODELS, VEHICLES } from "../../sim/vehicles.ts"
import { vehicleNode } from "../actors.ts"
import { Cold, type ColdAir } from "../cold.ts"
import { linear, solidMaterial } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { FADE, markMaterial } from "../marks.ts"
import { PALETTE } from "../palette.ts"
import { PersonNode } from "../people.ts"
import type { Smoke } from "../smoke.ts"

/** The same draw every time: the middle of every range. */
const steady = () => 0.5
const DT = 1 / 60

/** Level ground 300 m a.s.l. at `celsius`, in a calm, snowy where `snowy` says, flooded up to `water` m a.s.l. */
const ground = (
  celsius: number,
  snowy: (x: number, y: number) => boolean = () => false,
  water = 0,
): ColdAir => ({
  celsius: () => celsius,
  wind: { x: 0, y: 0 },
  snowy,
  ground: () => 300,
  flooded: (_x, _y, floor) => floor < water,
})
const SNOW = ground(-3, () => true)

/** A cold at Weather detail `level`. */
const cold = (level: "off" | "low" | "high") => {
  const c = new Cold(steady)
  c.detail(level)
  return c
}

/** A person on their feet at the origin, heading east. */
const walker = (id = 1) => {
  const node = new PersonNode(LOOK, solidMaterial, id)
  node.position.set(0, yOf(300), 0)
  return node
}

/** `node` walks east over the ground for `seconds` at `speed` m/s from sim time `from`, one frame every 1/60 s; the sim time it ends at. */
const walk = (c: Cold, node: PersonNode, air: ColdAir, seconds: number, speed = 1.4, from = 0) => {
  let now = from
  node.speed = speed
  for (let n = 0; n < Math.round(seconds / DT); n++) {
    now += DT
    node.walked += speed * DT
    node.position.x += speed * DT
    node.position.y = yOf(air.ground(node.position.x, -node.position.z, 300))
    c.person(node, air, now, DT)
    c.update(now)
  }
  return now
}

const parked = (model: VehicleModel = "panda") => {
  const node = vehicleNode(model, 0xb8312b, solidMaterial)
  node.position.set(0, yOf(300 + VEHICLES[model].cg), 0)
  return node
}
/** The most puffs in the air over 4 s of `node`'s engine running at `speed` m/s in `air`. */
const exhausted = (c: Cold, air: ColdAir, node = parked(), speed = 0) => {
  let most = 0
  for (let now = DT; now < 4; now += DT) {
    c.exhaust(node, speed, air, now, DT)
    c.update(now)
    most = Math.max(most, c.vapour.mesh.count)
  }
  return most
}
/** Each live puff's place (three space). */
const puffs = (smoke: Smoke) =>
  Array.from({ length: smoke.mesh.count }, (_, i) =>
    new Vector3().setFromMatrixPosition(smoke.mesh.getMatrixAt(i, new Matrix4())),
  )

test("at Weather detail High, in air at 7 °C or colder, a running engine shows exhaust and a person breath; at 15 °C, and at Low or Off, neither does", () => {
  const breathed = (c: Cold, air: ColdAir) => {
    const node = walker()
    let most = 0
    for (let now = DT; now < 6; now += DT) {
      c.person(node, air, now, DT)
      c.update(now)
      most = Math.max(most, c.vapour.mesh.count)
    }
    return most
  }
  for (const celsius of [-8, 5, 7]) {
    assert.ok(exhausted(cold("high"), ground(celsius)) > 0, `exhaust at ${celsius} °C`)
    assert.ok(breathed(cold("high"), ground(celsius)) > 0, `breath at ${celsius} °C`)
  }
  for (const [level, celsius] of [
    ["high", 7.1],
    ["high", 15],
    ["low", 5],
    ["off", 5],
  ] as const) {
    assert.equal(exhausted(cold(level), ground(celsius)), 0, `exhaust, ${level}, ${celsius} °C`)
    assert.equal(breathed(cold(level), ground(celsius)), 0, `breath, ${level}, ${celsius} °C`)
  }
})

test("a dead person breathes no more, nor does one hidden at the wheel; one knocked down still does, by the ground", () => {
  const breath = (change: (node: PersonNode) => void) => {
    const c = cold("high"),
      node = walker()
    change(node)
    const seen: Array<number> = []
    for (let now = DT; now < 6; now += DT) {
      c.person(node, ground(0), now, DT)
      c.update(now)
      seen.push(...puffs(c.vapour).map((p) => p.y - yOf(300)))
    }
    return seen
  }
  assert.equal(breath((node) => node.lie(true, true)).length, 0, "dead")
  assert.equal(breath((node) => (node.visible = false)).length, 0, "at the wheel")
  const standing = breath(() => {}),
    lying = breath((node) => node.lie(true, false))
  assert.ok(Math.min(...standing) > 0.8 * LOOK.height, "from a standing mouth")
  assert.ok(lying.length > 0 && Math.min(...lying) < 0.5, "from a mouth by the ground")
})

test("the exhaust leaves the tail of every model, the tractor's its stack; the faster it drives the sooner a puff is gone, and none comes out from under water", () => {
  for (const model of VEHICLE_MODELS) {
    const c = cold("high"),
      node = parked(model)
    c.exhaust(node, 0, ground(0), 0.5, 0.5)
    c.update(0.5)
    const [puff] = puffs(c.vapour)
    assert.ok(puff !== undefined, model)
    if (model === "tractor") assert.ok(puff.y - yOf(300) > 2.3, "over the bonnet")
    else assert.ok(puff.x <= -VEHICLES[model].length / 2 + 0.1 && puff.y < yOf(301), model)
  }
  // One puff of an engine standing, and of one at 14 m/s: still in the air 1 s later, or gone.
  for (const [speed, left] of [
    [0, 1],
    [14, 0],
  ] as const) {
    const c = cold("high")
    c.exhaust(parked(), speed, ground(0), 0, speed === 0 ? 0.5 : 0.2)
    c.update(0.1)
    assert.equal(c.vapour.mesh.count, 1)
    c.update(1)
    assert.equal(c.vapour.mesh.count, left, `a puff of ${speed} m/s after 1 s`)
  }
  assert.equal(exhausted(cold("high"), ground(0, undefined, 300.5)), 0, "the pipe under water")
})

test("standing, an engine lets out 3 puffs at most in any second, however unevenly they come", () => {
  for (const draw of [0, 0.5, 0.999]) {
    const c = new Cold(() => draw),
      node = parked(),
      born: Array<number> = [],
      puff = c.vapour.puff.bind(c.vapour)
    c.detail("high")
    c.vapour.puff = (...args) => {
      born.push(args[3])
      puff(...args)
    }
    for (let n = 1; n <= 20 / DT; n++) c.exhaust(node, 0, ground(0), n * DT, DT)
    assert.ok(born.length > 20, `${born.length} puffs in 20 s`)
    for (let k = 3; k < born.length; k++) assert.ok(born[k]! - born[k - 3]! > 1, `puff ${k}`)
  }
})

test("a print comes down under the foot drawn forward", () => {
  const c = cold("low"),
    node = walker()
  let prints = 0
  for (let n = 1; n <= 5 / DT; n++) {
    node.speed = 1.4
    node.walked += 1.4 * DT
    c.person(node, SNOW, n * DT, DT)
    if (c.prints.count === prints) continue
    prints = c.prints.count
    node.pose()
    // The side (three z) of the drawn figure's foremost low vertices: the forward foot's.
    const at = node.body.geometry.getAttribute("position"),
      low = Array.from(
        { length: at.count },
        (_, v) => [at.getX(v), at.getY(v), at.getZ(v)] as const,
      )
        .filter(([, y]) => y < 0.12)
        .toSorted((a, b) => b[0] - a[0]),
      z = c.prints.mesh.geometry.getAttribute("position").array[(prints - 1) * 12 + 2]!
    assert.equal(Math.sign(z), Math.sign(low[0]![2]), `print ${prints}`)
  }
  assert.ok(prints >= 6, `${prints} prints`)
})

test("each step into snow leaves one print, left and right in turn, by the walker's side on the ground; from Low, none at Off", () => {
  const c = cold("low"),
    node = walker()
  walk(c, node, SNOW, 10)
  // A step is 0.41 of the height; the first is under way as they are first seen.
  const steps = Math.floor((1.4 * 10) / (0.41 * LOOK.height))
  assert.ok(Math.abs(c.prints.count - steps) <= 1, `${c.prints.count} prints, ${steps} steps`)
  const p = c.prints.mesh.geometry.getAttribute("position").array,
    sides = Array.from({ length: c.prints.count }, (_, q) => {
      const z = [0, 1, 2, 3].map((v) => p[q * 12 + v * 3 + 2]!)
      assert.ok(Math.abs(p[q * 12 + 1]! - yOf(300)) < 0.1, "on the ground")
      assert.ok(Math.min(...z) * Math.max(...z) > 0, `print ${q} by the middle`)
      return Math.sign(z[0]!)
    })
  for (let q = 1; q < sides.length; q++) assert.equal(sides[q], -sides[q - 1]!, `print ${q}`)
  const off = cold("off")
  walk(off, walker(), SNOW, 10)
  assert.equal(off.prints.count, 0)
})

test("no print where no foot sinks into snow, standing, knocked down, at the wheel or wading", () => {
  const prints = (air: ColdAir, change: (node: PersonNode) => void = () => {}, speed = 1.4) => {
    const c = cold("low"),
      node = walker()
    change(node)
    walk(c, node, air, 5, speed)
    return c.prints.count
  }
  assert.ok(prints(SNOW) > 0)
  assert.equal(prints(ground(-3)), 0, "bare")
  assert.equal(
    prints(SNOW, () => {}, 0),
    0,
    "standing",
  )
  assert.equal(
    prints(SNOW, (node) => node.lie(true, false)),
    0,
    "down",
  )
  assert.equal(
    prints(SNOW, (node) => (node.visible = false)),
    0,
    "at the wheel",
  )
  assert.equal(
    prints(SNOW, (node) => node.floating(true, undefined, false)),
    0,
    "wading",
  )
  // Snow up to x = 3 only.
  const c = cold("low")
  walk(
    c,
    walker(),
    ground(-3, (x) => x < 3),
    5,
  )
  const p = c.prints.mesh.geometry.getAttribute("position").array
  for (let q = 0; q < c.prints.count; q++) assert.ok(p[q * 12]! < 3.1, `print ${q} past the snow`)
})

test("a print fades as the tracks do, in their program and colour", () => {
  const c = cold("low")
  assert.equal(c.prints.mesh.material, markMaterial)
  const now = walk(c, walker(), SNOW, 2)
  const color = c.prints.mesh.geometry.getAttribute("color").array,
    fresh = color[3]!
  assert.ok(fresh > 0.4)
  assert.ok(Math.abs(color[0]! - linear(PALETTE.snowRut)[0]) < 1e-5)
  c.update(now + FADE / 2)
  assert.ok(color[3]! > 0 && color[3]! < 0.6 * fresh, "half gone")
  c.update(now + FADE)
  assert.equal(color[3], 0)
})

test("a crowd's prints fill a ring of their own and its vapour a pool of its own, both bounded", () => {
  const c = cold("high"),
    crowd = Array.from({ length: 400 }, (_, i) => walker(i))
  for (const [i, node] of crowd.entries()) node.position.z = i
  let now = 0
  for (let n = 0; n < 30; n++) {
    now += 0.25
    for (const node of crowd) {
      node.speed = 6
      node.walked += 1.5
      node.position.x += 1.5
      c.person(node, SNOW, now, 0.25)
    }
    c.update(now)
  }
  assert.equal(c.prints.count, 4096)
  assert.equal(c.vapour.mesh.count, 256)
})

// Regression: a step off a bridge with the heel on its slab and the toe past it left a print that hung to the ground below.
test("a step over an edge leaves no print down its side, while one on a steep slope does", () => {
  /** How far each print of someone walking east over ground of `height` (m over 300) falls from end to end, m. */
  const falls = (height: (x: number) => number) => {
    const c = cold("low")
    walk(c, walker(), { ...SNOW, ground: (x) => 300 + height(x) }, 0.9)
    const p = c.prints.mesh.geometry.getAttribute("position").array
    return Array.from({ length: c.prints.count }, (_, i) => {
      const ys = [0, 1, 2, 3].map((v) => p[(i * 4 + v) * 3 + 1]!)
      return Math.max(...ys) - Math.min(...ys)
    })
  }
  const level = falls(() => 0).length
  let skipped = 0
  for (let edge = 0; edge < 1.5; edge += 0.05) {
    const over = falls((x) => (x < edge ? 0 : -7))
    assert.ok(Math.max(0, ...over) < 0.1, `an edge at ${edge.toFixed(2)} m`)
    skipped += over.length < level ? 1 : 0
  }
  assert.ok(level > 0 && skipped > 0)
  // 35° down.
  const slope = falls((x) => -0.7 * x)
  assert.equal(slope.length, level)
  assert.ok(Math.min(...slope) > 0.2)
})
