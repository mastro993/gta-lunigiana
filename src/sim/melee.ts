import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { wayClear } from "./body.ts"
import type { Breach } from "./breaches.ts"
import type { CombatMoveValue, PoseValue, Strike } from "./schema.ts"

/** Strike timing in fixed steps, centre-to-centre reach in metres, damage, and knockback in m/s. */
export const STRIKES = {
  left: { windup: 9, recovery: 20, reach: 1.13, damage: 18, push: 1.9, stagger: 15 },
  right: { windup: 11, recovery: 21, reach: 1.18, damage: 21, push: 2.2, stagger: 17 },
  heavy: { windup: 18, recovery: 31, reach: 1.31, damage: 36, push: 3.1, stagger: 24 },
  kick: { windup: 14, recovery: 25, reach: 1.4, damage: 24, push: 2.6, stagger: 20 },
} as const satisfies Record<
  Strike,
  {
    readonly windup: number
    readonly recovery: number
    readonly reach: number
    readonly damage: number
    readonly push: number
    readonly stagger: number
  }
>

/** A combatant's pose and the level they stand on. */
export interface Combatant {
  readonly at: PoseValue
  readonly z: number
}

/** Whether a fighter faces a target inside a cone (the centre line always lies inside). */
export const faces = (at: PoseValue, target: PoseValue, cosine: number): boolean => {
  const dx = target.x - at.x,
    dy = target.y - at.y
  return dx * Ops.cos(at.angle) + dy * Ops.sin(at.angle) >= cosine * Ops.hypot(dx, dy)
}

/** Melee never crosses a walk wall or bridges a gap between levels. */
export const canReach = (
  a: Combatant,
  b: Combatant,
  reach: number,
  breaches?: ReadonlyArray<Breach>,
): boolean =>
  Math.abs(a.z - b.z) <= 0.85 &&
  Vec2.distanceSquared(a.at, b.at) <= reach * reach &&
  wayClear(a.at, b.at, a.z, breaches) &&
  wayClear(b.at, a.at, b.z, breaches)

/** Motion driven by a committed action instead of the usual foot controller; guards can still move. */
export const meleeVelocity = (
  move: CombatMoveValue | undefined,
  velocity: Vec2.Vec2,
  dt: number,
): Vec2.Vec2 | undefined => {
  switch (move?._tag) {
    case "windup":
    case "recovery":
      return Vec2.moveToward(velocity, Vec2.zero, 35 * dt)
    case "dodge":
      return Vec2.moveToward(velocity, Vec2.zero, 9 * dt)
    case "stagger":
      return Vec2.moveToward(velocity, Vec2.zero, 9 * dt)
    case undefined:
    case "counter":
    case "fall":
    case "guard":
      return undefined
  }
}
