/**
 * What a bullet or a rocket may meet among the living and the vehicles round a shooter: no child, whom every bullet passes by.
 *
 * @module systems/hittables
 */
import type { Descriptor } from "@typeonce/ritmo"
import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { wheelsAt } from "../chassis.ts"
import { FAUNA } from "../fauna.ts"
import { trainCars } from "../rail/bodies.ts"
import { TRAINS } from "../rail/models.ts"
import {
  Animal,
  Chassis,
  Down,
  Driving,
  Footing,
  Game,
  Motion,
  Person,
  Player,
  Pose,
  Train,
  TrainMotion,
  Vehicle,
} from "../schema.ts"
import type { Hittable } from "../shots.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { VEHICLES } from "../vehicles.ts"

/** A vehicle slower than this stands still: someone beside it fires over it, m/s. */
const STILL = 0.5

/** The queries `hittables` reads, which a system that asks it declares. */
export const hittableQueries = () => ({
  people: Game.Query({
    selection: {
      pose: Game.Query.read(Pose),
      footing: Game.Query.read(Footing),
      look: Game.Query.read(Person),
    },
    without: [Player, Down, Driving],
  }),
  animals: Game.Query({
    selection: {
      pose: Game.Query.read(Pose),
      footing: Game.Query.read(Footing),
      animal: Game.Query.read(Animal),
    },
    without: [Down],
  }),
  vehicles: Game.Query({
    selection: {
      pose: Game.Query.read(Pose),
      motion: Game.Query.read(Motion),
      vehicle: Game.Query.read(Vehicle),
      chassis: Game.Query.read(Chassis),
    },
  }),
  trains: Game.Query({
    selection: { motion: Game.Query.read(TrainMotion), train: Game.Query.read(Train) },
  }),
})

/** What a query of `hittableQueries` gives: each entity with its components to read. */
interface Rows<D> {
  readonly each: () => Iterable<{
    readonly entity: { readonly id: number }
    readonly data: { readonly [K in keyof D]: { readonly get: () => D[K] } }
  }>
}
type Value<C extends Descriptor.Descriptor.Any> = Descriptor.Descriptor.Value<C>
/** The queries' results. */
interface HittableRows {
  readonly people: Rows<{
    pose: Value<typeof Pose>
    footing: Value<typeof Footing>
    look: Value<typeof Person>
  }>
  readonly animals: Rows<{
    pose: Value<typeof Pose>
    footing: Value<typeof Footing>
    animal: Value<typeof Animal>
  }>
  readonly vehicles: Rows<{
    pose: Value<typeof Pose>
    motion: Value<typeof Motion>
    vehicle: Value<typeof Vehicle>
    chassis: Value<typeof Chassis>
  }>
  readonly trains: Rows<{ motion: Value<typeof TrainMotion>; train: Value<typeof Train> }>
}

/** The bodies of `queries` that `near` takes, as `flight` reads them. */
export const hittables = (
  queries: HittableRows,
  near: (at: Vec2.Vec2) => boolean,
): ReadonlyArray<Hittable> => {
  const bodies: Array<Hittable> = []
  const point = ({ x, y }: Vec2.Vec2) => ({ ax: x, ay: y, bx: x, by: y })
  for (const { entity, data } of queries.people.each()) {
    const pose = data.pose.get(),
      { age, height } = data.look.get()
    if (age === "kid" || !near(pose)) continue
    bodies.push({
      id: entity.id,
      kind: "person",
      axis: point(pose),
      r: PERSON_RADIUS,
      z: data.footing.get().z,
      height,
      still: false,
    })
  }
  for (const { entity, data } of queries.animals.each()) {
    const pose = data.pose.get(),
      { species, size } = data.animal.get()
    if (!near(pose)) continue
    bodies.push({
      id: entity.id,
      kind: "animal",
      axis: point(pose),
      r: FAUNA[species].radius * size,
      z: data.footing.get().z,
      height: FAUNA[species].height * size,
      still: false,
    })
  }
  for (const { entity, data } of queries.vehicles.each()) {
    const pose = data.pose.get()
    if (!near(pose)) continue
    const spec = VEHICLES[data.vehicle.get().model],
      { vx, vy } = data.motion.get(),
      r = spec.width / 2,
      dx = Ops.cos(pose.angle) * (spec.length / 2 - r),
      dy = Ops.sin(pose.angle) * (spec.length / 2 - r)
    bodies.push({
      id: entity.id,
      kind: "vehicle",
      axis: { ax: pose.x - dx, ay: pose.y - dy, bx: pose.x + dx, by: pose.y + dy },
      r,
      z: wheelsAt(spec, data.chassis.get()),
      height: spec.height,
      still: Ops.hypot(vx, vy) < STILL,
    })
  }
  const trains = Array.from(queries.trains.each(), ({ entity, data }) => ({
    id: entity.id,
    motion: data.motion.get(),
    model: data.train.get().model,
  }))
  for (const car of trainCars(trains))
    if (near(car))
      bodies.push({
        id: car.train,
        kind: "train",
        axis: car,
        r: car.r,
        z: car.z,
        height: TRAINS[car.model].height,
        still: false,
      })
  return bodies
}
