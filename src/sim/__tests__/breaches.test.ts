import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { carCircles, carRadius } from "../body.ts"
import { type Breach, type Breakable, breakThrough, standing, unbroken } from "../breaches.ts"
import { type Wall, WALL } from "../map/index.ts"
import { VEHICLES, type VehicleModel } from "../vehicles.ts"

const KMH = 1 / 3.6
/** A wall 20 m long square to a car driving east, 0.1 m past its nose at x 0. */
const across = (what: number): Wall => ({
  ax: 0.1,
  ay: -10,
  bx: 0.1,
  by: 10,
  level: undefined,
  flags: WALL.walk | WALL.drive | what,
})
/** What `model` breaks of `walls` at `kmh`, heading `angle` off square, its nose at x 0. */
const drive = (
  model: VehicleModel,
  kmh: number,
  walls: ReadonlyArray<Wall>,
  angle = 0,
): ReturnType<typeof breakThrough> => {
  const v = kmh * KMH,
    velocity = { x: v * Ops.cos(angle), y: v * Ops.sin(angle) },
    nose = VEHICLES[model].length / 2
  return breakThrough(
    walls,
    { x: -nose, y: 0 },
    carCircles(model, 0),
    carRadius(model),
    VEHICLES[model].mass,
    velocity,
    { x: 0.15, y: 0 },
  )
}

test("a vehicle breaks a fence or a hedge from its own speed on, stops at it below, and never breaks a wall", () => {
  const from: ReadonlyArray<readonly [VehicleModel, Breakable, number]> = [
    ["ape", "fence", 32.8],
    ["ape", "hedge", 16.4],
    ["panda", "fence", 20.2],
    ["panda", "hedge", 10.1],
    ["truck", "fence", 4],
    ["truck", "hedge", 2],
  ]
  for (const [model, kind, kmh] of from) {
    const wall = [across(WALL[kind])]
    assert.equal(drive(model, kmh - 1, wall), undefined, `${model} at a ${kind}, ${kmh - 1} km/h`)
    assert.equal(drive(model, kmh + 1, wall)?.kind, kind, `${model} at a ${kind}, ${kmh + 1} km/h`)
  }
  for (const what of [0, WALL.low]) assert.equal(drive("truck", 130, [across(what)]), undefined)
})

test("a break costs what the fence takes and no more: less the faster the car, square to it alone, its toughest part once", () => {
  const square = drive("panda", 50, [across(WALL.fence)])!
  assert.ok(Math.abs(square.velocity.x / KMH - 45.7) < 0.1, `${square.velocity.x / KMH} km/h`)
  assert.ok(Math.abs(square.speed - 50 * KMH) < 1e-9)
  assert.ok(Math.abs(square.speed - square.lost - square.velocity.x) < 1e-9)
  const lost = [22, 50, 100].map((kmh) => drive("panda", kmh, [across(WALL.fence)])!.lost)
  assert.ok(lost[0]! > lost[1]! && lost[1]! > lost[2]!, lost.join(" "))
  // Aslant, the speed along the fence is kept whole.
  const aslant = drive("panda", 50, [across(WALL.fence)], Math.PI / 6)!
  assert.ok(Math.abs(aslant.velocity.y - 25 * KMH) < 1e-9)
  assert.ok(aslant.velocity.x < 50 * KMH * Ops.cos(Math.PI / 6))
  // A hedge behind the fence is paid with it.
  const both = drive("panda", 50, [across(WALL.hedge), across(WALL.fence)])!
  assert.deepEqual([both.kind, both.lost], ["fence", square.lost])
  // A fence it only brushes, with a hedge ahead, neither sets the price nor saves the hedge.
  const beside = { ...across(WALL.fence), ax: -4, ay: 0.7, bx: 0, by: 0.6 }
  assert.equal(drive("panda", 50, [beside, across(WALL.hedge)])?.kind, "hedge")
  // Driving away from it breaks nothing.
  assert.equal(drive("panda", 50, [across(WALL.fence)], Math.PI), undefined)
})

test("a breach opens every fence and hedge within it, as wide as the car and half a metre either side, and no wall", () => {
  const { breach } = drive("panda", 50, [across(WALL.fence)])!
  assert.equal(breach.r, carRadius("panda") + 0.5)
  const [below, above, ...rest] = unbroken([across(WALL.fence)], [breach])
  assert.equal(rest.length, 0)
  assert.ok(Math.abs(below!.by + breach.r) < 1e-9 && Math.abs(above!.ay - breach.r) < 1e-9)
  assert.equal(above!.flags, across(WALL.fence).flags)
  for (const what of [0, WALL.low])
    assert.deepEqual(unbroken([across(what)], [breach]), [across(what)])
  assert.equal(unbroken([across(WALL.hedge)], []).length, 1)
})

/** How often `model` pays for a long fence it goes through `degrees` off square at `kmh`. */
const pass = (model: VehicleModel, degrees: number, kmh: number) => {
  const angle = (degrees * Math.PI) / 180,
    fence = [{ ...across(WALL.fence), ay: -90, by: 90 }],
    circles = carCircles(model, angle),
    { mass } = VEHICLES[model],
    breaches: Array<Breach> = []
  let paid = 0,
    at = { x: -6 * Ops.cos(angle), y: -6 * Ops.sin(angle) },
    velocity = { x: kmh * KMH * Ops.cos(angle), y: kmh * KMH * Ops.sin(angle) }
  for (let step = 0; step < 180; step++) {
    const walls = unbroken(fence, breaches),
      delta = { x: velocity.x / 60, y: velocity.y / 60 },
      hit = breakThrough(walls, at, circles, carRadius(model), mass, velocity, delta, breaches)
    if (hit !== undefined) {
      breaches.push(hit.breach)
      velocity = hit.velocity
      if (hit.widens) assert.equal(hit.lost, 0)
      else paid++
    }
    at = { x: at.x + velocity.x / 60, y: at.y + velocity.y / 60 }
  }
  return paid
}

// Regression: a car aslant met the cut end of its own breach and paid again, from 33° off square on at low speeds and up to 14
// times at a grazing angle.
test("a car pays once for a fence it goes through, whatever its model, its speed and its angle to it", () => {
  for (const model of ["ape", "panda", "punto", "carabinieri", "tipo", "duster", "van"] as const)
    for (let degrees = 0; degrees <= 80; degrees += 10)
      for (let kmh = 25; kmh <= 120; kmh += 10) {
        const paid = pass(model, degrees, kmh)
        assert.ok(paid <= 1, `${model}, ${degrees}° off square at ${kmh} km/h: paid ${paid} times`)
      }
  assert.equal(pass("carabinieri", 45, 32.5), 1)
})

test("standing: what the breaches leave of a segment, whole where none reaches it, none where they cover it, a stub under 0.1 m gone", () => {
  assert.deepEqual(standing([], 0, 0, 10, 0), [[0, 1]])
  assert.deepEqual(standing([{ x: 5, y: 3, r: 2 }], 0, 0, 10, 0), [[0, 1]])
  assert.deepEqual(standing([{ x: 5, y: 0, r: 20 }], 0, 0, 10, 0), [])
  assert.deepEqual(
    standing(
      [
        { x: 2, y: 0, r: 1 },
        { x: 8, y: 0, r: 1.95 },
      ],
      0,
      0,
      10,
      0,
    ).map(([a, b]) => [Math.round(a * 1000), Math.round(b * 1000)]),
    [
      [0, 100],
      [300, 605],
    ],
  )
})
