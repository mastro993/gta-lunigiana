import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { meleeOf } from "../controls.ts"
import { FAUNA } from "../fauna.ts"
import { hash01 } from "../hash.ts"
import { canReach, faces, STRIKES } from "../melee.ts"
import {
  Animal,
  BodyDrag,
  CombatMove,
  Dead,
  Down,
  Driving,
  Fighter,
  Footing,
  FULL_HEALTH,
  Game,
  Grudge,
  Guns,
  Input,
  InWater,
  type MeleeContact,
  MeleeSound,
  Motion,
  Pedestrian,
  Person,
  Player,
  Pose,
  Roam,
  Route,
  type Strike,
  Time,
  Breaches,
} from "../schema.ts"
import { runFrom } from "./pedestrians.ts"

const MEMORY = 420
const WITNESS_REACH = 5
const DISENGAGE = 9
const KNOCKOUT = 270
const GUARD = 24
const DODGE = 16
const COUNTER = 24
const FORWARD = 0.62
const DEFAULT = { health: FULL_HEALTH, next: "left" } as const

const profileOf = (id: number) => {
  const roll = hash01(id, 72)
  return roll < 0.33
    ? ({ kind: "timid", reaction: 24 } as const)
    : roll < 0.57
      ? ({ kind: "brawler", reaction: 16 } as const)
      : roll < 0.8
        ? ({ kind: "guard", reaction: 7 } as const)
        : ({ kind: "dodger", reaction: 10 } as const)
}

