/**
 * How vehicles stand on the map's parked spots: settled on their wheels where the ground is level
 * enough, and where a truck fits. It reads the terrain and the walls at the spot, so the build bakes
 * which parkable lane classes stand level and whether a truck fits into the spots for the whole map
 * (`bakeParked`, `MAP.spawns.parked`) and the Carabinieri's two spots with their rests
 * (`bakeCarabinieri`, `MAP.spawns.carabinieri`); `population/parked.ts` works any other parked
 * car's rest out where it parks it, near the player (`restOn`, which the bake goes through too);
 * `bake.map-test.ts` checks the baked ones are current (`bake.test.ts` those by Monzone).
 *
 * @module parking
 */
import { Ops } from "@typeonce/ritmo-math"

import { carClear } from "./body.ts"
import { settle, uprightness, wheelsAt } from "./chassis.ts"
import {
  byTile,
  type CarabinieriSpot,
  MAP,
  type ParkedSpot,
  type Rest,
  type Spawn,
} from "./map/index.ts"
import { levelBit, pickCarabinieri } from "./map/parked-spots.ts"
import {
  LANE_CLASS_SPECS,
  PARKABLE_CLASSES,
  type ParkableClass,
  VEHICLES,
  type VehicleModel,
} from "./vehicles.ts"

/**
 * A vehicle that would stand tilted more than this (rad, 15°) on a spot is not parked there: the 4 m terrain puts some verges on a
 * bank. A spot too steep for a Panda is skipped; one too steep for the Ape or the truck the dice gave it gets a Panda instead.
 */
const TILT_LIMIT = 0.26

/** `model`'s rest on `spot` (settled on its springs, as the build baked it), or undefined where it would stand tilted past `TILT_LIMIT`. Reads the ground at the spot. */
export const restOn = (model: VehicleModel, { x, y, angle }: Spawn): Rest | undefined => {
  const chassis = settle(model, { x, y, angle })
  return uprightness(chassis) > Ops.cos(TILT_LIMIT)
    ? [chassis.z, chassis.pitch, chassis.roll]
    : undefined
}

/**
 * Whether `model` at `rest` on `spot` clears the walls traffic keeps to, on the level its wheels stand at there: a model longer
 * than the 3.7 m box the build laid the spots clear for (the truck, the van) can reach a wall. Reads the walls at the spot.
 */
export const clearsOn = (model: VehicleModel, spot: Spawn, [z]: Rest): boolean =>
  carClear(model, spot, wheelsAt(VEHICLES[model], { z }))

/** The model a truck's spot is marked for (`truck`): the truck class's. */
const TRUCK = LANE_CLASS_SPECS.truck.model

/** Parked spot `{ x, y, angle }` with the parkable classes whose model stands upright enough (`level`), and whether a truck fits (clear of the walls, and upright enough). */
const parkedAt = ({ x, y, angle }: Spawn): ParkedSpot => {
  const spot: Spawn = { x, y, angle }
  const rest: Partial<Record<ParkableClass, Rest>> = {}
  let level = 0
  for (const cls of PARKABLE_CLASSES) {
    const found = restOn(LANE_CLASS_SPECS[cls].model, spot)
    if (found === undefined) continue
    rest[cls] = found
    level |= levelBit(cls)
  }
  return {
    ...spot,
    level,
    ...(rest.truck !== undefined && clearsOn(TRUCK, spot, rest.truck)
      ? { truck: true as const }
      : {}),
  }
}

/** The parked spots (the map's every one unless given), each as `parkedAt` stands it, worked out tile by tile (`byTile`). */
export const bakeParked = (spots: ReadonlyArray<Spawn> = MAP.spawns.parked): Array<ParkedSpot> => {
  const out: Array<ParkedSpot> = Array.from({ length: spots.length })
  for (const k of byTile(spots.length, (k) => spots[k]!)) out[k] = parkedAt(spots[k]!)
  return out
}

/** The Carabinieri's two spots among `spots` (`pickCarabinieri`, nearest `police`), each with the rest of their car, which its ground at the station gives. */
export const bakeCarabinieri = (
  spots: ReadonlyArray<ParkedSpot>,
  police: { readonly x: number; readonly y: number } | undefined,
): Array<CarabinieriSpot> =>
  pickCarabinieri(spots, police).map((spot) => ({
    spot,
    rest: restOn("carabinieri", spots[spot]!)!,
  }))
