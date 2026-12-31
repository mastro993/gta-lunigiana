import { Clock } from "@typeonce/ritmo"
import { Vec2 } from "@typeonce/ritmo-math"

import { carCircles, carRadius, offBody } from "../body.ts"
import { destroyed } from "../damage.ts"
import { MAP } from "../map/index.ts"
import {
  asParked,
  carOn,
  PARKED,
  PARKING,
  parkedOn,
  pristine,
  spotsWithin,
} from "../population/parked.ts"
import {
  CarInput,
  Damage,
  Game,
  Jump,
  Motion,
  Parked,
  Parking,
  Player,
  Pose,
  type PoseValue,
  PrevPose,
  STEP,
  Time,
  Traffic,
  Vehicle,
} from "../schema.ts"
import type { VehicleModel } from "../vehicles.ts"
import { VIEW_REACH } from "../view.ts"

const PERIOD = Clock.duration(STEP, 0.5)
/** A car is not brought out within this of a person or an animal, m: the largest, a cow, is 0.86 m round. */
const ROOM = 1

/** A vehicle standing about: its model and pose. */
interface Standing {
  readonly model: VehicleModel
  readonly pose: PoseValue
}
/** Whether `model` parked at `pose` would touch none of `vehicles` (their bodies) and come within `ROOM` of none of `bodies`. */
const roomOn = (
  model: VehicleModel,
  pose: PoseValue,
  vehicles: ReadonlyArray<Standing>,
  bodies: ReadonlyArray<Vec2.Vec2>,
): boolean => {
  const r = carRadius(model),
    circles = carCircles(model, pose.angle).map((o) => ({ x: pose.x + o.x, y: pose.y + o.y }))
  return (
    vehicles.every((v) => circles.every((c) => offBody(v.model, v.pose, c.x, c.y) >= r)) &&
    bodies.every((b) => offBody(model, pose, b.x, b.y) >= ROOM)
  )
}

/**
 * Every half second, keeps the parked cars round the player: each spot `PARKING.fill` m away (out of view) that the hash gives a
 * car and no car holds gets it, unless a vehicle, a person or an animal stands there; a car still as it was parked goes beyond
 * `PARKING.despawn` m. A stolen, moved or damaged car stays where it is, as the Carabinieri's do; a wreck goes once out of view,
 * as `Populate` takes every other, and its spot gets no car again (`Parking.wrecked`). No more spawn while `PARKED` vehicles that
 * are not traffic stand. The step the player jumps (`Jump`) it runs too, and out of view is out of the view they jumped from:
 * the spots near where they land fill at once, unless they were in view before it, as setup fills those round the start.
 */
export const PopulateParked = Game.System(
  "Lunigiana/PopulateParked",
  {
    queries: {
      player: Game.Query({ selection: { pose: Game.Query.read(Pose) }, with: [Player] }),
      parked: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          parked: Game.Query.read(Parked),
          damage: Game.Query.read(Damage),
        },
      }),
      vehicles: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          vehicle: Game.Query.read(Vehicle),
          traffic: Game.Query.optional(Traffic),
        },
      }),
      bodies: Game.Query({ selection: { pose: Game.Query.read(Pose) }, without: [Vehicle] }),
    },
    resources: {
      parking: Game.System.writeResource(Parking),
      time: Game.System.thisTick(Game.System.readResource(Time)),
    },
    events: { jumps: Game.System.thisTick(Game.System.readEvent(Jump)) },
    commands: Game.System.commands(
      Game.System.spawns(Vehicle, Pose, PrevPose, Motion, CarInput, Parked),
      Game.System.despawns(Parked),
    ),
  },
  ({ queries, resources, events, commands }) => {
    // A jump this step: where the player stood before the first, the last place they were seen.
    const jumped = events.jumps.all()[0]
    if (jumped === undefined && !Clock.every(resources.time.get(), PERIOD)) return
    const found = queries.player.singleOptional()
    if (!found.ok || found.value === undefined) return
    const at = found.value.data.pose.get()
    const far = (p: Vec2.Vec2, range: number, from: Vec2.Vec2 = at) =>
      Vec2.distanceSquared(p, from) > range * range

    const { seed, wrecked } = resources.parking.get()
    // The spots a car holds, and those whose wreck has gone: neither gets a car.
    const held = new Set(wrecked),
      burnt: Array<number> = []
    let gone = 0
    for (const { entity, data } of queries.parked.each()) {
      const { spot } = data.parked.get(),
        pose = data.pose.get(),
        damage = data.damage.get()
      if (pristine(spot, pose, damage) && far(pose, PARKING.despawn)) {
        commands.despawn(entity)
        gone++
        continue
      }
      held.add(spot)
      if (destroyed(damage.amount) && far(pose, VIEW_REACH)) {
        commands.despawn(entity)
        burnt.push(spot)
        gone++
      }
    }
    if (burnt.length > 0) resources.parking.set({ seed, wrecked: [...wrecked, ...burnt] })
    const vehicles: Array<Standing> = [],
      bodies = queries.bodies.each().map(({ data }) => data.pose.get())
    let standing = -gone
    for (const { data } of queries.vehicles.each()) {
      vehicles.push({ model: data.vehicle.get().model, pose: data.pose.get() })
      if (!data.traffic.present) standing++
    }
    for (const index of spotsWithin(at, PARKING.fill[1])) {
      if (standing >= PARKED) break
      const spot = MAP.spawns.parked[index]!
      // Out of view of where the player stands, or after a jump, of where they stood before it.
      if (held.has(index) || !far(spot, PARKING.fill[0], jumped ?? at)) continue
      const drawn = carOn(seed, index)
      if (drawn === undefined) continue
      // The room is the car's that parks: a Panda in a 500's place is 0.15 m longer.
      const car = asParked(index, drawn),
        pose = { x: spot.x, y: spot.y, angle: spot.angle }
      if (!roomOn(car.model, pose, vehicles, bodies)) continue
      commands.spawn(parkedOn(index, car))
      vehicles.push({ model: car.model, pose })
      standing++
    }
  },
)
