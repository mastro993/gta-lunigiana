/**
 * What the parked spots' `level` bits mean and which two spots are the Carabinieri's: pure
 * functions of the spots, so the build's parked bake (`bakeParked`, src/sim/parking.ts), the game
 * and the upgrader of an older build's map (src/tools/map-upgrade.ts) all choose alike.
 *
 * @module map/parked-spots
 */
import { Vec2 } from "@typeonce/ritmo-math"

import { PARKABLE_CLASSES, type ParkableClass, VEHICLES } from "../vehicles.ts"
import type { ParkedSpot } from "./index.ts"

/** The `level` bit of parkable class `cls`: the one its place in `PARKABLE_CLASSES` names. */
export const levelBit = (cls: ParkableClass): number => 1 << PARKABLE_CLASSES.indexOf(cls)

/** Whether lane class `cls`'s model stands level enough on `spot` to park there (the build baked a bit per parkable class). */
export const standsLevel = (spot: Pick<ParkedSpot, "level">, cls: ParkableClass): boolean =>
  (spot.level & levelBit(cls)) !== 0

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
        .flatMap((s, i) =>
          standsLevel(s, VEHICLES.panda.laneClass) && standsLevel(s, VEHICLES.carabinieri.laneClass)
            ? [i]
            : [],
        )
        .sort(
          (a, b) =>
            Vec2.distanceSquared(spots[a]!, police) - Vec2.distanceSquared(spots[b]!, police),
        )
        .slice(0, CARABINIERI_SPOTS)
