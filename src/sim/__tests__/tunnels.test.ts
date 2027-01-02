// Cars and people in a road tunnel's bore (issues #265, #268): out to the walls the renderer draws BORE_KERB past its
// carriageway they stand on its floor, and at those walls they meet a wall on the floor's level,
// never the hill over the tunnel, nor where it lies lower than the bore's top at its mouth. The
// spot is the SR445's straight 172 m tunnel south-east of Gragnola (OSM way 552592651), found by
// geometry so the test survives a map rebuild; its approach climbs 13% to its east mouth, through
// bumps where the terrain stands over its profile (issue #211).
import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { COVER } from "../../tools/bore-walls.ts"
import { carRadius, walkBy } from "../body.ts"
import { wheelsAt } from "../chassis.ts"
import { segDist2 } from "../collide.ts"
import { settleFooting } from "../footing.ts"
import { roadsNear } from "../map/__tests__/vectors-near.ts"
import { atGrade, roadLevel, terrainZ } from "../map/ground.ts"
import { MAP } from "../map/index.ts"
import { BORE_KERB, BORE_PAD, isBored, ONE_LEVEL } from "../map/kinds.ts"
import { rolling, start } from "../testing.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { VEHICLE_MODELS, VEHICLES, type VehicleModel } from "../vehicles.ts"

/** How far (−2328, 4420), the SR445 tunnel's middle, lies off line `pts`, squared, m². */
const offMiddle = (pts: ReadonlyArray<number>) =>
  Math.min(
    ...pts
      .slice(2)
      .flatMap((_, k) =>
        k % 2 === 0
          ? [segDist2(-2328, 4420, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!).d2]
          : [],
      ),
  )
/** The road tunnel whose line passes nearest the SR445 tunnel's middle. */
const { index: TUNNEL, pts } = roadsNear(-2328, 4420, 50)
  .filter(isBored)
  .sort((a, b) => offMiddle(a.pts) - offMiddle(b.pts))[0]!
/** Its line from its east mouth to its west one. */
const [EAST, WEST] = [
    { x: pts[0]!, y: pts[1]! },
    { x: pts.at(-2)!, y: pts.at(-1)! },
  ].sort((a, b) => b.x - a.x) as [{ x: number; y: number }, { x: number; y: number }],
  LENGTH = Ops.hypot(WEST.x - EAST.x, WEST.y - EAST.y)
/** Westward along it, and to the right of that. */
const AHEAD = { x: (WEST.x - EAST.x) / LENGTH, y: (WEST.y - EAST.y) / LENGTH },
  RIGHT = { x: AHEAD.y, y: -AHEAD.x }
assert.ok(
  LENGTH > 150 &&
    pts.every(
      (_, k) =>
        k % 2 === 1 ||
        Math.abs((pts[k]! - EAST.x) * RIGHT.x + (pts[k + 1]! - EAST.y) * RIGHT.y) < 0.3,
    ),
  `a straight tunnel, ${LENGTH.toFixed(0)} m`,
)
const HALF = MAP.roads[TUNNEL]!.w / 2

/** `along` m in from its east mouth and `off` m right of its centreline, heading `turn` rad right of westward. */
const inside = (along: number, off: number, turn = 0) => ({
  x: EAST.x + AHEAD.x * along + RIGHT.x * off,
  y: EAST.y + AHEAD.y * along + RIGHT.y * off,
  angle: Ops.atan2(AHEAD.y, AHEAD.x) - turn,
})

/** How far right of the centreline (x, y) lies, m. */
const offLine = (x: number, y: number) => (x - EAST.x) * RIGHT.x + (y - EAST.y) * RIGHT.y

/** The player stands on the hill 40 m off the tunnel's middle, near enough that the car runs. */
const WATCHER = inside(LENGTH / 2, -40)

/** How far in from the east mouth (x, y) lies, m: less than 0 on the approach. */
const alongOf = (x: number, y: number) => (x - EAST.x) * AHEAD.x + (y - EAST.y) * AHEAD.y

/**
 * A `model` rolling at `speed` from `pose` for `frames` steps, its wheels on the tunnel's floor or,
 * on the approach, on its ground: the impacts it heard with its middle in the tunnel, how far its
 * wheels' ground strayed from the floor at most there, m, how far right of the centreline its middle
 * went at most, m, how far along it got, m, and its speed at the end, m/s.
 */
