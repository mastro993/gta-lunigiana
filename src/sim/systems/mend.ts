import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { carCircles, carRadius } from "../body.ts"
import { type Breach, MENDS_BEYOND } from "../breaches.ts"
import { TRUNK } from "../map/index.ts"
import { Breaches, Game, Pose, type PoseValue, Vehicle } from "../schema.ts"
import type { VehicleModel } from "../vehicles.ts"
import { playerPose } from "./reach.ts"

/** Whether a vehicle of `model` at `pose` reaches into `breach`, or stands where a trunk stood that is down in it. */
const standsIn = (breach: Breach, model: VehicleModel, pose: PoseValue): boolean => {
  const circles = carCircles(model, pose.angle),
    within = (x: number, y: number, r: number) =>
      circles.some((c) => Ops.hypot(pose.x + c.x - x, pose.y + c.y - y) < r + carRadius(model))
  return (
    within(breach.x, breach.y, breach.r) ||
    (breach.trees?.some(({ x, y }) => within(x, y, TRUNK)) ?? false)
  )
}

/**
 * Mends the fences and hedges broken farther than `MENDS_BEYOND` from the player: they stand whole when
 * the player is back. A vehicle left in a breach keeps it open: whole again, the fence, or the trunk, would hold it for good.
 */
export const Mend = Game.System(
  "Lunigiana/Mend",
  {
    queries: {
      player: playerPose(),
      vehicles: Game.Query({
        selection: { pose: Game.Query.read(Pose), vehicle: Game.Query.read(Vehicle) },
      }),
    },
    resources: { breaches: Game.System.writeResource(Breaches) },
  },
  ({ queries, resources }) => {
    const player = queries.player.each()[0]?.data.pose.get(),
      breaches = resources.breaches.get()
    if (player === undefined || breaches.length === 0) return
    const kept = breaches.filter(
      (b) =>
        Vec2.distance(b, player) <= MENDS_BEYOND ||
        queries.vehicles
          .each()
          .some(({ data }) => standsIn(b, data.vehicle.get().model, data.pose.get())),
    )
    if (kept.length < breaches.length) resources.breaches.set(kept)
  },
)
