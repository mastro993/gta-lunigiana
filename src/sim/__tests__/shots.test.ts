import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { wallsAlong } from "../body.ts"
import { segmentDistance } from "../collide.ts"
import { GUN_CLASSES, GUNS } from "../guns.ts"
import { atGrade, groundZ } from "../map/ground.ts"
import { treesIn, WALL, wallsNear } from "../map/index.ts"
import { struckAt } from "../map/struck.ts"
import { flight, type Hittable, MUZZLE, wallBehind } from "../shots.ts"
import { facing, MID, TOWARD } from "../testing.ts"
import { across, siteOf } from "./enclosures.ts"
import { OVER } from "./viaduct.ts"

const { range } = GUNS.basco92
/** What a heavy gun goes through: the Motosega 42's. */
const HEAVY = { pierces: GUN_CLASSES[GUNS.motosega42.class].pierces }

/** The house the tests' wall is part of. */
const house = () => {
  const struck = struckAt(MID.x, MID.y)
  return struck.kind === "building" ? struck.building : assert.fail("no house at the wall")
}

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
  { z = atGrade(from.x, from.y), aim = target, pierces = 0 } = {},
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
      pierces,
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
  assert.ok(Math.abs(hit.through! - 0.7) < 0.01, `${hit.through} m through them`)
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

/** A trunk near Monzone with open, level ground before it. */
const trunk = () => {
  const found = new Array<Vec2.Vec2>()
  treesIn(-400, -400, 400, 400, (x, y) => void found.push({ x, y }))
  return (
    found.find(({ x, y }) => {
      const z = atGrade(x, y)
      return (
        [1, 2, 3, 4, 5].every((d) => Math.abs(atGrade(x - d, y) - z) < 0.3) &&
        wallsAlong("drive", x - 5, y, 4, 0, 0).length === 0
      )
    }) ?? assert.fail("no open tree near Monzone")
  )
}

test("over a house's walls a bullet flies on, and a tree's trunk stops one", () => {
  const from = facing(10),
    { z0, h } = house()
  const over = (high: number) =>
    flight(
      {
        ...from,
        z: z0 + h + high - MUZZLE,
        angle: TOWARD,
        climb: 0,
        range: 12,
        aim: facing(-2),
        pierces: 0,
      },
      [],
      [],
    ).met
  assert.equal(over(-0.5), "wall")
  assert.equal(over(0.5), undefined)

  const tree = trunk()
  const ray = fire({ x: tree.x - 5, y: tree.y }, tree, [])
  assert.equal(ray.met, "wall")
  assert.ok(far(ray, tree) < 0.6)
})

/** A way near Monzone over a crest that hides who stands at its end, with no wall on it. */
const overCrest = () => {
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
  return find()
}

