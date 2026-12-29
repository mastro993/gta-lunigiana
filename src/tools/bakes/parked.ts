import { MAP } from "../../sim/map/index.ts"
import { bakeCarabinieri, bakeParked } from "../../sim/parking.ts"
import { inOne } from "./run.ts"

/** How the vehicles stand on the parked spots, and the Carabinieri's cars. */
export const parked = inOne<"parked">(() => {
  const spots = bakeParked()
  return { parked: spots, carabinieri: bakeCarabinieri(spots, MAP.spawns.police) }
})
