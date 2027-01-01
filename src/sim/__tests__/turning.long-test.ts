import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { RIGS } from "../chassis.ts"
import { graph } from "../map/index.ts"
import { nearTrack } from "../rail/roads.ts"
import {
  allowsClass,
  distanceToEdge,
  endNode,
  laneOf,
  lanePoint,
  laneSide,
  roadOf,
  type Step,
  trafficIndex,
} from "../route.ts"
import type { PoseValue } from "../schema.ts"
import { parkedCar, trafficCar } from "../spawning.ts"
import { start, straightOn } from "../testing.ts"
import { type VehicleModel, VEHICLES } from "../vehicles.ts"

/** How far the wheel farthest out of a `model` at `at` near `edge` stands off the carriageway, m (negative: inside). */
const offRoad = (at: PoseValue, model: VehicleModel, edge: number): number => {
  const c = Ops.cos(at.angle),
    s = Ops.sin(at.angle),
    roads = [edge, ...trafficIndex.around(at.x, at.y, [0, 20])]
  return Math.max(
    ...RIGS[model].wheels.map(({ at: { f, l } }) => {
      const x = at.x + f * c - l * s,
        y = at.y + f * s + l * c
      return Math.min(...roads.map((e) => distanceToEdge(e, x, y) - roadOf(e).w / 2))
    }),
  )
}

/**
 * `model`, turned `askew` off its lane (rad, + left) and `across` m left of the road's middle (its lane's place unless given), held
 * up half-way along `step` by a car parked across its way, for `seconds`:
 * how far a wheel gets off the carriageway, m (negative inside it), the most it rolls as a share of what tips it over, its hits,
 * whether it ever turned toward the way back, when it was 12 m back up the road, s, how far it got from where it stood, m, and how
 * often it was out of a turn, facing its lane, only to back up at once.
 */
const heldUp = (
  step: Step,
  model: VehicleModel,
  seconds: number,
  askew = 0,
  across = laneSide(step, model),
) => {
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
            { ...lanePoint(lane, at, across), angle: angle + askew },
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
    tries = 0,
    far = 0,
    undone = 0,
    turning = 0
  const from = lanePoint(lane, at, across)
  run(seconds * 60, (frame) => {
    if (back !== undefined) return
    const v = world().vehicles.find((o) => o.id === id)!,
      c = Ops.cos(v.angle),
      s = Ops.sin(v.angle)
    off = Math.max(off, offRoad(v, model, step.edge))
    roll = Math.max(roll, Math.abs(v.chassis.roll) / Ops.atan(RIGS[model].tipping))
    const facing = c * lane.dx + s * lane.dy
    turned ||= facing < 0
    tries = v.pilot!.tries
    far = Math.max(far, Ops.hypot(v.x - from.x, v.y - from.y))
    // The lane it turns to: the way it drives from the turn's start on.
    const to = laneOf(v.route!.edge, v.route!.forward)
    if (
      turning !== 0 &&
      v.pilot!.turning === 0 &&
      v.pilot!.reverseUntil > frame + 1 &&
      c * to.dx + s * to.dy > 0.95
    )
      undone++
    turning = v.pilot!.turning
    if (facing < -0.9 && (v.x - lane.x) * lane.dx + (v.y - lane.y) * lane.dy < at - 12)
      back = frame / 60
  })
  const hits = heard.impacts.filter((hit) => hit.car === id || hit.other === id).length
  return { off, roll, back, turned, tries, hits, far, undone }
}

/** The traffic edge nearest (x, y), driven a → b unless `forward` is false. */
const stepAt = (x: number, y: number, forward = true): Step => ({
  edge: trafficIndex.nearest(x, y),
  forward,
})

