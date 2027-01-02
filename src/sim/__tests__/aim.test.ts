import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { RIGS } from "../chassis.ts"
import { groundZ } from "../map/ground.ts"
import {
  cruiseFor,
  facesForward,
  laneOf,
  lanePoint,
  laneSide,
  roadOf,
  type Step,
  trafficIndex,
} from "../route.ts"
import { trafficCar } from "../spawning.ts"
import { aimAlong, NEAREST } from "../systems/aim.ts"
import { BATTISTI, start, straightOn } from "../testing.ts"
import { type VehicleModel, VEHICLES } from "../vehicles.ts"

/** The traffic edge nearest (x, y), driven the way `angle` points. */
const stepAt = (x: number, y: number, angle: number): Step => {
  const edge = trafficIndex.nearest(x, y)
  return { edge, forward: facesForward(edge, angle) }
}

/** The step a car drives `by` m or more before `step`, straight on. */
const wellBefore = (step: Step, by = 40): Step => {
  let from = step
  for (let back = 0; back < by; back += laneOf(from.edge, from.forward).length) {
    const { edge, forward } = straightOn({ edge: from.edge, forward: !from.forward })
    from = { edge, forward: !forward }
  }
  return from
}

/** The hardest `model` meets a wall in `seconds` of its lane from the start of `step`, coming in at `speed` m/s, how far it goes, m, its slowest, m/s, and the most it rolls as a share of what tips it over. */
const drive = (step: Step, model: VehicleModel, speed: number, seconds = 5) => {
  const lane = laneOf(step.edge, step.forward),
    side = laneSide(step, model),
    pose = { ...lanePoint(lane, 0, side), angle: Ops.atan2(lane.dy, lane.dx) }
  const game = start(
    [],
    [
      // the player beside the road, behind the car
      { ...lanePoint(lane, -8, 6), angle: 0 },
      { traffic: [trafficCar(model, 0xffffff, pose, speed, { ...step, side }, straightOn(step))] },
    ],
    { alone: true },
  )
  let gone = 0,
    slowest = Infinity,
    roll = 0
  for (let t = 0; t < seconds * 60; t++) {
    const { vx, vy, chassis } = game.world().vehicles[0]!
    const speed = Ops.hypot(vx, vy)
    gone += speed / 60
    slowest = Math.min(slowest, speed)
    roll = Math.max(roll, Math.abs(chassis.roll) / Ops.atan(RIGS[model].tipping))
    game.run(1)
  }
  const walls = game.heard.impacts.filter(({ hit }) => hit === "wall")
  return { hardest: Math.max(0, ...walls.map((hit) => hit.speed)), gone, slowest, roll }
}

/** Where a Panda `along` m down `step`'s lane aims, wanting `ahead` m on, m past where it is. */
const aimOn = (step: Step, along: number, ahead: number): number => {
  const next = straightOn(step),
    lane = laneOf(step.edge, step.forward),
    on = laneOf(next.edge, next.forward),
    onLane = (at: number) =>
      at <= lane.length
        ? lanePoint(lane, at, laneSide(step, "panda"))
        : lanePoint(on, at - lane.length, laneSide(next, "panda")),
    from = onLane(along)
  return (
    aimAlong(from, groundZ(from.x, from.y), VEHICLES.panda.width / 2, along, along + ahead, onLane)
      .at - along
  )
}

test("traffic: a driver aims as far ahead as it wants down a straight lane, and short of a bend with a wall on its inside, never nearer than NEAREST", () => {
  assert.equal(aimOn(BATTISTI, 0, 13), 13)
  const bend = stepAt(-144, -442, 1.73),
    aims = [0, 2, 4, 6, 8, 10, 12, 14].map((along) => aimOn(bend, along, 13))
  assert.ok(Math.min(...aims) < 10, `it aims ${aims.join(", ")} m ahead`)
  assert.ok(Math.min(...aims) >= NEAREST, `it aims ${aims.join(", ")} m ahead`)
})