/** Advances committed moves, resolves one contact per punch, and lets witnesses flee or intervene. */
export const Melee = Game.System(
  "Lunigiana/Melee",
  {
    queries: {
      player: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          drag: Game.Query.optional(BodyDrag),
          guns: Game.Query.optional(Guns),
        },
        with: [Player],
      }),
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          footing: Game.Query.read(Footing),
          motion: Game.Query.write(Motion),
          look: Game.Query.optional(Person),
          animal: Game.Query.optional(Animal),
          fighter: Game.Query.optional(Fighter),
          move: Game.Query.optional(CombatMove),
          grudge: Game.Query.optional(Grudge),
          ped: Game.Query.optional(Pedestrian),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          driving: Game.Query.optional(Driving),
          wet: Game.Query.optional(InWater),
        },
      }),
      walkers: Game.Query({
        selection: { mood: Game.Query.write(Pedestrian), route: Game.Query.write(Route) },
      }),
      beasts: Game.Query({ selection: { roam: Game.Query.write(Roam) }, with: [Animal] }),
    },
    resources: {
      input: Game.System.readResource(Input),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      breaches: Game.System.readResource(Breaches),
    },
    commands: Game.System.commands(
      Game.System.inserts(CombatMove, Fighter, Grudge, Down, Dead),
      Game.System.removes(CombatMove, Grudge),
    ),
    events: { sound: Game.System.writeEvent(MeleeSound) },
  },
  ({ queries, resources, commands, events }) => {
    const { step } = resources.time.get()
    const breaches = resources.breaches.get()
    const found = queries.player.singleOptional()
    if (!found.ok || found.value === undefined) return
    const keys = meleeOf(resources.input.get(), found.value.data.guns.value()?.drawn === true)
    const playerEntity = found.value.entity
    const dragged = found.value.data.drag.value()
    const draggedId = dragged === undefined ? undefined : Game.Entity.id(dragged.victim)
    const handle = Game.Entity.handle(playerEntity, Player)
    const people = queries.people
      .each()
      .filter(({ data }) => data.look.present || data.animal.present)
    const playerIndex = people.findIndex(({ entity }) => entity.id === playerEntity.id)
    if (playerIndex < 0) return
    // With no fight, there is no reason to read positions or allocate a working copy of every walker.
    if (
      !keys.punch &&
      !keys.heavyPunch &&
      !keys.guard &&
      !people.some(({ data }) => data.move.present || data.grudge.present)
    )
      return

    const actors = people.map(({ entity, data }) => ({
      entity,
      data,
      at: data.pose.get(),
      z: data.footing.get().z,
      fighter: data.fighter.value() ?? DEFAULT,
      move: data.move.value(),
      grudge: data.grudge.value(),
      active:
        !data.down.present &&
        !data.dead.present &&
        !data.driving.present &&
        !data.wet.present &&
        entity.id !== draggedId &&
        (entity.id !== playerEntity.id || dragged === undefined),
      age: data.look.value()?.age,
      animal: data.animal.value(),
    }))
    type Actor = (typeof actors)[number]
    const player = actors[playerIndex]!
    const ready = (actor: Actor): boolean => actor.active && actor.fighter.health > 0
    const say = (kind: MeleeContact, actor: Actor, heavy: boolean) =>
      events.sound.emit({ kind, x: actor.at.x, y: actor.at.y, z: actor.z + 1.2, heavy })
    const strike = (actor: Actor, kind: Strike) => {
      actor.move = { _tag: "windup", kind, since: step, until: step + STRIKES[kind].windup }
      if (kind === "heavy") return
      const next =
        kind === "kick"
          ? actor.fighter.next === "kickLeft"
            ? "left"
            : "right"
          : kind === "left"
            ? actor === player
              ? "kickRight"
              : "right"
            : actor === player
              ? "kickLeft"
              : "left"
      actor.fighter = { ...actor.fighter, next }
    }
    const fear = new Map<number, Actor>()
    const remember = (actor: Actor, reaction: number, retaliates: boolean) => {
      actor.grudge = {
        attacker: handle,
        ready: actor.grudge?.ready ?? step + reaction,
        until: step + MEMORY,
        retaliates,
      }
    }

    for (const actor of actors) {
      const move = actor.move
      if (!ready(actor)) {
        if (move?._tag !== "fall") actor.move = undefined
        actor.grudge = undefined
        continue
      }
      if (move?._tag === "dodge" && player.move?._tag === "recovery" && actor.grudge?.retaliates) {
        actor.move = { _tag: "counter", since: step, until: step + COUNTER }
      }
      if (
        move !== undefined &&
        move._tag !== "windup" &&
        (move._tag === "guard" && actor === player ? !keys.guard : step >= move.until)
      )
        actor.move = undefined
      if (actor !== player) {
        const grudge = actor.grudge
        if (
          grudge !== undefined &&
          (Game.Entity.id(grudge.attacker) !== player.entity.id ||
            step >= grudge.until ||
            !ready(player) ||
            Vec2.distanceSquared(actor.at, player.at) > DISENGAGE ** 2 ||
            Math.abs(actor.z - player.z) > 0.85)
        ) {
          actor.grudge = undefined
          if (actor.move?._tag !== "stagger") actor.move = undefined
        }
      }
    }

    if (ready(player) && (player.move === undefined || player.move._tag === "guard")) {
      if (keys.heavyPunch || keys.punch)
        strike(
          player,
          keys.heavyPunch
            ? "heavy"
            : player.fighter.next === "left" || player.fighter.next === "right"
              ? player.fighter.next
              : "kick",
        )
      else if (keys.guard && player.move === undefined)
        player.move = { _tag: "guard", since: step, until: step + GUARD }
    }

    for (const actor of actors) {
      const grudge = actor.grudge
      if (
        actor === player ||
        !grudge?.retaliates ||
        step < grudge.ready ||
        !ready(actor) ||
        actor.data.ped.value()?.mood === "flee"
      )
        continue
      if (actor.move !== undefined && actor.move._tag !== "counter") continue
      const profile = profileOf(actor.entity.id),
        incoming = player.move
      if (
        actor.move === undefined &&
        (profile.kind === "guard" || profile.kind === "dodger") &&
        incoming?._tag === "windup" &&
        step >= incoming.since + profile.reaction &&
        faces(player.at, actor.at, FORWARD) &&
        canReach(actor, player, STRIKES[incoming.kind].reach + 0.18, breaches)
      ) {
        if (profile.kind === "guard")
          actor.move = { _tag: "guard", since: step, until: step + GUARD }
        else {
          actor.move = { _tag: "dodge", since: step, until: step + DODGE }
          const side = hash01(actor.entity.id, incoming.since) < 0.5 ? -1 : 1
          const { x, y } = Vec2.normalizeOr(Vec2.subtract(actor.at, player.at), { x: 1, y: 0 })
          actor.data.motion.set({
            vx: 1.5 * x - 2.4 * y * side,
            vy: 1.5 * y + 2.4 * x * side,
            spin: 0,
          })
        }
        continue
      }
      // A defensive fighter waits out the telegraph rather than starting an attack it cannot defend during.
      if (incoming?._tag === "windup" && profile.kind !== "brawler" && actor.move === undefined)
        continue
      const kind =
        actor.move?._tag === "counter"
          ? "left"
          : profile.kind === "brawler" && hash01(actor.entity.id, step) < 0.38
            ? "heavy"
            : actor.fighter.next === "right"
              ? "right"
              : "left"
      if (
        faces(actor.at, player.at, FORWARD) &&
        canReach(actor, player, STRIKES[kind].reach - 0.08, breaches)
      )
        strike(actor, kind)
    }

    for (const attacker of actors) {
      const move = attacker.move
      if (!ready(attacker) || move?._tag !== "windup" || step < move.until) continue
      const hit = STRIKES[move.kind],
        heavy = move.kind === "heavy" || move.kind === "kick"
      attacker.move = { _tag: "recovery", kind: move.kind, since: step, until: step + hit.recovery }
      say("swing", attacker, heavy)
      let victim: Actor | undefined,
        nearest = Infinity
      for (const target of attacker === player ? actors : [player]) {
        if (target === attacker || !ready(target)) continue
        const reach =
          hit.reach +
          (target.animal === undefined
            ? 0
            : Math.max(0, FAUNA[target.animal.species].radius * target.animal.size - 0.25))
        const gap = Vec2.distanceSquared(attacker.at, target.at)
        if (
          gap >= nearest ||
          !faces(attacker.at, target.at, FORWARD) ||
          !canReach(attacker, target, reach, breaches)
        )
          continue
        victim = target
        nearest = gap
      }
      if (victim === undefined) continue
      if (victim.move?._tag === "dodge") {
        victim.move = { _tag: "counter", since: step, until: step + COUNTER }
        continue
      }
      const blocked = victim.move?._tag === "guard" && faces(victim.at, attacker.at, 0.35)
      const damage = blocked ? Math.ceil(hit.damage * (heavy ? 0.3 : 0.12)) : hit.damage
      victim.fighter = { ...victim.fighter, health: Math.max(0, victim.fighter.health - damage) }
      say(blocked ? "block" : "hit", victim, heavy)
      if (!blocked || victim.fighter.health === 0) {
        const { x, y } = Vec2.normalizeOr(Vec2.subtract(victim.at, attacker.at), {
          x: Ops.cos(attacker.at.angle),
          y: Ops.sin(attacker.at.angle),
        })
        victim.data.motion.set({ vx: x * hit.push, vy: y * hit.push, spin: 0 })
        if (victim.fighter.health === 0) {
          const until = step + KNOCKOUT
          victim.move = { _tag: "fall", since: step, until, fx: attacker.at.x, fy: attacker.at.y }
          victim.grudge = undefined
          commands.insert(victim.entity, [Down, { until }], [Dead, { since: step }])
        } else {
          victim.move = { _tag: "stagger", since: step, until: step + hit.stagger }
          if (victim.animal !== undefined) {
            const beast = queries.beasts.get(victim.entity.id)
            if (!beast.ok) throw new Error(`Melee: animal ${victim.entity.id} has no roam state`)
            beast.value.data.roam.update((roam) => ({
              ...roam,
              mood: "flee",
              until: step + 240,
              tx: attacker.at.x,
              ty: attacker.at.y,
            }))
          }
        }
      } else if (victim !== player) {
        victim.move = { _tag: "counter", since: step, until: step + COUNTER }
      }

      if (attacker !== player) continue
      for (const witness of actors) {
        if (witness === player || !ready(witness) || !witness.data.ped.present) continue
        const direct = witness === victim
        if (!direct && !canReach(witness, victim, WITNESS_REACH, breaches)) continue
        const profile = profileOf(witness.entity.id)
        const retaliates =
          witness.age === "adult" &&
          (direct ? profile.kind !== "timid" : hash01(witness.entity.id, 98) < 0.19)
        if (direct || retaliates || !witness.grudge?.retaliates)
          remember(witness, profile.reaction, retaliates)
        if (!retaliates && !witness.grudge?.retaliates) fear.set(witness.entity.id, attacker)
      }
    }

    for (const actor of actors) {
      const { data, entity, fighter, move, grudge } = actor
      if (fighter !== (data.fighter.value() ?? DEFAULT)) commands.insert(entity, [Fighter, fighter])
      if (move !== data.move.value()) {
        if (move === undefined) commands.remove(entity, CombatMove)
        else commands.insert(entity, [CombatMove, move])
      }
      const attacker = fear.get(entity.id)
      if (grudge === data.grudge.value() && attacker === undefined) continue
      const walker = queries.walkers.get(entity.id)
      if (!walker.ok) throw new Error(`Melee: pedestrian ${entity.id} has no route`)
      const {
        entity: pedestrian,
        data: { mood, route },
      } = walker.value
      if (grudge !== data.grudge.value()) {
        if (grudge === undefined) commands.remove(pedestrian, Grudge)
        else commands.insert(pedestrian, [Grudge, grudge])
      }
      if (attacker !== undefined && mood.get().mood !== "flee") {
        mood.set({
          mood: "flee",
          until: step + 240,
          blocked: 0,
          fx: attacker.at.x,
          fy: attacker.at.y,
        })
        route.set(runFrom(route.get(), actor.at, attacker.at))
      }
    }
  },
)
