import { Clock } from "@typeonce/ritmo"
import { Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { walkBy } from "../body.ts"
import { combatBlocksGrab, GRAB_REACH, personInReach } from "../interactions.ts"
import {
  BodyDrag,
  CombatMove,
  Cry,
  Dead,
  Down,
  Driving,
  Footing,
  Game,
  Input,
  Motion,
  Pedestrian,
  Person,
  Player,
  Pose,
  Rng,
  Route,
  STEP,
  Time,
  Breaches,
} from "../schema.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { FLEE_TIME, runFrom } from "./pedestrians.ts"

/** Tether distance behind the player, m; farther than this the body is auto-released. */
const DRAG_TETHER = 2.8
/** Standing gap behind the player's facing direction, m. */
const DRAG_GAP = 1.15
/** Pull speed cap, m/s, just above sprinting. */
const DRAG_SPEED = 5.2
/** How fast an unconstrained grab closes its gap, 1/s. */
const DRAG_GAIN = 12

/** A grab/release press: take the nearest reachable person on the ground, or let the held person go. */
export const GrabBody = Game.System(
  "Lunigiana/GrabBody",
  {
    queries: {
      player: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          driving: Game.Query.optional(Driving),
          combat: Game.Query.optional(CombatMove),
          drag: Game.Query.optional(BodyDrag),
          footing: Game.Query.read(Footing),
        },
        with: [Player],
      }),
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          footing: Game.Query.read(Footing),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          combat: Game.Query.optional(CombatMove),
        },
        with: [Pedestrian],
      }),
    },
    resources: {
      input: Game.System.readResource(Input),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      rng: Game.System.writeResource(Rng),
      breaches: Game.System.readResource(Breaches),
    },
    commands: Game.System.commands(Game.System.inserts(BodyDrag), Game.System.removes(BodyDrag)),
  },
  ({ queries, resources, commands }) => {
    const actions = resources.input.get().actions
    if (
      !actions.grab.pressed &&
      !actions.punch.pressed &&
      !actions.heavyPunch.pressed &&
      !actions.guard.held &&
      !actions.action.pressed
    )
      return
    const found = queries.player.singleOptional()
    if (!found.ok || found.value === undefined) return
    const { entity, data } = found.value
    if (data.drag.present) {
      commands.remove(entity, BodyDrag)
      return
    }
    if (
      !actions.grab.pressed ||
      data.down.present ||
      data.dead.present ||
      data.driving.present ||
      combatBlocksGrab(data.combat.value())
    )
      return
    const pose = data.pose.get()
    const target = personInReach(
      pose,
      data.footing.get().z,
      queries.people
        .each()
        .filter(
          ({ data }) =>
            data.dead.present || (data.down.present && !combatBlocksGrab(data.combat.value())),
        ),
      ({ data: person }) => ({
        ...person.pose.get(),
        ground: person.footing.get().z,
      }),
      GRAB_REACH,
      resources.breaches.get(),
    )
    if (target === undefined) return
    const step = resources.time.get().step
    const living = !target.data.dead.present
    const escape = living ? step + Math.round(Random.draw(resources.rng).range(6, 11) * STEP.hz) : 0
    commands.insert(entity, [
      BodyDrag,
      { victim: Game.Entity.handle(target.entity, Pedestrian), since: step, escapeAt: escape },
    ])
  },
)

/**
 * Pulls the held body toward a point behind the player, moving it with the same swept circle
 * collision used by pedestrian movement. A wall or corner that stretches the tether releases it
 * rather than letting the body tunnel or teleport through the obstacle.
 */
