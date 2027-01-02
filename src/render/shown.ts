/**
 * The player as drawn, in the one form the view keeps in sight (`SeeThrough`,
 * render/see-through-host), from the node that draws them.
 *
 * @module render/shown
 */
import { TRAINS } from "../sim/rail/models.ts"
import { VEHICLES } from "../sim/vehicles.ts"
import type { VehicleNode } from "./actors.ts"
import type { PersonNode } from "./people.ts"
import type { TrainNode } from "./train.ts"

/** How tall a lying person is drawn for the sight lines, m. */
const LYING = 0.5
/** How far a person, arms and gun included, and a train's cab reach from their middle, m. */
const FIGURE = 1.2
const CAB = 10

/** The player as drawn: where they stand (three space, `feet` their y), how tall they are, and how far from their middle they reach on the plan, m. */
export interface Shown {
  readonly x: number
  readonly feet: number
  readonly z: number
  readonly height: number
  readonly reach: number
  /** Whether they drive a train. */
  readonly rail?: boolean
}

/** A person: their figure, standing on its feet or lying. */
export const shownPerson = ({ position: at, lying, height }: PersonNode): Shown => ({
  x: at.x,
  feet: at.y,
  z: at.z,
  height: lying ? LYING : height,
  reach: FIGURE,
})

/** The driver of a car: the car, its ground `cg` under the node. */
export const shownVehicle = ({ position: at, model }: VehicleNode): Shown => {
  const { cg, height, length } = VEHICLES[model]
  return { x: at.x, feet: at.y - cg, z: at.z, height, reach: length / 2 }
}

/** The driver of a train: its leading cab at their place, on the rail head. */
export const shownTrain = (train: TrainNode): Shown => {
  const { door, height } = TRAINS[train.model],
    cab = train.behindNose(door)
  return { x: cab.x, feet: cab.z, z: -cab.y, height, reach: CAB, rail: true }
}
