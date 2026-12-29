import { bakeLanes, fitRun, type LaneFits } from "../../sim/lanes.ts"
import type { BakeRun } from "./run.ts"

/** The lanes AI traffic drives: by far the longest bake, so cut into runs of the traffic edges. */
export const lanes: BakeRun<"lanes", LaneFits> = {
  piece: (_, piece, of) => fitRun(piece, of),
  join: (fits) => ({ lanes: bakeLanes(fits) }),
}