test("a rise of the ground stops a bullet short of who stands behind it", () => {
  const { from, to } = overCrest()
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

test("what flies off someone lands on a house's wall within its range and on a garden wall close by, each with its top, and on no trunk", () => {
  /** What flies 2 m from `from` toward `to`, 1.2 m up. */
  const thrown = (from: Vec2.Vec2, to: Vec2.Vec2) =>
    wallBehind(
      {
        x: from.x,
        y: from.y,
        z: atGrade(from.x, from.y) + 1.2 - MUZZLE,
        angle: Ops.atan2(to.y - from.y, to.x - from.x),
        climb: 0,
        range: 2,
      },
      [],
    )
  const wall = thrown(facing(1.5), MID) ?? assert.fail("no wall within 2 m")
  assert.ok(far(wall, MID) < 0.3, `${far(wall, MID)} m from the wall's face`)
  assert.ok(Ops.cos(wall.faces - (TOWARD + Math.PI)) > 0.99)
  assert.ok(wall.top > wall.z)
  assert.equal(thrown(facing(3), MID), undefined)
  // Who stands within 1 m of a garden wall fires over it: what flies off them still meets it.
  const site = siteOf("wall"),
    garden = thrown(across(site, -0.6), across(site, 5)) ?? assert.fail("no garden wall")
  assert.ok(Math.abs(garden.top - atGrade(garden.x, garden.y) - 1.2) < 1e-9)
  const tree = trunk(),
    before = { x: tree.x - 1.5, y: tree.y }
  assert.equal(fire(before, tree, []).met, "wall")
  assert.equal(thrown(before, tree), undefined)
})

/** Two pieces of a garden wall in a line, end to end, and a spot 0.7 m before the first, from where a slanting shot crosses the second. */
const joint = () => {
  for (let x = -3000; x <= 3000; x += 100)
    for (let y = -3000; y <= 3000; y += 100) {
      const low = wallsNear("drive", x, y, x + 100, y + 100)
        .filter(({ flags }) => (flags & WALL.low) !== 0)
        .map((wall) => ({ ...wall }))
      for (const a of low)
        for (const b of low) {
          const long = Ops.hypot(a.bx - a.ax, a.by - a.ay),
            on = Ops.hypot(b.bx - b.ax, b.by - b.ay),
            u = { x: (a.bx - a.ax) / long, y: (a.by - a.ay) / long },
            straight = (u.x * (b.bx - b.ax) + u.y * (b.by - b.ay)) / on
          if (a.bx !== b.ax || a.by !== b.ay || straight < 0.9999 || long < 2 || on < 2) continue
          for (const side of [-1, 1]) {
            const n = { x: -u.y * side, y: u.x * side },
              spot = (along: number, over: number) => ({
                x: a.bx + u.x * along + n.x * over,
                y: a.by + u.y * along + n.y * over,
              })
            const from = spot(-0.9, -0.7),
              to = spot(2.1, 0.7),
              level = atGrade(from.x, from.y)
            if (
              Math.abs(atGrade(to.x, to.y) - level) < 0.3 &&
              wallsAlong("drive", from.x, from.y, to.x - from.x, to.y - from.y, 0).every(
                ({ flags }) => (flags & WALL.low) !== 0,
              )
            )
              return { from, to, wall: b }
          }
        }
    }
  return assert.fail("no straight joint in a garden wall near Monzone")
}

test("along a garden wall the cover runs on past the piece the shooter stands at", () => {
  const { from, to, wall } = joint()
  assert.ok(segmentDistance(wall, from.x, from.y) > 1, "the piece it crosses is not in reach")
  assert.equal(fire(from, to, [person(to)]).met, "person")
})

test("fired down from a bank a bullet goes through the top of the car it is aimed at", () => {
  const from = facing(10),
    to = facing(4),
    ground = atGrade(to.x, to.y)
  const car: Hittable = {
    id: 9,
    kind: "vehicle",
    axis: { ax: to.x, ay: to.y, bx: to.x, by: to.y },
    r: 0.75,
    z: ground,
    height: 1.45,
    still: true,
  }
  /** Aimed at its middle from a muzzle `high` m over the ground it stands on. */
  const down = (high: number) =>
    flight(
      {
        x: from.x,
        y: from.y,
        z: ground + high - MUZZLE,
        angle: TOWARD,
        climb: (0.87 - high) / 6,
        range,
        aim: to,
        pierces: 0,
      },
      [car],
      [],
    )
  for (const high of [3, 9]) {
    const ray = down(high)
    assert.equal(ray.who, 9, `from ${high} m up`)
    assert.ok(ray.z <= ground + 1.45 + 1e-9, "it ends at the car's top or under it")
  }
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

test("a heavy bullet goes through a garden wall, and stops at a house, the ground and a parapet as a pistol's does", () => {
  const site = siteOf("wall"),
    to = across(site, 5),
    ray = fire(across(site, -6), to, [person(to)], HEAVY)
  assert.deepEqual([ray.met, ray.who], ["person", 7])
  assert.deepEqual(
    ray.passed!.map(({ met }) => met),
    ["wall"],
  )
  const house = fire(facing(10), facing(-3), [person(facing(-3))], HEAVY)
  assert.deepEqual([house.met, house.passed], ["wall", undefined])
  const deck = groundZ(OVER.x, OVER.y, 1e4, true),
    off = { x: OVER.x - Ops.sin(OVER.angle) * 12, y: OVER.y + Ops.cos(OVER.angle) * 12 }
  assert.equal(fire(OVER, off, [person(off, deck)], { z: deck, ...HEAVY }).met, "wall")
  for (const kind of ["hedge", "fence"] as const) {
    const open = siteOf(kind),
      end = across(open, 5)
    assert.equal(fire(across(open, -5), end, [person(end)], HEAVY).passed, undefined, kind)
  }
})

test("a heavy bullet goes through two vehicles at most, and the third stops it", () => {
  const from = facing(20),
    at = (d: number) => facing(20 - d)
  /** A standing car's width across the way, `d` m on. */
  const car = (id: number, d: number): Hittable => ({
    id,
    kind: "vehicle",
    axis: { ax: at(d).x, ay: at(d).y, bx: at(d).x, by: at(d).y },
    r: 0.75,
    z: atGrade(from.x, from.y),
    height: 1.45,
    still: true,
  })
  const to = at(15),
    shot = (cars: number, pierces: number) =>
      fire(from, to, [...[1, 2, 3].slice(0, cars).map((i) => car(i, 3 * i)), person(to)], {
        pierces,
      })
  assert.equal(shot(1, 0).who, 1, "a pistol's stops at the first")
  for (const cars of [1, 2]) {
    const ray = shot(cars, HEAVY.pierces)
    assert.deepEqual([ray.who, ray.passed?.length], [7, cars])
  }
  const stopped = shot(3, HEAVY.pierces)
  assert.deepEqual(
    [stopped.who, stopped.passed!.map(({ who }) => who)],
    [3, [1, 2]],
    "the third car stops it",
  )
})

test("a heavy bullet ends in a hill, and the 1 m cover rule holds for it: nearer a garden wall it goes over, farther it goes through", () => {
  const hill = overCrest()
  assert.equal(fire(hill.from, hill.to, [person(hill.to)], HEAVY).met, "ground")
  const site = siteOf("wall"),
    to = across(site, 5),
    shot = (before: number) => fire(across(site, -before), to, [person(to)], HEAVY)
  assert.deepEqual([shot(0.85).who, shot(0.85).passed], [7, undefined])
  assert.deepEqual([shot(1.15).who, shot(1.15).passed?.length], [7, 1])
})

test("a heavy bullet through the joint of a garden wall's pieces goes through one wall, not two", () => {
  const { wall } = joint(),
    long = Ops.hypot(wall.bx - wall.ax, wall.by - wall.ay),
    n = { x: -(wall.by - wall.ay) / long, y: (wall.bx - wall.ax) / long },
    off = (d: number) => ({ x: wall.ax + n.x * d, y: wall.ay + n.y * d }),
    // Level with whom it is for: the ground there falls away.
    z = atGrade(off(3).x, off(3).y),
    ray = fire(off(-3), off(3), [person(off(3))], { z, ...HEAVY })
  assert.deepEqual([ray.who, ray.passed?.length], [7, 1])
})