const run = (
  model: VehicleModel,
  pose: ReturnType<typeof inside>,
  speed: number,
  frames: number,
) => {
  const floor = (x: number, y: number) => roadLevel(TUNNEL, x, y)!
  const z = alongOf(pose.x, pose.y) < 0 ? atGrade(pose.x, pose.y) : floor(pose.x, pose.y)
  const game = start([], [WATCHER, { cars: [rolling(model, pose, speed, 0.3, 0, z)] }], {
    alone: true,
  })
  const impacts: typeof game.heard.impacts = []
  let stray = 0,
    widest = -Infinity
  game.run(frames, () => {
    const car = game.world().vehicles[0]!
    const fresh = game.heard.impacts.splice(0)
    if (alongOf(car.x, car.y) < 0) return
    impacts.push(...fresh)
    stray = Math.max(stray, Math.abs(wheelsAt(VEHICLES[model], car.chassis) - floor(car.x, car.y)))
    widest = Math.max(widest, Math.abs(offLine(car.x, car.y)))
  })
  const car = game.world().vehicles[0]!
  return {
    impacts,
    stray,
    widest,
    along: alongOf(car.x, car.y),
    speed: Ops.hypot(car.vx, car.vy),
  }
}

/** A body's roll its roof's corners are allowed for, rad: 6°. */
const ROLL = Math.PI / 30

test("tunnels: BORE_PAD reaches past every model's box corners beyond the circles that meet a wall, its roof's rolled 6°", () => {
  for (const model of VEHICLE_MODELS) {
    const { height, cg } = VEHICLES[model],
      past = (Math.SQRT2 - 1) * carRadius(model) + Ops.sin(ROLL) * (height - cg)
    assert.ok(past < BORE_PAD, `${model}: its corners ${past.toFixed(2)} m past its circles`)
  }
})

// Regression (#265): the floor reached ROAD_PAD past the carriageway, so a car with its side in the
// kerbs stood on the hill there: rolled onto its roof, or thrown back out of the mouth on its tail.
test("tunnels: a Panda and a bus with their sides in the SR445 tunnel's kerbs, either side, from just inside its east mouth, drive on along its floor", () => {
  for (const model of ["panda", "bus"] as const)
    for (const side of [1, -1] as const) {
      const off = side * (HALF + 0.5 - carRadius(model)),
        from = VEHICLES[model].length / 2 + 0.5
      const { impacts, stray, along, speed } = run(model, inside(from, off), 10, 90)
      const label = `${model} ${off.toFixed(2)} m right of the centreline`
      assert.deepEqual(impacts, [], `${label}: no impact`)
      assert.ok(stray < 0.3, `${label}: its wheels ${stray.toFixed(2)} m off the floor`)
      assert.ok(
        along > from + 12 && speed > 8,
        `${label}: ${along.toFixed(1)} m in at ${speed} m/s`,
      )
    }
})

// Regression (#265): coming off the approach's 13% climb at 43 km/h, a Panda's wheel was thrown
// 0.55 m over the floor, past which the hill dug out over it in the 5 m in from the mouth stood
// nearer, and the Panda climbed it and rolled over; on the floor's disc past the mouth every Panda
// met a 0.5 m step there. From 9 m out it climbs the approach's 14.8% all the way to the mouth, no
// longer off the flat shelf its mouth's grid claim held there (`mouthClaim`): 19.8-20.4 m in after
// 150 frames, where it was 20.6-21.6.
test("tunnels: a Panda coming into the SR445 tunnel's east mouth in either lane or on the centreline meets nothing in it", () => {
  for (const off of [0, 1.75, -1.75]) {
    const { impacts, along, speed } = run("panda", inside(-9, off), 12, 150)
    const label = `${off.toFixed(2)} m right of the centreline`
    assert.deepEqual(
      impacts.map((i) => `${i.hit} ${i.face}`),
      [],
      `${label}: no impact in the tunnel`,
    )
    assert.ok(along > 19 && speed > 11, `${label}: ${along.toFixed(1)} m in at ${speed} m/s`)
  }
})

test("tunnels: a Panda steered into the SR445 tunnel's wall meets the wall on the floor's level, never the hill", () => {
  for (const side of [1, -1] as const) {
    const { impacts, stray, widest } = run("panda", inside(10, 0, side * 0.2), 12, 150)
    const label = `steered to the ${side > 0 ? "right" : "left"}`
    assert.ok(
      impacts.some((i) => i.hit === "wall"),
      `${label}: met a wall (${impacts.map((i) => i.hit).join(", ")})`,
    )
    assert.ok(
      impacts.every((i) => i.hit !== "ground"),
      `${label}: no ground hit (${impacts.map((i) => `${i.hit} ${i.face}`).join(", ")})`,
    )
    assert.ok(stray < 0.3, `${label}: its wheels ${stray.toFixed(2)} m off the floor`)
    assert.ok(
      widest < HALF + BORE_KERB - carRadius("panda") + 0.1,
      `${label}: its middle ${widest.toFixed(2)} m off the centreline, the wall ${HALF + BORE_KERB} m`,
    )
  }
})

