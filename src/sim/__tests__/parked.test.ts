import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { offBody } from "../body.ts"
import {
  Damage,
  type DamageValue,
  Game,
  Pose,
  type PoseValue,
  PrevPose,
  Vehicle,
} from "../index.ts"
import { MAP } from "../map/index.ts"
import { standsLevel } from "../map/parked-spots.ts"
import { carOn, PARKED, PARKING } from "../population/parked.ts"
import { parkedCar } from "../spawning.ts"
import { TRAFFIC } from "../systems/populate.ts"
import { door, start } from "../testing.ts"
import { VEHICLES } from "../vehicles.ts"
import { VIEW_REACH } from "../view.ts"
import { type Run, FIRST, go, inFirst, outFrom, spotPose, START, VILLAGES } from "./parking.ts"

/** No car is parked within this of a person or an animal, m (`ROOM` in systems/populate-parked.ts). */
const ROOM = 1
/** The point `m` m along `pose`'s heading. */
const along = (pose: PoseValue, m: number): PoseValue => ({
  ...pose,
  x: pose.x + Ops.cos(pose.angle) * m,
  y: pose.y + Ops.sin(pose.angle) * m,
})
/** The parked cars `game` holds within 300 m of `at`: each spot's model and paint. */
const looks = (game: Run, at: Vec2.Vec2) =>
  new Map(
    game
      .world()
      .vehicles.filter((v) => v.parked !== undefined && Vec2.distance(v, at) <= PARKING.fill[1])
      .map((v) => [v.parked!, `${v.model} ${v.color.toString(16)}`] as const)
      .sort(([a], [b]) => a - b),
  )
/** Sets vehicle `id`'s `damage` or moves it to `pose` (`runtime.tick` it). */
const touch = (
  id: number,
  change: { readonly damage?: Partial<DamageValue>; readonly pose?: PoseValue },
) =>
  Game.Schedule(
    Game.System(
      "Test/Touch",
      {
        queries: {
          cars: Game.Query({
            selection: {
              pose: Game.Query.write(Pose),
              prev: Game.Query.write(PrevPose),
              damage: Game.Query.write(Damage),
            },
            with: [Vehicle],
          }),
        },
      },
      ({ queries }) => {
        for (const { entity, data } of queries.cars.each()) {
          if (entity.id !== id) continue
          const { damage, pose } = change
          if (damage !== undefined) data.damage.update((now) => ({ ...now, ...damage }))
          if (pose !== undefined) {
            data.pose.set(pose)
            data.prev.set(pose)
          }
        }
      },
    ),
  )

test("parking: after a jump into a village, no car is parked within 1 m of a person or an animal, those brought out in the same half second included", () => {
  // Seed 1 at Campiglione and seed 3 at Monzone Alto, Viano and Vinca once parked a car on people who came out in its step.
  for (const seed of [1, 3])
    for (const name of VILLAGES) {
      const game = start([], undefined, { seed })
      game.run(1)
      const seen = new Set(game.world().vehicles.map((v) => v.id))
      const village = MAP.districts.find((d) => d.name === name)!
      go(game, { x: village.x, y: village.y, angle: 0 }, 60, () => {
        const { vehicles, peds, animals } = game.world()
        for (const car of vehicles) {
          if (seen.has(car.id)) continue
          seen.add(car.id)
          if (car.parked === undefined) continue
          for (const body of [...peds, ...animals]) {
            const off = offBody(car.model, car, body.x, body.y)
            assert.ok(
              off >= ROOM,
              `seed ${seed}, ${name}: ${body.id} ${off.toFixed(2)} m off ${car.id}`,
            )
          }
        }
      })
    }
})

test("parking: entering a parked car frees its spot, which fills again with the same car once out of view, never in view", () => {
  const game = inFirst()
  const stolen = game.world().vehicles.find((v) => v.stolen)!
  assert.equal(stolen.parked, undefined, "entered, it is no longer its spot's")
  const spot = spotPose(FIRST)
  const onSpot = () => game.world().vehicles.filter((v) => v.parked === FIRST)
  // Driven 40 m down the street, the spot in view stays empty.
  go(game, along(spot, 40), 120)
  assert.deepEqual(onSpot(), [], "in view it stays empty")
  go(game, along(spot, 150), 40)
  const back = onSpot()
  assert.equal(back.length, 1, "out of view it fills again")
  assert.deepEqual(
    [back[0]!.x, back[0]!.y, back[0]!.angle, back[0]!.model, back[0]!.color, back[0]!.stolen],
    [spot.x, spot.y, spot.angle, stolen.model, stolen.color, false],
    "with the same car, on its spot",
  )
})

test("parking: beyond 400 m the untouched parked cars go; a damaged one, a moved one and the Carabinieri stay, and their spots get no second car", () => {
  const game = start()
  game.run(1)
  const parked = game.world().vehicles.filter((v) => v.parked !== undefined)
  assert.ok(parked.length >= 3, `${parked.length} parked at the start`)
  const [hit, shoved] = parked as [(typeof parked)[0], (typeof parked)[0]]
  assert.ok(game.runtime.tick(touch(hit.id, { damage: { amount: 0.2 } })).ok)
  assert.ok(game.runtime.tick(touch(shoved.id, { pose: along(shoved, 2) })).ok)
  go(game, { x: START.x + 800, y: START.y, angle: 0 }, 60)
  const there = game.world().vehicles.filter((v) => Vec2.distance(v, START) <= PARKING.fill[1])
  assert.deepEqual(
    there
      .filter((v) => v.parked !== undefined)
      .map((v) => v.id)
      .sort((a, b) => a - b),
    [hit.id, shoved.id].sort((a, b) => a - b),
    "only the damaged and the moved car stay",
  )
  assert.equal(there.filter((v) => v.model === "carabinieri").length, 2, "and the Carabinieri")
  go(game, { x: START.x + 150, y: START.y, angle: Math.PI }, 60)
  const back = game.world().vehicles
  for (const car of [hit, shoved])
    assert.equal(back.filter((v) => v.parked === car.parked).length, 1, `one car on ${car.parked}`)
})

