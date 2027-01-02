/**
 * The player's gun in hand (`HandleGuns`, handle-guns.ts, puts it there): where it points, how wide
 * and whether it fires (`Shoot`).
 *
 * @module guns
 */
import { Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { wrapAngle } from "../body.ts"
import { HANDS, inHand, withSlot } from "../carried.ts"
import { wheelsAt } from "../chassis.ts"
import { type Aim, gunOf } from "../controls.ts"
import { crosshairAt } from "../crosshair.ts"
import { FAUNA } from "../fauna.ts"
import { GUN_CLASSES, GUNS, LONG_AGO } from "../guns.ts"
import { trainCars } from "../rail/bodies.ts"
import { TRAINS } from "../rail/models.ts"
import {
  Aiming,
  Animal,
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
  Motion,
  Person,
  Player,
  Pose,
  Shot,
  STEP,
  Time,
  Train,
  TrainMotion,
  Vehicle,
} from "../schema.ts"
import { flight, type Hittable, MUZZLE } from "../shots.ts"
import { cooled, heated, raiseStep, scattered, shotSteps, spreadOf, swung } from "../spread.ts"
import { PERSON_RADIUS, WALK_SPEED } from "../tuning.ts"
import { VEHICLES } from "../vehicles.ts"

/** A pull of the trigger this many steps early still fires (0.15 s). */
const EARLY = Math.round(0.15 * STEP.hz)
/** A trigger held at the touch stick's edge fires a gun of one shot a press at this share of its rate. */
const HELD_RATE = 0.7
/** A vehicle slower than this stands still: someone beside it fires over it, m/s. */
const STILL = 0.5
/** How far past a gun's range a body's middle may lie with its side still in it, m: half the longest train's car, and more. */
const LONGEST = 20

/**
 * Works the gun in hand for one step: raises it while the player holds it up, finds the crosshair among the bodies round them,
 * closes the spread and opens it again with a hit taken or a fast swing (spread.ts), and fires when the trigger is pulled (or,
 * for an automatic gun, held down), a round is in and the gun is ready: one bullet, or a shotgun's pellets, toward the crosshair,
 * each scattered sideways inside the spread from the guns' own random stream, told by a `Shot` with where they ended. A shot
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
      guns = data.guns.get()
    if (guns.held === HANDS) return
    const { gun, rounds } = inHand(guns),
      { range, pellets, auto, shells, class: gunClass } = GUNS[gun],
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
    const rays = Array.from({ length: pellets }, () =>
      flight(
        {
          x: me.x,
          y: me.y,
          z,
          angle: scattered(Random.draw(resources.rng), toward, spread),
          climb: (at.z - z - MUZZLE) / away,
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