// Regression: a stuck car turned round on one circle at full lock, 0.6–10 m over the road's edge: into the walls beside it, or down
// the bank, where the Ape overturned.
for (const [name, x, y] of [
  ["Via Cesare Battisti's 5 m at (-529, 591), the ground falling away beside it", -529, 591],
  ["the 5.6 m road at (46, 163), a drop beside it", 46, 163],
  ["the 4.8 m street at (-276, 306), walls beside it", -276, 306],
  ["the 5 m bend at (-2225, 3625), a drop of 1.6 m at its edge", -2225, 3625],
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

// Regression: a driver took its turn for done once the way round was clear ahead, held for the car ahead and started it again, for
// ever: askew to the left, 59 of 72 Pandas and 38 of 72 Apes never moved in 25 s.
for (const side of ["left", "right"] as const)
  test(`traffic: held up standing askew to the ${side}, a driver gets away`, () => {
    for (const [x, y] of [
      [-547, 512],
      [18, 775],
      [-212, 703],
    ] as const)
      for (const model of ["panda", "ape"] as const) {
        const { far } = heldUp(stepAt(x, y), model, 25, side === "left" ? 1.1 : -1.1)
        assert.ok(far > 4, `the ${model} by (${x}, ${y}) got ${far.toFixed(1)} m away in 25 s`)
      }
  })

// Regression: backing up, a driver took a wall within 0.15 m of its side, or the edge of a level road, for the end of its room, so it
// stood with its handbrake on through every try and jammed the street: 64 of 133 cars staged so by Gragnola's walls.
test("traffic: held up a few centimetres from a wall, or a wheel by the edge of a level road, a driver backs away", () => {
  for (const [step, model, askew, across] of [
    // 5 cm from the wall on its right
    [stepAt(-1746, 3329, false), "van", 0.06, 1.58],
    // its right wheels 15 cm inside the road's edge
    [stepAt(-1681, 3544, false), "panda", -0.1, 1.38],
  ] as const) {
    const { far } = heldUp(step, model, 12, askew, across)
    assert.ok(far > 2, `the ${model} got ${far.toFixed(1)} m away in 12 s`)
  }
})

// Regression: with a wheel in the ditch inside Via Noce Verde's hairpin, backing up took the car lower on its way out, so a driver stood there.
test("traffic: a driver with a wheel in a ditch backs out of it", () => {
  const step = stepAt(1671.8, 664.6, false),
    at = { x: 1671.62, y: 668.55, angle: 4.084 }
  const { run, world } = start(
    [],
    [
      { x: 1677, y: 704, angle: 0 },
      {
        traffic: [
          trafficCar(
            "punto",
            0xffffff,
            at,
            0,
            { ...step, side: laneSide(step, "punto") },
            straightOn(step),
          ),
        ],
      },
    ],
    { alone: true },
  )
  let far = 0
  run(20 * 60, () => {
    const v = world().vehicles.find((o) => o.traffic)
    if (v !== undefined) far = Math.max(far, Ops.hypot(v.x - at.x, v.y - at.y))
  })
  assert.ok(far > 4, `it got ${far.toFixed(1)} m away in 20 s`)
})

// Regression: a turn that ended on a backing move was taken for shut in, so the driver backed up again and counted it as failed.
test("traffic: a driver that comes round to its lane backing up drives on", () => {
  const { undone, back } = heldUp(stepAt(-529, 591), "ape", 25)
  assert.ok(back !== undefined)
  assert.equal(undone, 0)
})

// Regression: a driver nearing a dead end aimed on along its way back, swung out before it got there and circled 4–7 m off the road.
test("traffic: at a dead end, a driver turns round on the road", () => {
  for (const [x, y] of [
    [161, 1134],
    [39, -212],
    [322, 1107],
  ] as const)
    for (const model of ["panda", "ape"] as const) {
      const edge = trafficIndex.nearest(x, y),
        step = { edge, forward: graph.edgesAt(endNode(edge, true)).length === 1 },
        lane = laneOf(edge, step.forward),
        side = laneSide(step, model),
        angle = Ops.atan2(lane.dy, lane.dx)
      const { run, world } = start(
        [],
        [
          { ...lanePoint(lane, 0, 5), angle },
          {
            traffic: [
              trafficCar(
                model,
                0xffffff,
                { ...lanePoint(lane, 1, side), angle },
                0,
                { ...step, side },
                { edge, forward: !step.forward },
              ),
            ],
          },
        ],
        { alone: true },
      )
      let off = -Infinity,
        back = false
      run(25 * 60, () => {
        const v = world().vehicles.find((o) => o.traffic)
        if (v === undefined || back) return
        off = Math.max(off, offRoad(v, model, edge))
        back =
          Ops.cos(v.angle) * lane.dx + Ops.sin(v.angle) * lane.dy < -0.9 &&
          (v.x - lane.x) * lane.dx + (v.y - lane.y) * lane.dy < lane.length - 9
      })
      assert.ok(back, `the ${model} has not turned back at (${x}, ${y})`)
      assert.ok(
        off < 0.3,
        `a wheel of the ${model} went ${off.toFixed(2)} m off the road at (${x}, ${y})`,
      )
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
