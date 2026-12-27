import { Clock } from "@typeonce/ritmo"
import { Random } from "@typeonce/ritmo-math"

import { INSULT_REACH, personInReach } from "../interactions.ts"
import {
  drawDialogue,
  INSULTS,
  insultsFor,
  personalityOf,
  REPLIES,
  type Personality,
} from "../npc-dialogue.ts"
import {
  BodyDrag,
  CombatMove,
  Cry,
  Dead,
  Down,
  Driving,
  Footing,
  Game,
  Grudge,
  Input,
  Insulted,
  Pedestrian,
  Person,
  Player,
  Pose,
  Rng,
  Route,
  STEP,
  Time,
} from "../schema.ts"
import { FLEE_TIME, runFrom } from "./pedestrians.ts"

/** A reaction duration for a spoken reply or an angry gesture, s. */
const REACTION_SECONDS = 4
/**
 * The dedicated insult action chooses a nearby person in sight, speaks an Italian line, and
 * applies that person's personality and escalating offence history. Calm and scared people keep
 * their distance, annoyed people answer, and repeated aggression can lead to a shove and a real
 * melee retaliation through the existing combat AI.
 */
export const InsultNearby = Game.System(
  "Lunigiana/InsultNearby",
  {
    queries: {
      player: Game.Query({
        selection: {
          pose: Game.Query.write(Pose),
          footing: Game.Query.read(Footing),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          combat: Game.Query.optional(CombatMove),
          driving: Game.Query.optional(Driving),
        },
        with: [Player],
      }),
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          ped: Game.Query.write(Pedestrian),
          route: Game.Query.write(Route),
          look: Game.Query.read(Person),
          footing: Game.Query.read(Footing),
          insulted: Game.Query.optional(Insulted),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          combat: Game.Query.optional(CombatMove),
        },
        with: [Pedestrian],
      }),
      dragging: Game.Query({ selection: { drag: Game.Query.read(BodyDrag) }, with: [Player] }),
      history: Game.Query({ selection: { insulted: Game.Query.write(Insulted) } }),
    },
    resources: {
      input: Game.System.readResource(Input),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      rng: Game.System.writeResource(Rng),
    },
    events: { cries: Game.System.writeEvent(Cry) },
    commands: Game.System.commands(Game.System.inserts(Insulted, Grudge)),
  },
  ({ queries, resources, events, commands }) => {
    if (!resources.input.get().actions.insult.pressed) return
    const player = queries.player.singleOptional()
    if (!player.ok || player.value === undefined) return
    const { entity: playerEntity, data: me } = player.value
    if (me.down.present || me.dead.present || me.driving.present || me.combat.present) return
    const target = personInReach(
      me.pose.get(),
      me.footing.get().z,
      queries.people
        .each()
        .filter(({ data }) => !data.combat.present && !data.down.present && !data.dead.present),
      ({ data }) => ({ ...data.pose.get(), ground: data.footing.get().z }),
      INSULT_REACH,
    )
    if (target === undefined) return

    const { step } = resources.time.get()
    const random = Random.draw(resources.rng)
    const previous = target.data.insulted.value()
    const personality =
      previous?.personality ?? personalityOf(target.entity.id, target.data.look.get())
    const offences = (previous?.offences ?? 0) + 1
    const allowed = insultsFor(target.data.look.get()).filter(
      (line) => offences >= 2 || line.hostility !== "hard",
    )
    const spoken = drawDialogue(
      allowed,
      random,
      allowed.findIndex((line) => line === INSULTS[previous?.lastInsult ?? -1]),
    )
    const held = queries.dragging.singleOptional()
    const dragged =
      held.ok &&
      held.value !== undefined &&
      Game.Entity.id(held.value.data.drag.get().victim) === target.entity.id
    const replyPool = REPLIES[personality]
    const shouldReply =
      !target.data.down.present &&
      !target.data.dead.present &&
      (personality !== "calm" || offences > 1 || random.next() < 0.55)
    const reply = shouldReply
      ? drawDialogue(replyPool, random, previous?.lastReply ?? -1)
      : undefined
    const state = {
      personality,
      offences,
      lastInsult: INSULTS.indexOf(spoken.line),
      lastReply: reply === undefined ? -1 : REPLIES[personality].indexOf(reply.line),
      spokenAt: step,
      gestureUntil: step + Math.round((REACTION_SECONDS + 1) * STEP.hz),
    }
    if (previous === undefined) commands.insert(target.entity, [Insulted, state])
    else {
      const history = queries.history.getHandle(Game.Entity.handle(target.entity, Insulted))
      if (history.ok) history.value.data.insulted.set(state)
    }

    if (target.data.down.present || target.data.dead.present) return
    const at = target.data.pose.get()
    const playerPose = me.pose.get()
    const reaction = dragged ? "scared" : escalating(personality, offences)
    if (reaction === "scared") {
      const route = runFrom(target.data.route.get(), at, playerPose)
      target.data.route.set(route)
      target.data.ped.set({
        mood: "flee",
        until: step + Clock.steps(FLEE_TIME),
        blocked: 0,
        fx: playerPose.x,
        fy: playerPose.y,
      })
      events.cries.emit({ who: target.entity.id, x: at.x, y: at.y, feeling: "fright" })
      return
    }
    target.data.ped.set({
      mood: "look",
      until: step + Math.round(REACTION_SECONDS * STEP.hz),
      blocked: 0,
      fx: playerPose.x,
      fy: playerPose.y,
    })
    if (reaction === "annoyed" || reaction === "aggressive")
      events.cries.emit({ who: target.entity.id, x: at.x, y: at.y, feeling: "anger" })
    if (reaction !== "aggressive" || offences < 2) return
    commands.insert(target.entity, [
      Grudge,
      {
        attacker: Game.Entity.handle(playerEntity, Player),
        retaliates: true,
        ready: step + Math.round(0.7 * STEP.hz),
        until: step + Math.round(10 * STEP.hz),
      },
    ])
  },
)

/** A calm person becomes annoyed by persistence, otherwise their base personality stands. */
const escalating = (personality: Personality, offences: number): Personality =>
  personality === "calm" && offences >= 3 ? "annoyed" : personality