/** Someone on foot from `from` on ground at `z`, walking 0.05 m a step `turn` rad right of westward for `metres`: how far right of the centreline they got at most either way, m, where they end and their footing there. */
const walk = (from: { x: number; y: number }, z: number, turn: number, metres: number) => {
  const { angle } = inside(0, 0, turn),
    step = { x: 0.05 * Ops.cos(angle), y: 0.05 * Ops.sin(angle) }
  let at = { x: from.x, y: from.y },
    footing = z,
    widest = Math.abs(offLine(at.x, at.y))
  for (let k = 0; k < metres / 0.05; k++) {
    at = walkBy(at, step, PERSON_RADIUS, footing).position
    footing = settleFooting(at.x, at.y, footing)
    widest = Math.max(widest, Math.abs(offLine(at.x, at.y)))
  }
  return { at, footing, widest }
}

// Regression (issue #268): the bore walls stopped cars alone, so someone walking at the side of the
// tunnel went through its drawn wall and, past its floor, stood 16.7 m up on the hill.
test("tunnels: someone walking into the SR445 tunnel's side, square on or at 30° to it, stops at its wall and stays on its floor", () => {
  for (const along of [6, 20, 40])
    for (const turn of [Math.PI / 2, Math.PI / 6, -Math.PI / 6, -Math.PI / 2]) {
      const from = inside(along, 0),
        { at, footing, widest } = walk(from, roadLevel(TUNNEL, from.x, from.y)!, turn, 14),
        label = `${along} m in, turned ${((turn * 180) / Math.PI).toFixed(0)}°`
      assert.ok(
        widest < HALF + BORE_KERB - PERSON_RADIUS + 0.1 && widest > HALF,
        `${label}: ${widest.toFixed(2)} m off the centreline, the wall ${HALF + BORE_KERB} m`,
      )
      const off = Math.abs(footing - roadLevel(TUNNEL, at.x, at.y)!)
      assert.ok(off < 0.1, `${label}: ${off.toFixed(2)} m off the floor`)
    }
})

test("tunnels: someone on the hill over the SR445 tunnel walks across it, its walls on its floor's level alone", () => {
  const from = inside(LENGTH / 2, -(HALF + 4)),
    { at } = walk(from, terrainZ(from.x, from.y), Math.PI / 2, 2 * HALF + 8)
  assert.ok(
    offLine(at.x, at.y) > HALF + 3.5,
    `stopped ${offLine(at.x, at.y).toFixed(2)} m right of the centreline`,
  )
})

// Regression: the bore's walls stopped someone on the grass 0.7 m over the floor of an underpass, by its mouth, at a wall they
// could not see. The spot is path 373345638's straight tunnel by Ponte di Arcola, found by its OSM id near (−17220, −4760), at
// each place along either wall where the ground stands that near over its floor.
test("tunnels: someone on the ground just over an underpass walks over its walls", () => {
  const { index, pts, w } = roadsNear(-17220, -4760, 100).find((r) => r.id === 373345638)!,
    [a, b] = [
      { x: pts[0]!, y: pts[1]! },
      { x: pts.at(-2)!, y: pts.at(-1)! },
    ],
    length = Vec2.distance(a, b),
    on = Vec2.scale(Vec2.subtract(b, a), 1 / length),
    side = { x: -on.y, y: on.x },
    wide = w / 2 + BORE_KERB + 1,
    /** The point `along` m in from its first mouth and `off` m to its left. */
    over = (along: number, off: number) =>
      Vec2.add(a, Vec2.add(Vec2.scale(on, along), Vec2.scale(side, off))),
    cover = (along: number, off: number) => {
      const p = over(along, off)
      return atGrade(p.x, p.y) - (roadLevel(index, p.x, p.y) ?? NaN)
    }
  const near = (c: number) => c > COVER + 0.15 && c < ONE_LEVEL - 0.3
  let crossed = 0
  for (let along = 0; along < length; along += 0.1)
    for (const way of [1, -1]) {
      // From 1 m outside the wall up to its line, with ground over the floor at every step: where a ramp beside the mouth dips to
      // the floor for a step, the walker stands on the floor from there. Past the wall the bore's floor is the ground for anyone
      // less than a level over it (`groundZ`).
      const wall = way * (w / 2 + BORE_KERB),
        reads = Array.from({ length: 21 }, (_, k) => cover(along, wall + way * 0.05 * k))
      if (!near(reads[0]!) || reads.some((c) => c <= COVER)) continue
      let at = over(along, way * wide),
        footing = atGrade(at.x, at.y)
      for (let k = 0; k < (wide - Math.abs(wall)) / 0.05; k++) {
        at = walkBy(at, Vec2.scale(side, -way * 0.05), PERSON_RADIUS, footing).position
        footing = settleFooting(at.x, at.y, footing)
      }
      const left = Vec2.distance(at, over(along, wall))
      assert.ok(left < 0.1, `${along.toFixed(1)} m in, stopped ${left.toFixed(2)} m short`)
      crossed++
    }
  assert.ok(crossed > 5, `${crossed} places with ground just over it`)
})