for (const [name, x, y, angle, speed] of [
  ["Monzone's (-362, 390), a bridge's parapet on the inside of a bend", -346, 383, 2.7, 12],
  ["Monzone's (-563, 199), a parapet on the inside of a bend", -548, 207, -2.3, 11.5],
  ["Monzone's (-387, 448), a house on the inside of a bend", -391, 461, -1.2, 9],
  ["Bagnone's (-10666, 17067), a house that takes the lane in", -10667, 17054, 1.27, 9],
] as const)
  test(`traffic: at ${name}, a driver keeps off the corner and drives on`, () => {
    for (const model of ["panda", "van", "ape"] as const) {
      const { hardest, gone } = drive(wellBefore(stepAt(x, y, angle), 10), model, speed)
      assert.ok(hardest < 3, `the ${model} met a wall at ${hardest.toFixed(1)} m/s`)
      assert.ok(gone > 20, `the ${model} went ${gone.toFixed(1)} m`)
    }
  })

// Regression: where the lane passes a wall's end with under 0.3 m to spare, no aim was clear, and the driver crawled at 3 m/s.
test("traffic: down a straight road whose lane passes close by a wall's end, a driver keeps its pace", () => {
  for (const [x, y] of [
    [-14410, 14792],
    [-316, 8611],
  ] as const) {
    const step = wellBefore({ edge: trafficIndex.nearest(x, y), forward: true })
    const { hardest, slowest } = drive(step, "panda", 12)
    assert.ok(slowest > 8, `by (${x}, ${y}) it slowed to ${slowest.toFixed(1)} m/s`)
    assert.equal(hardest, 0, `by (${x}, ${y}) it met a wall`)
  }
})

// Regression: past the sidestep its lane reads as straight, and the room the lane leaves let a van still off it drive into the house.
test("traffic: a van still moving over after a sidestep keeps off the house beside its lane", () => {
  const step = wellBefore({ edge: trafficIndex.nearest(-19601, 22597), forward: false })
  const { hardest } = drive(step, "van", cruiseFor(roadOf(step.edge), "van"))
  assert.ok(hardest < 3, `it met the house at ${hardest.toFixed(1)} m/s`)
})

// Regression (issue #488): drivers moved over to the wider road's lane before the bridge's end, into the last metres of its railing.
test("traffic: off a narrow bridge onto a wider road, and off a wide road onto a narrow bridge, a driver touches no railing", () => {
  const off = stepAt(-10055, -7934.5, 3.1)
  assert.ok(roadOf(off.edge).bridge === true && roadOf(off.edge).w < roadOf(straightOn(off).edge).w)
  for (const step of [off, wellBefore({ edge: off.edge, forward: !off.forward }, 20)])
    for (const model of ["panda", "van"] as const) {
      const { hardest, gone } = drive(step, model, 5)
      assert.equal(hardest, 0, `the ${model} met a railing`)
      assert.ok(gone > 20, `the ${model} went ${gone.toFixed(1)} m`)
    }
})

/** Via Cesare Battisti's right-hand bend, travelled north: past the road's right edge the ground falls 0.5–1.2 m, and no wall stands there. */
const BANK = stepAt(-551, 610, 2.1)

test("traffic: a driver aims short of a bend with a drop on its inside, never nearer than NEAREST", () => {
  const before = wellBefore(BANK, 1),
    aims = [0, 2, 4, 6].map((along) => aimOn(before, along, 11))
  assert.ok(Math.min(...aims) < 10, `it aims ${aims.join(", ")} m ahead`)
  assert.ok(Math.min(...aims) >= NEAREST, `it aims ${aims.join(", ")} m ahead`)
})

// Regression: aiming past these bends, a car's right wheels dropped off the road's edge: at the first it rolled over, at the second it
// leaned past half its tipping angle, and creeping round that one at 3 m/s it stalled.
for (const [name, bend, slowest, seconds] of [
  ["Via Cesare Battisti's bend at (-552, 613)", BANK, 1.5, 5],
  ["the bend up its ramp at (-575, 752)", stepAt(-575, 752, 1.6), 0.5, 8],
] as const)
  test(`traffic: round ${name}, the ground falling away on its inside, a driver keeps its wheels on the road`, () => {
    const step = wellBefore(bend, 20)
    for (const model of ["panda", "tipo", "duster", "van", "ape"] as const) {
      const { roll, gone, ...run } = drive(
        step,
        model,
        cruiseFor(roadOf(step.edge), model),
        seconds,
      )
      assert.ok(roll < 0.5, `the ${model} rolled ${(roll * 100).toFixed(0)}% of what tips it over`)
      assert.ok(run.slowest > slowest, `the ${model} slowed to ${run.slowest.toFixed(1)} m/s`)
      assert.ok(gone > 20, `the ${model} went ${gone.toFixed(1)} m`)
    }
  })
