/**
 * The player's gun in hand (`HandleGuns`, handle-guns.ts, puts it there): where it points, how wide
 * and whether it fires (`Shoot`).
 *
 * @module guns
 */
import { Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { wrapAngle } from "../body.ts"
import { inHand, withSlot } from "../carried.ts"
import { type Aim, gunOf } from "../controls.ts"
import { crosshairAt } from "../crosshair.ts"
import { GUN_CLASSES, GUNS, LONG_AGO } from "../guns.ts"
import {
  Aiming,
  Breaches,
  CombatMove,
  Fighter,
  Footing,
  FULL_HEALTH,
  Game,
  GunRng,
  Guns,
  Input,
  Motion,
  Player,
  Pose,
  Rocket,
  Shot,
  STEP,
  Time,
} from "../schema.ts"
import { flight, MUZZLE, type Ray } from "../shots.ts"
import { cooled, heated, raiseStep, scattered, shotSteps, spreadOf, swung } from "../spread.ts"
import { WALK_SPEED } from "../tuning.ts"
import { hittableQueries, hittables } from "./hittables.ts"

/** A pull of the trigger this many steps early still fires (0.15 s). */
const EARLY = Math.round(0.15 * STEP.hz)
/** A trigger held at the touch stick's edge fires a gun of one shot a press at this share of its rate. */
const HELD_RATE = 0.7
/** How far past a gun's range a body's middle may lie with its side still in it, m: half the longest train's car, and more. */
const LONGEST = 20

/**
 * Works the gun in hand for one step: raises it while the player holds it up, finds the crosshair among the bodies round them,
 * closes the spread and opens it again with a hit taken or a fast swing (spread.ts), and fires when the trigger is pulled (or,
 * for an automatic gun, held down), a round is in and the gun is ready: one bullet, or a shotgun's pellets, toward the crosshair,
 * each scattered sideways inside the spread from the guns' own random stream, told by a `Shot` with where they ended; a launcher
 * sends a `Rocket` on its way instead, which `FlyRockets` flies. A shot
 * stops a reload that loads shell by shell; a gun that fires only at a walk keeps silent at a run.
 */
export const Shoot = Game.System(
  "Lunigiana/Shoot",
  {
    queries: {
      player: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          footing: Game.Query.read(Footing),
          motion: Game.Query.read(Motion),
          guns: Game.Query.write(Guns),
          aiming: Game.Query.write(Aiming),
          fighter: Game.Query.optional(Fighter),
          move: Game.Query.optional(CombatMove),
        },
        with: [Player],
      }),
      ...hittableQueries(),
    },
    resources: {
      input: Game.System.readResource(Input),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      rng: Game.System.writeResource(GunRng),
      breaches: Game.System.readResource(Breaches),
    },
    events: { shots: Game.System.writeEvent(Shot) },
    commands: Game.System.commands(Game.System.spawns(Rocket)),
  },
  ({ queries, resources, events, commands }) => {
    const found = queries.player.singleOptional()
    if (!found.ok || found.value === undefined) return
    const { entity, data } = found.value,
      { step } = resources.time.get(),
      input = resources.input.get(),
      breaches = resources.breaches.get(),
      trigger = gunOf(input),
      guns = data.guns.get()
    const { gun, rounds } = inHand(guns),
      { range, pellets, auto, shells, class: gunClass } = GUNS[gun],
      was = data.aiming.get(),
      me = data.pose.get(),
      { z } = data.footing.get()

    const bodies = hittables(queries, (at) => Vec2.distance(at, me) < range + LONGEST)

    // While the pad's stick picks on the wheel, and until it may aim again, the gun points where it did.
    const aim: Aim =
        guns.lock && input.aim.by === "stick"
          ? { ...input.aim, x: Ops.cos(guns.lock.toward), y: Ops.sin(guns.lock.toward) }
          : input.aim,
      at = crosshairAt(me, z, aim, range, bodies, breaches),
      toward = Ops.atan2(at.y - me.y, at.x - me.x),
      swing = swung(was.swing, was.toward === null ? 0 : wrapAngle(toward - was.toward))
    const raised = Math.max(0, Math.min(1, was.raised + (trigger.raised ? 1 : -1) * raiseStep(gun)))
    const move = data.move.value(),
      heat = cooled(gun, was.heat, {
        sinceShot: step - guns.shot,
        // The last step's: a bullet's own stagger comes after this system.
        hit: move?._tag === "stagger" && move.since === step - 1,
        swing,
      })
    const aiming = {
      ...was,
      ...at,
      toward,
      swing,
      raised,
      holds: trigger.raised,
      heat,
      pull: trigger.pulled ? step : was.pull,
    }

    const { vx, vy } = data.motion.get(),
      speed = Ops.hypot(vx, vy),
      gap = shotSteps(gun, rounds),
      due = (share = 1) => step >= guns.shot + Math.ceil(gap / share)
    const wants =
      step - aiming.pull <= EARLY || (auto && trigger.down)
        ? due()
        : !auto && trigger.held && due(HELD_RATE)
    const loading = was.reload > 0 && !(shells && rounds > 0)
    // A walk's own speed wobbles a little on a slope.
    const runs = GUN_CLASSES[gunClass].walks && speed > WALK_SPEED * 1.05
    if (!wants || rounds === 0 || loading || runs) {
      data.aiming.set(aiming)
      return
    }
    const spread = spreadOf(gun, {
        raised,
        heat,
        speed,
        health: data.fighter.value()?.health ?? FULL_HEALTH,
      }),
      away = Vec2.distance(at, me)
    const climb = (at.z - z - MUZZLE) / away,
      way = () => scattered(Random.draw(resources.rng), toward, spread)
    let rays: ReadonlyArray<Ray>
    if (GUN_CLASSES[gunClass].launches) {
      const { x, y } = me,
        round = { x, y, z, angle: way(), climb, range: away, flown: 0, aim: { x: at.x, y: at.y } }
      commands.spawn(Game.Command.spawn([Rocket, round]))
      rays = [{ x: at.x, y: at.y, z: at.z }]
    } else
      rays = Array.from({ length: pellets }, () =>
        flight(
          {
            x: me.x,
            y: me.y,
            z,
            angle: way(),
            climb,
            range,
            aim: at,
            pierces: GUN_CLASSES[gunClass].pierces,
          },
          bodies,
          breaches,
        ),
      )
    events.shots.emit({
      gun,
      shooter: entity.id,
      x: me.x,
      y: me.y,
      z: z + MUZZLE,
      rays,
      step,
    })
    data.guns.set({
      ...guns,
      slots: withSlot(guns.slots, guns.held, { gun, rounds: rounds - 1 }),
      shot: step,
    })
    data.aiming.set({ ...aiming, heat: heated(gun, heat), pull: LONG_AGO, reload: 0 })
  },
)
