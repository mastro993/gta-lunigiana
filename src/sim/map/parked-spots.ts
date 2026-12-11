/**
 * What the parked spots' `level` bits mean and which two spots are the Carabinieri's: pure
 * functions of the spots, so the build's parked bake (`bakeParked`, src/sim/parking.ts), the game
 * and the upgrader of an older build's map (src/tools/map-upgrade.ts) all choose alike.
 *
 * @module map/parked-spots
 */
import { Vec2 } from "@typeonce/ritmo-math"

import { VEHICLE_MODELS, type VehicleModel } from "../vehicles.ts"
import type { ParkedSpot } from "./index.ts"

/** The `level` bit of `model`: the one its place in `VEHICLE_MODELS` names. */
export const levelBit = (model: VehicleModel): number => 1 << VEHICLE_MODELS.indexOf(model)

/** Whether `model` stands level enough on `spot` to park there (the build baked a bit per model). */
export const standsLevel = (spot: Pick<ParkedSpot, "level">, model: VehicleModel): boolean =>
  (spot.level & levelBit(model)) !== 0

/** How many spots are the Carabinieri's. */
const CARABINIERI_SPOTS = 2

/**
 * The indices of the two spots nearest `police`, the Carabinieri station, where both a Panda and a
 * Carabinieri car stand level: their cars' spots, never a civilian's. None without a station.
 */
export const pickCarabinieri = (
  spots: ReadonlyArray<Pick<ParkedSpot, "x" | "y" | "level">>,
  police: Vec2.Vec2 | undefined,
): Array<number> =>
  police === undefined
    ? []
    : spots
        .flatMap((s, i) => (standsLevel(s, "panda") && standsLevel(s, "carabinieri") ? [i] : []))
        .sort(
          (a, b) =>
            Vec2.distanceSquared(spots[a]!, police) - Vec2.distanceSquared(spots[b]!, police),
        )
        .slice(0, CARABINIERI_SPOTS)
