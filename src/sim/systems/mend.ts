import { Vec2 } from "@typeonce/ritmo-math"

import { MENDS_BEYOND } from "../breaches.ts"
import { Breaches, Game } from "../schema.ts"
import { playerPose } from "./reach.ts"

/** Mends the fences and hedges broken farther than `MENDS_BEYOND` from the player: they stand whole when the player is back. */
export const Mend = Game.System(
  "Lunigiana/Mend",
  {
    queries: { player: playerPose() },
    resources: { breaches: Game.System.writeResource(Breaches) },
  },
  ({ queries, resources }) => {
    const player = queries.player.each()[0]?.data.pose.get(),
      breaches = resources.breaches.get()
    if (player === undefined || breaches.length === 0) return
    const kept = breaches.filter((b) => Vec2.distance(b, player) <= MENDS_BEYOND)
    if (kept.length < breaches.length) resources.breaches.set(kept)
  },
)
