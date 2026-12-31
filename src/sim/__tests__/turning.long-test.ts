import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { RIGS } from "../chassis.ts"
import { graph } from "../map/index.ts"
import { nearTrack } from "../rail/roads.ts"
import {
  allowsClass,
  distanceToEdge,
  laneOf,
  lanePoint,
  laneSide,
  roadOf,
  type Step,
  trafficIndex,
} from "../route.ts"
import { parkedCar, trafficCar } from "../spawning.ts"
import { start, straightOn } from "../testing.ts"
import { type VehicleModel, VEHICLES } from "../vehicles.ts"

/** `model` held up half-way along `step` by a car parked across its way, for `seconds`: how far a wheel gets off the carriageway, m (negative inside it), the most it rolls as a share of what tips it over, its hits, whether it ever turned toward the way back, and when it was 12 m back up the road, s. */
const heldUp = (step: Step, model: VehicleModel, seconds: number) => {
  const lane = laneOf(step.edge, step.forward),
    side = laneSide(step, model),
    angle = Ops.atan2(lane.dy, lane.dx),
    at = lane.length / 2
  const { run, world, heard } = start(
    [],
    [
      // the player beside the road, behind the car
      { ...lanePoint(lane, at - 14, 5), angle },
      {
        cars: [
          parkedCar("panda", 0x3d6155, {
            ...lanePoint(lane, at + 4.7 + VEHICLES[model].length / 2, side * 0.6),
            angle,
          }),
        ],
        traffic: [
          trafficCar(
            model,
            0xffffff,
            { ...lanePoint(lane, at, side), angle },
            0,
            { ...step, side },
            straightOn(step),
          ),
        ],
      },
    ],
    { alone: true },
  )
  const id = world().vehicles.find((v) => v.traffic)!.id
  let off = -Infinity,
    roll = 0,
    back: number | undefined,
    turned = false,
    tries = 0
  run(seconds * 60, (frame) => {
    if (back !== undefined) return
    const v = world().vehicles.find((o) => o.id === id)!,
      c = Ops.cos(v.angle),
      s = Ops.sin(v.angle),
      roads = [step.edge, ...trafficIndex.around(v.x, v.y, [0, 20])]
    for (const { at: w } of RIGS[model].wheels) {
      const x = v.x + w.f * c - w.l * s,
        y = v.y + w.f * s + w.l * c
      off = Math.max(off, Math.min(...roads.map((e) => distanceToEdge(e, x, y) - roadOf(e).w / 2)))
    }
    roll = Math.max(roll, Math.abs(v.chassis.roll) / Ops.atan(RIGS[model].tipping))
    const facing = c * lane.dx + s * lane.dy
    turned ||= facing < 0
    tries = v.pilot!.tries
    if (facing < -0.9 && (v.x - lane.x) * lane.dx + (v.y - lane.y) * lane.dy < at - 12)
      back = frame / 60
  })
  const hits = heard.impacts.filter((hit) => hit.car === id || hit.other === id).length
  return { off, roll, back, turned, tries, hits }
}

/** The traffic edge nearest (x, y), driven a → b. */
const stepAt = (x: number, y: number): Step => ({ edge: trafficIndex.nearest(x, y), forward: true })

// Regression: a stuck car turned round on one circle at full lock, 0.6–10 m over the road's edge: into the walls beside it, or down
// the bank, where the Ape overturned.
for (const [name, x, y] of [
  ["Via Cesare Battisti's 5 m at (-529, 591), the ground falling away beside it", -529, 591],
  ["the 5.6 m road at (46, 163), a drop beside it", 46, 163],
  ["the 4.8 m street at (-276, 306), walls beside it", -276, 306],
] as const)
  test(`traffic: held up on ${name}, a driver turns round in moves, its wheels on the road and its body off the walls`, () => {
    for (const model of ["panda", "ape"] as const) {
      const { off, roll, back, hits } = heldUp(stepAt(x, y), model, 25)
      assert.ok(back !== undefined, `the ${model} has not turned round in 25 s`)
      assert.ok(off < 0, `a wheel of the ${model} went ${off.toFixed(2)} m off the road`)
      assert.ok(roll < 0.4, `the ${model} rolled ${(roll * 100).toFixed(0)}% of what tips it over`)
      assert.equal(hits, 0, `the ${model} hit something ${hits} times`)
    }
  })

test("traffic: held up, a truck never turns round, nor a Panda on a road within 12 m of a railway's track", () => {
  const long = (e: number) => laneOf(e, true).length > 20 && roadOf(e).oneway !== true
  const beside = graph.trafficEdges.find((e) => long(e) && nearTrack(e))!,
    wide = graph.trafficEdges.find((e) => long(e) && !nearTrack(e) && allowsClass(e, "truck"))!
  for (const [edge, model] of [
    [beside, "panda"],
    [wide, "truck"],
  ] as const) {
    const { turned, tries } = heldUp({ edge, forward: true }, model, 20)
    assert.ok(tries >= 2, `the ${model} tried ${tries} times`)
    assert.equal(turned, false, `the ${model} turned round`)
  }
})

// Regression: the first of a queue turned round into the cars behind it, and the two held each other up.
test("traffic: of two cars queued behind a parked one, the last turns round first", () => {
  const step = stepAt(-45, 8824),
    lane = laneOf(step.edge, step.forward),
    side = laneSide(step, "panda"),
    angle = Ops.atan2(lane.dy, lane.dx),
    at = (along: number) => ({ ...lanePoint(lane, along, side), angle })
  const queued = (along: number) =>
    trafficCar("panda", 0xffffff, at(along), 0, { ...step, side }, straightOn(step))
  const { run, world } = start(
    [],
    [
      { ...lanePoint(lane, -10, 5), angle },
      { cars: [parkedCar("panda", 0x3d6155, at(20))], traffic: [queued(13.5), queued(7)] },
    ],
    { alone: true },
  )
  const [front, rear] = [13.5, 7].map(
    (along) =>
      world().vehicles.find(
        (v) => v.traffic && Ops.hypot(v.x - at(along).x, v.y - at(along).y) < 1,
      )!.id,
  )
  const turned: Array<number> = []
  run(40 * 60, () => {
    for (const v of world().vehicles)
      if (
        (v.id === front || v.id === rear) &&
        !turned.includes(v.id) &&
        Ops.cos(v.angle) * lane.dx + Ops.sin(v.angle) * lane.dy < -0.9
      )
        turned.push(v.id)
  })
  assert.deepEqual(turned, [rear, front])
})
