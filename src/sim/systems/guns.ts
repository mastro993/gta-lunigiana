/**
 * The player's gun in hand: what puts it there, loads it and takes it away (`HandleGuns`), then where
 * it points, how wide and whether it fires (`Shoot`).
 *
 * @module guns
 */
import { Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { wrapAngle } from "../body.ts"
import { wheelsAt } from "../chassis.ts"
import { gunOf, meleeOf } from "../controls.ts"
import { crosshairAt } from "../crosshair.ts"
import { FAUNA } from "../fauna.ts"
import { GUNS } from "../guns.ts"
import { trainCars } from "../rail/bodies.ts"
import { TRAINS } from "../rail/models.ts"
import {
  Aiming,
  type AimingValue,
  Animal,
  BodyDrag,
  Breaches,
  Chassis,
  CombatMove,
  Down,
  Driving,
  Fighter,
  Footing,
  FULL_HEALTH,
  Game,
  GunRng,
  Guns,
  Input,
  InWater,
  Motion,
  Person,
  Player,
  Pose,
  type PoseValue,
  Shot,
  STEP,
  Time,
  Train,
  TrainMotion,
  Vehicle,
} from "../schema.ts"
import { flight, type Hittable, MUZZLE } from "../shots.ts"
import {
  cooled,
  heated,
  raiseStep,
  reloadSteps,
  scattered,
  shotSteps,
  spreadOf,
} from "../spread.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { VEHICLES } from "../vehicles.ts"

/** A pull of the trigger this many steps early still fires (0.15 s). */
const EARLY = Math.round(0.15 * STEP.hz)
/** A trigger held at the touch stick's edge fires a gun of one shot a press at this share of its rate. */
const HELD_RATE = 0.7
/** A step long before any: of a shot never fired, a pull already answered. */
const LONG_AGO = -1_000_000
/** A vehicle slower than this stands still: someone beside it fires over it, m/s. */
const STILL = 0.5
/** How far past a gun's range a body's middle may lie with its side still in it, m: half the longest train's car, and more. */
const LONGEST = 20

/** A gun just drawn: down, cold, and pointing the way its owner at `me` faces until it is aimed. */
const drawnAt = (me: PoseValue): AimingValue => ({
  raised: 0,
  holds: false,
  heat: 0,
  shot: LONG_AGO,
  pull: LONG_AGO,
  reload: 0,
  x: me.x + Ops.cos(me.angle),
  y: me.y + Ops.sin(me.angle),
  z: 0,
  ground: 0,
  person: false,
})

/**
 * Draws the gun (its key, or the switch) or goes hands free (0, the switch, and a blow or a grab, which the same press then
 * gives), and loads it: a reload asked for, or begun by pulling the trigger on an empty magazine, moves rounds from the stock
 * when it ends. The gun is in hand (`Aiming`) only where it can be used: on foot and on one's feet, out of the water, dragging
 * nobody. Out of hand, its reload is lost.
 */
export const HandleGuns = Game.System(
  "Lunigiana/HandleGuns",
  {
    queries: {
      player: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          guns: Game.Query.write(Guns),
          aiming: Game.Query.optional(Aiming),
          down: Game.Query.optional(Down),
          driving: Game.Query.optional(Driving),
          wet: Game.Query.optional(InWater),
          drag: Game.Query.optional(BodyDrag),
        },
        with: [Player],
      }),
      hand: Game.Query({ selection: { aiming: Game.Query.write(Aiming) }, with: [Player] }),
    },
    resources: {
      input: Game.System.readResource(Input),
      time: Game.System.thisTick(Game.System.readResource(Time)),
    },
    commands: Game.System.commands(Game.System.inserts(Aiming), Game.System.removes(Aiming)),
  },
  ({ queries, resources, commands }) => {
    const { step } = resources.time.get(),
      input = resources.input.get()
    for (const { entity, data } of queries.player.each()) {
      const guns = data.guns.get()
      const blow = meleeOf(input, guns.drawn),
        { firstGun, handsFree, lastGun, grab } = input.actions
      const away =
        handsFree.pressed ||
        grab.pressed ||
        blow.punch ||
        blow.heavyPunch ||
        blow.guard ||
        data.drag.present
      const drawn = away ? false : lastGun.pressed ? !guns.drawn : guns.drawn || firstGun.pressed
      if (drawn !== guns.drawn) data.guns.set({ ...guns, drawn })
      const usable = drawn && !data.down.present && !data.driving.present && !data.wet.present
      if (usable !== data.aiming.present) {
        if (usable) commands.insert(entity, [Aiming, drawnAt(data.pose.get())])
        else commands.remove(entity, Aiming)
        continue
      }
      const hand = queries.hand.get(entity.id)
      if (!usable || !hand.ok) continue
      const aiming = hand.value.data.aiming.get(),
        { magazine } = GUNS[guns.gun]
      if (aiming.reload > 0) {
        if (step < aiming.reload) continue
        const loaded = Math.min(magazine - guns.rounds, guns.stock)
        data.guns.set({ ...guns, rounds: guns.rounds + loaded, stock: guns.stock - loaded })
        hand.value.data.aiming.set({ ...aiming, reload: 0 })
        continue
      }
      const { reload, pulled, held } = gunOf(input)
      if (
        guns.stock > 0 &&
        guns.rounds < magazine &&
        (reload || ((pulled || held) && guns.rounds === 0))
      )
        hand.value.data.aiming.set({ ...aiming, reload: step + reloadSteps(guns.gun) })
    }
  },
)

