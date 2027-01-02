import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { walkBy } from "../body.ts"
import { LONG_AGO } from "../guns.ts"
import { meleeVelocity } from "../melee.ts"
import {
  Aiming,
  CombatMove,
  Down,
  Driving,
  Footing,
  Game,
  Guns,
  Input,
  InWater,
  Motion,
  Person,
  Player,
  Pose,
  Rivers,
  Time,
  View,
  Breaches,
} from "../schema.ts"
import { FACES_SHOT } from "../spread.ts"
import { AIM_SPEED, PERSON_RADIUS, SPRINT_SPEED, WALK_SPEED } from "../tuning.ts"
import { screenAxes } from "../view.ts"
import { FLOW, specificDischarge } from "../water/flow.ts"
import { waterUnder } from "../water/rivers.ts"
import { HARD_STROKE, STROKE, waterVelocity } from "../water/swim.ts"
import { personBuild } from "./water.ts"

/** On-foot acceleration toward the wanted velocity, m/s². */
const FOOT_ACCEL = 30
/** Deceleration of a knocked-down person sliding on the ground, m/s². */
const SLIDE_DECEL = 10

/** A knocked-down body's velocity after one step of ground friction. */
export const slide = (velocity: Vec2.Vec2, dt: number): Vec2.Vec2 =>
  Vec2.moveToward(velocity, Vec2.zero, SLIDE_DECEL * dt)

/**
 * The player on foot: `move` walks along the screen axes of the turned view (up = screen-up), in any
 * direction and as fast as it is pushed, sprint held runs, the body faces the way it points. Holding
 * a gun up it faces the crosshair and steps any way at `AIM_SPEED`, and for half a second after a shot from
 * the hip it faces it at full speed. Knocked down, it only slides. In the water it wades, slower the deeper it is, or swims with the current
 * (sprint held, a hard crawl); knocked down there, the current takes it.
 */
export const PlayerFoot = Game.System(
  "Lunigiana/PlayerFoot",
  {
    queries: {
      player: Game.Query({
        selection: {
          pose: Game.Query.write(Pose),
          motion: Game.Query.write(Motion),
          down: Game.Query.optional(Down),
          look: Game.Query.read(Person),
          wet: Game.Query.optional(InWater),
          footing: Game.Query.read(Footing),
          combat: Game.Query.optional(CombatMove),
          aiming: Game.Query.optional(Aiming),
          guns: Game.Query.optional(Guns),
        },
        with: [Player],
        without: [Driving],
      }),
    },
    resources: {
      input: Game.System.readResource(Input),
      view: Game.System.readResource(View),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      rivers: Game.System.readResource(Rivers),
      breaches: Game.System.readResource(Breaches),
    },
  },
  ({ queries, resources }) => {
    const { dt, step } = resources.time.get()
    const {
      actions,
      vectors: { move },
    } = resources.input.get()
    const { up, right } = screenAxes(resources.view.get().turns)
    for (const { data } of queries.player.each()) {
      const pose = data.pose.get()
      const motion = data.motion.get()
      const current = { x: motion.vx, y: motion.vy }
      const combat = data.combat.value(),
        forced = meleeVelocity(combat, current, dt)
      const wish =
        data.down.present || forced !== undefined
          ? Vec2.zero
          : Vec2.clampLength(
              // The screen's y grows down. From 0, so that standing still is 0, not the −0 a save would lose.
              {
                x: 0 + right.x * move.x - up.x * move.y,
                y: 0 + right.y * move.x - up.y * move.y,
              },
              1,
            )
      const wet = data.wet.value(),
        water =
          wet === undefined
            ? undefined
            : waterUnder(pose.x, pose.y, specificDischarge(resources.rivers.get(), FLOW))
      const aiming = data.aiming.value(),
        shot = data.guns.value()?.shot ?? LONG_AGO
      const wanted = Vec2.scale(
        wish,
        combat?._tag === "guard"
          ? WALK_SPEED * 0.55
          : aiming?.holds === true
            ? AIM_SPEED
            : actions.sprint.held
              ? SPRINT_SPEED
              : WALK_SPEED,
      )
      let velocity: Vec2.Vec2
      if (wet !== undefined && water !== undefined) {
        const look = data.look.get(),
          down = data.down.present
        velocity = waterVelocity(
          current,
          wanted,
          water,
          personBuild(look.height),
          wet.swimming || down,
          down ? 0 : STROKE[look.age] * (actions.sprint.held ? HARD_STROKE : 1) * Vec2.length(wish),
          FOOT_ACCEL,
          dt,
        )
      } else
        velocity = data.down.present
          ? slide(current, dt)
          : (forced ?? Vec2.moveToward(current, wanted, FOOT_ACCEL * dt))
      const moved = walkBy(
        pose,
        Vec2.scale(velocity, dt),
        PERSON_RADIUS,
        data.footing.get().z,
        resources.breaches.get(),
      )
      // Velocity is what actually happened, so walls stop it instead of storing it up.
      const real =
        dt > 0
          ? { x: (moved.position.x - pose.x) / dt, y: (moved.position.y - pose.y) / dt }
          : velocity
      const kept = Vec2.lengthSquared(real) < Vec2.lengthSquared(velocity) ? real : velocity
      const facing =
        aiming !== undefined && (aiming.holds || step - shot < FACES_SHOT)
          ? Ops.atan2(aiming.y - pose.y, aiming.x - pose.x)
          : wish.x !== 0 || wish.y !== 0
            ? Ops.atan2(wish.y, wish.x)
            : pose.angle
      data.pose.set({ x: moved.position.x, y: moved.position.y, angle: facing })
      data.motion.set({ vx: kept.x, vy: kept.y, spin: 0 })
    }
  },
)