test("parking: a parked car destroyed goes once out of view, as every wreck does, and its spot holds no car again", () => {
  // Beside the Panda on FIRST (which cars stand near the start is the map's and the seed's to say).
  const game = start()
  go(game, door(spotPose(FIRST)), 1)
  const me = game.view()!.pose
  const wreck = game.world().vehicles.find((v) => v.parked === FIRST)!
  assert.ok(Vec2.distance(wreck, me) < VIEW_REACH, "a car in view")
  // A charred shell: burnt out and blown up.
  assert.ok(game.runtime.tick(touch(wreck.id, { damage: { amount: 1, exploded: true } })).ok)
  const spot = spotPose(wreck.parked!)
  go(game, { x: spot.x + 120, y: spot.y, angle: Math.PI }, 60)
  const { vehicles } = game.world()
  const onSpot = () => game.world().vehicles.filter((v) => v.parked === wreck.parked)
  assert.ok(!vehicles.some((v) => v.id === wreck.id), "the wreck goes out of view")
  assert.deepEqual(onSpot(), [], "and its spot gets no car")
  go(game, { x: spot.x + 900, y: spot.y, angle: Math.PI }, 60)
  go(game, { x: spot.x + 120, y: spot.y, angle: Math.PI }, 60)
  assert.deepEqual(onSpot(), [], "nor once the player has been far and come back")
})

test("parking: with more than 200 vehicles that are not traffic standing, no parked car comes, and traffic only up to PARKED + TRAFFIC.max vehicles in all", () => {
  // 5 short of the ceiling, 2 km south of the start (frozen there), the player at the start: parked spots and traffic edges all
  // round, and the start's traffic target (13 at 08:00) over the 5 the ceiling leaves.
  const cars = Array.from({ length: PARKED + TRAFFIC.max - 5 }, (_, i) =>
    parkedCar("panda", 0x8b8170, {
      x: START.x + 6 * (i % 15),
      y: START.y - 2000 + 6 * Math.floor(i / 15),
      angle: 0,
    }),
  )
  const game = start([], [START, { cars }])
  game.run(120)
  const { vehicles } = game.world()
  assert.equal(vehicles.length, PARKED + TRAFFIC.max)
  assert.equal(vehicles.filter((v) => v.traffic).length, 5)
  assert.ok(vehicles.every((v) => v.parked === undefined))
})

test("parking: a spot holds the same car each time the player comes back in one game, and another seed parks others", () => {
  const game = start()
  game.run(1)
  const first = looks(game, START)
  assert.ok(first.size >= 3)
  const away = { x: START.x + 900, y: START.y, angle: 0 }
  go(game, away, 60)
  assert.equal(looks(game, START).size, 0, "gone once the player is far")
  for (let m = 450; m >= 0; m -= 50) go(game, outFrom(START, away, m), 30)
  assert.deepEqual(looks(game, START), first, "the same cars on the same spots")
  const other = start([], undefined, { seed: 2 })
  other.run(1)
  assert.notDeepEqual(looks(other, START), first)
})

test("parking: over Lunigiana's spots for seed 1, each car's share of the parked cars is within 3 points of the car shares among the cars that stand level on each spot, and none parks where its class does not", () => {
  // The spec's car shares, % (docs/specs/realistic-traffic.md).
  const SHARES = { panda: 35, punto: 20, cinquecento: 15, duster: 15, tipo: 15 } as const
  type Car = keyof typeof SHARES
  const cars = Object.keys(SHARES) as ReadonlyArray<Car>,
    isCar = (model: string): model is Car => model in SHARES
  const got = new Map(cars.map((car) => [car, 0])),
    expected = new Map(cars.map((car) => [car, 0]))
  let n = 0
  MAP.spawns.parked.forEach((spot, index) => {
    const model = carOn(1, index)?.model
    if (model === undefined || !isCar(model)) return
    const fit = cars.filter((car) => standsLevel(spot, VEHICLES[car].laneClass))
    assert.ok(
      fit.includes(model),
      `a ${model} on spot ${index}, where its class does not stand level`,
    )
    const total = fit.reduce((sum, car) => sum + SHARES[car], 0)
    for (const car of fit) expected.set(car, expected.get(car)! + SHARES[car] / total)
    got.set(model, got.get(model)! + 1)
    n++
  })
  assert.ok(n > 500, `${n} cars`)
  for (const car of cars) {
    const share = (100 * got.get(car)!) / n,
      wanted = (100 * expected.get(car)!) / n
    assert.ok(
      Math.abs(share - wanted) <= 3,
      `${car}: ${share.toFixed(1)}% of ${n}, ${wanted.toFixed(1)}% wanted`,
    )
  }
})