export const MoveDraggedBody = Game.System(
  "Lunigiana/MoveDraggedBody",
  {
    queries: {
      player: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          drag: Game.Query.read(BodyDrag),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          driving: Game.Query.optional(Driving),
          combat: Game.Query.optional(CombatMove),
        },
        with: [Player],
      }),
      people: Game.Query({
        selection: {
          pose: Game.Query.write(Pose),
          motion: Game.Query.write(Motion),
          footing: Game.Query.read(Footing),
          ped: Game.Query.write(Pedestrian),
          route: Game.Query.write(Route),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          combat: Game.Query.optional(CombatMove),
        },
        with: [Pedestrian],
      }),
    },
    resources: {
      time: Game.System.thisTick(Game.System.readResource(Time)),
      breaches: Game.System.readResource(Breaches),
    },
    events: { cries: Game.System.writeEvent(Cry) },
    commands: Game.System.commands(Game.System.removes(BodyDrag)),
  },
  ({ queries, resources, events, commands }) => {
    const found = queries.player.singleOptional()
    if (!found.ok || found.value === undefined) return
    const { entity: player, data } = found.value
    const held = data.drag.get()
    if (
      data.down.present ||
      data.dead.present ||
      data.driving.present ||
      combatBlocksGrab(data.combat.value())
    ) {
      commands.remove(player, BodyDrag)
      return
    }
    const target = queries.people.getHandle(held.victim)
    if (
      !target.ok ||
      (!target.value.data.dead.present && combatBlocksGrab(target.value.data.combat.value()))
    ) {
      commands.remove(player, BodyDrag)
      return
    }
    const at = data.pose.get()
    const body = target.value.data
    const pose = body.pose.get()
    const step = resources.time.get().step
    if (Vec2.distanceSquared(at, pose) > DRAG_TETHER * DRAG_TETHER) {
      commands.remove(player, BodyDrag)
      return
    }
    if (!body.dead.present && step >= held.escapeAt) {
      const route = runFrom(body.route.get(), pose, at)
      body.route.set(route)
      body.ped.set({
        mood: "flee",
        until: step + Clock.steps(FLEE_TIME),
        blocked: 0,
        fx: at.x,
        fy: at.y,
      })
      events.cries.emit({
        who: target.value.entity.id,
        x: pose.x,
        y: pose.y,
        feeling: "fright",
      })
      commands.remove(player, BodyDrag)
      return
    }
    const goal = {
      x: at.x - Ops.cos(at.angle) * DRAG_GAP,
      y: at.y - Ops.sin(at.angle) * DRAG_GAP,
    }
    const gap = Vec2.subtract(goal, pose)
    const speed = Math.min(DRAG_SPEED, Math.max(0, Vec2.length(gap) * DRAG_GAIN))
    const velocity = Vec2.scale(Vec2.normalizeOr(gap, Vec2.zero), speed)
    const { dt } = resources.time.get()
    const moved = walkBy(
      pose,
      Vec2.scale(velocity, dt),
      PERSON_RADIUS,
      body.footing.get().z,
      resources.breaches.get(),
    ).position
    const real = dt > 0 ? Vec2.scale(Vec2.subtract(moved, pose), 1 / dt) : Vec2.zero
    body.pose.set({ x: moved.x, y: moved.y, angle: at.angle })
    body.motion.set({ vx: real.x, vy: real.y, spin: 0 })
  },
)

/** Keeps a living victim braced and reacting while held, and makes periodic struggle cries. */
export const DragReaction = Game.System(
  "Lunigiana/DragReaction",
  {
    queries: {
      player: Game.Query({
        selection: { drag: Game.Query.read(BodyDrag), pose: Game.Query.read(Pose) },
        with: [Player],
      }),
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          ped: Game.Query.write(Pedestrian),
          dead: Game.Query.optional(Dead),
          down: Game.Query.optional(Down),
          look: Game.Query.read(Person),
        },
        with: [Pedestrian],
      }),
    },
    resources: { time: Game.System.thisTick(Game.System.readResource(Time)) },
    events: { cries: Game.System.writeEvent(Cry) },
  },
  ({ queries, resources, events }) => {
    const player = queries.player.singleOptional()
    if (!player.ok || player.value === undefined) return
    const held = player.value.data.drag.get()
    const target = queries.people.getHandle(held.victim)
    if (!target.ok || target.value.data.dead.present) return
    const { step } = resources.time.get()
    if (step >= held.escapeAt) return
    const at = player.value.data.pose.get()
    const body = target.value.data
    body.ped.set({
      mood: "flee",
      until: held.escapeAt,
      blocked: 0,
      fx: at.x,
      fy: at.y,
    })
    if (step === held.since || (step - held.since) % Math.round(2.5 * STEP.hz) === 0)
      events.cries.emit({
        who: target.value.entity.id,
        x: body.pose.get().x,
        y: body.pose.get().y,
        feeling: body.look.get().age === "kid" ? "fright" : "anger",
      })
  },
)