/**
 * Works the gun in hand for one step: raises it while the player holds it up, finds the crosshair among the bodies round them,
 * closes the spread and opens it again with a hit taken or a fast swing (spread.ts), and fires when the trigger is pulled, a
 * round is in and the gun is ready: one bullet toward the crosshair, scattered sideways inside the spread from the guns' own random
 * stream, told by a `Shot` with where it ended.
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
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          footing: Game.Query.read(Footing),
          look: Game.Query.read(Person),
        },
        without: [Player, Down, Driving],
      }),
      animals: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          footing: Game.Query.read(Footing),
          animal: Game.Query.read(Animal),
        },
        without: [Down],
      }),
      vehicles: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          vehicle: Game.Query.read(Vehicle),
          chassis: Game.Query.read(Chassis),
        },
      }),
      trains: Game.Query({
        selection: { motion: Game.Query.read(TrainMotion), train: Game.Query.read(Train) },
      }),
    },
    resources: {
      input: Game.System.readResource(Input),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      rng: Game.System.writeResource(GunRng),
      breaches: Game.System.readResource(Breaches),
    },
    events: { shots: Game.System.writeEvent(Shot) },
  },
  ({ queries, resources, events }) => {
    const found = queries.player.singleOptional()
    if (!found.ok || found.value === undefined) return
    const { entity, data } = found.value,
      { step } = resources.time.get(),
      input = resources.input.get(),
      breaches = resources.breaches.get(),
      trigger = gunOf(input),
      guns = data.guns.get(),
      { gun } = guns,
      { range } = GUNS[gun],
      was = data.aiming.get(),
      me = data.pose.get(),
      { z } = data.footing.get()

    /** What stands within the gun's range: no child, whom every bullet passes by. */
    const bodies: Array<Hittable> = []
    const near = ({ x, y }: Vec2.Vec2) => Vec2.distance({ x, y }, me) < range + LONGEST
    const point = ({ x, y }: Vec2.Vec2) => ({ ax: x, ay: y, bx: x, by: y })
    for (const { entity, data } of queries.people.each()) {
      const pose = data.pose.get(),
        { age, height } = data.look.get()
      if (age === "kid" || !near(pose)) continue
      bodies.push({
        id: entity.id,
        kind: "person",
        axis: point(pose),
        r: PERSON_RADIUS,
        z: data.footing.get().z,
        height,
        still: false,
      })
    }
    for (const { entity, data } of queries.animals.each()) {
      const pose = data.pose.get(),
        { species, size } = data.animal.get()
      if (!near(pose)) continue
      bodies.push({
        id: entity.id,
        kind: "animal",
        axis: point(pose),
        r: FAUNA[species].radius * size,
        z: data.footing.get().z,
        height: FAUNA[species].height * size,
        still: false,
      })
    }
    for (const { entity, data } of queries.vehicles.each()) {
      const pose = data.pose.get()
      if (!near(pose)) continue
      const spec = VEHICLES[data.vehicle.get().model],
        { vx, vy } = data.motion.get(),
        r = spec.width / 2,
        dx = Ops.cos(pose.angle) * (spec.length / 2 - r),
        dy = Ops.sin(pose.angle) * (spec.length / 2 - r)
      bodies.push({
        id: entity.id,
        kind: "vehicle",
        axis: { ax: pose.x - dx, ay: pose.y - dy, bx: pose.x + dx, by: pose.y + dy },
        r,
        z: wheelsAt(spec, data.chassis.get()),
        height: spec.height,
        still: Ops.hypot(vx, vy) < STILL,
      })
    }
    const trains = queries.trains.each().map(({ entity, data }) => ({
      id: entity.id,
      motion: data.motion.get(),
      model: data.train.get().model,
    }))
    for (const car of trainCars(trains))
      if (near(car))
        bodies.push({
          id: car.train,
          kind: "train",
          axis: car,
          r: car.r,
          z: car.z,
          height: TRAINS[car.model].height,
          still: false,
        })

    const at = crosshairAt(me, z, input.aim, range, bodies, breaches),
      toward = Ops.atan2(at.y - me.y, at.x - me.x),
      before = Ops.atan2(was.y - me.y, was.x - me.x)
    const raised = Math.max(0, Math.min(1, was.raised + (trigger.raised ? 1 : -1) * raiseStep(gun)))
    const move = data.move.value(),
      heat = cooled(gun, was.heat, {
        sinceShot: step - was.shot,
        hit: move?._tag === "stagger" && move.since === step,
        swing: ((Math.abs(wrapAngle(toward - before)) * 180) / Math.PI) * STEP.hz,
      })
    const aiming = {
      ...was,
      ...at,
      raised,
      holds: trigger.raised,
      heat,
      pull: trigger.pulled ? step : was.pull,
    }

    const wants =
      step - aiming.pull <= EARLY
        ? step >= was.shot + shotSteps(gun)
        : trigger.held && step >= was.shot + Math.ceil(shotSteps(gun) / HELD_RATE)
    if (!wants || guns.rounds === 0 || was.reload > 0) {
      data.aiming.set(aiming)
      return
    }
    const { vx, vy } = data.motion.get(),
      spread = spreadOf(gun, {
        raised,
        heat,
        speed: Ops.hypot(vx, vy),
        health: data.fighter.value()?.health ?? FULL_HEALTH,
      }),
      away = Vec2.distance(at, me)
    const ray = flight(
      {
        x: me.x,
        y: me.y,
        z,
        angle: scattered(Random.draw(resources.rng), toward, spread),
        climb: (at.z - z - MUZZLE) / away,
        range,
        aim: at,
      },
      bodies,
      breaches,
    )
    events.shots.emit({
      gun,
      shooter: entity.id,
      x: me.x,
      y: me.y,
      z: z + MUZZLE,
      rays: [ray],
      step,
    })
    data.guns.set({ ...guns, rounds: guns.rounds - 1 })
    data.aiming.set({ ...aiming, heat: heated(gun, heat), shot: step, pull: LONG_AGO })
  },
)
