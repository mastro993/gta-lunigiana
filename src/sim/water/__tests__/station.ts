// The fixtures channel.test.ts and channel.long-test.ts share: Monzone station and the track near it.
import { Ops } from "@typeonce/ritmo-math"

import { MAP } from "../../map/index.ts"

/** Monzone station. */
export const STATION = { x: -493.8, y: 436.9 }

/** The track with a point within 4 km of Monzone station; channel.map-test.ts checks all of the map's. */
export const HERE = MAP.rail.filter(({ pts }) =>
  pts.some((_, k) => k % 2 === 0 && Ops.hypot(pts[k]! - STATION.x, pts[k + 1]! - STATION.y) < 4000),
)
