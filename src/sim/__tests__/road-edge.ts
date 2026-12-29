// The road's edge physics.test.ts and physics.long-test.ts drive vehicles off (issue #298): a road
// at 100 m that ends in a sheer drop to the ground beside it.
import type { Ground } from "../dynamics.ts"
import { DEFAULT_HANDLING } from "../handling.ts"
import { drive, forward } from "../testing.ts"
import type { VehicleModel } from "../vehicles.ts"

/** Where the road ends, m east of where the vehicle starts. */
const EDGE = 6

/**
 * How far `model` gets under its own power, m, once it has rolled square off an edge `height` m high
 * at `speed` m/s and come to rest (or 10 s after it set out): full throttle `first` way (1 forward,
 * −1 in reverse) for 3 s, then 3 s the other way, under the handling new players drive.
 */
export const awayFrom = (
  model: VehicleModel,
  height: number,
  speed: number,
  first: 1 | -1,
): number => {
  const ground: Ground = (x) => (x < EDGE ? 100 : 100 - height)
  let left: number | undefined,
    from = 0,
    away = 0
  drive(
    model,
    60 * 16,
    (frame, s) => {
      if (left === undefined) {
        const still = s.pose.x > EDGE - 2 && frame > 180 && Math.abs(forward(s)) < 0.03
        if (still || frame === 60 * 10) [left, from] = [frame, s.pose.x]
      } else away = Math.max(away, Math.abs(s.pose.x - from))
      const since = left === undefined ? -1 : frame - left
      const throttle =
        since < 0 ? (forward(s) < speed ? 0.6 : 0) : since < 180 ? first : since < 360 ? -first : 0
      return { throttle, steer: 0, handbrake: false }
    },
    { ground, handling: DEFAULT_HANDLING },
  )
  return away
}
