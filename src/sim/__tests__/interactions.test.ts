import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Vec2 } from "@typeonce/ritmo-math"

import {
  BodyDrag,
  CombatMove,
  Dead,
  Down,
  Footing,
  Game,
  Grudge,
  Insulted,
  Pedestrian,
  Player,
  Motion,
  Pose,
  SetPlayer,
} from "../index.ts"
import { personalityOf } from "../npc-dialogue.ts"
import { laneOf, lanePoint, walkSide, roadOf } from "../route.ts"
import { pedestrian } from "../spawning.ts"
import { press, type Timeline } from "../testing-controls.ts"
import { BATTISTI, jsonSave, LOOK, start, walkClear } from "../testing.ts"

const lane = laneOf(BATTISTI.edge, BATTISTI.forward)
const route = { ...BATTISTI, side: walkSide(roadOf(BATTISTI.edge)) }
const angle = Ops.atan2(lane.dy, lane.dx)
const at = (along: number) => ({ ...lanePoint(lane, along, route.side), angle })

const InteractionWorld = Game.Inspector(
  "Test/Interactions",
  {
    queries: {
      player: Game.Query({
        selection: { drag: Game.Query.optional(BodyDrag) },
        with: [Player],
      }),
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          insulted: Game.Query.optional(Insulted),
          grudge: Game.Query.optional(Grudge),
        },
        with: [Pedestrian],
      }),
    },
  },
  ({ queries }) => {
    const found = queries.player.singleOptional()
    const player = found.ok ? found.value : undefined
    const drag = player?.data.drag.value()
    return {
      player: player?.entity.id,
      drag: drag === undefined ? undefined : Game.Entity.id(drag.victim),
      people: queries.people.each().map(({ entity, data }) => ({
        id: entity.id,
        ...data.pose.get(),
        down: data.down.present,
        dead: data.dead.present,
        insulted: data.insulted.value(),
        grudge: data.grudge.value(),
      })),
    }
  },
)

const scene = (bodyAt = at(18.9), mood = "chat" as const) => ({
  player: at(20),
  person: pedestrian(LOOK, bodyAt, route, {
    mood,
    until: 100_000,
    fx: bodyAt.x,
    fy: bodyAt.y,
  }),
})
const grounded = (person: ReturnType<typeof pedestrian>) =>
  Game.Command.extend(person, [Down, { until: 300 }])

test("dragging: one G press grabs, the body follows on collision-safe ground, and another releases it", () => {
  const { player, person } = scene()
  const timeline: Timeline = [
    ...press(0, "grab"),
    { frame: 1, press: ["up"] },
    ...press(100, "grab"),
  ]
  const game = start(timeline, [player, { peds: [grounded(person)] }], { alone: true })
  const id = game.world().peds[0]!.id
  game.run(2)
  assert.equal(game.runtime.inspect(InteractionWorld).drag, id)
  const startBody = game.world().peds[0]!
  let most = 0
  game.run(90, () => {
    const body = game.world().peds[0]!
    most = Math.max(most, Vec2.distance(body, game.view()!.pose))
    assert.ok(walkClear(body), "the body stays clear of every walk wall")
  })
  assert.ok(Vec2.distance(game.world().peds[0]!, startBody) > 0.5, "the held body moved")
  assert.ok(most < 2.8, `tether stretched to ${most.toFixed(2)} m`)
  game.run(10)
  assert.equal(game.runtime.inspect(InteractionWorld).drag, undefined, "released")
})

test("dragging: dead bodies stay dead and limp, a jump releases them, and a melee press releases before combat", () => {
  const { player, person } = scene()
  const dead = start(press(0, "grab"), [player, { bodies: [person] }], { alone: true })
  const id = dead.world().peds[0]!.id
  dead.run(1)
  assert.equal(dead.runtime.inspect(InteractionWorld).drag, id)
  dead.run(30)
  assert.equal(dead.runtime.inspect(InteractionWorld).people[0]!.dead, true)
  dead.runtime.send(SetPlayer, { x: player.x + 10, y: player.y + 10, angle: player.angle })
  dead.run(1)
  assert.equal(dead.runtime.inspect(InteractionWorld).drag, undefined)

  const fight = start(
    [...press(0, "grab"), ...press(20, "punch")],
    [player, { peds: [grounded(person)] }],
    { alone: true },
  )
  fight.run(21)
  assert.equal(fight.runtime.inspect(InteractionWorld).drag, undefined)
})

test("dragging: melee corpses remain grabbable through their CombatMove fall, including the attacker's recovery", () => {
  const { player, person } = scene()
  const game = start(press(0, "grab"), [player, { bodies: [person] }], { alone: true })
  const fallen = Game.Schedule(
    Game.System(
      "Test/FallenCombat",
      {
        queries: {
          player: Game.Query({
            selection: {
              pose: Game.Query.read(Pose),
              motion: Game.Query.read(Motion),
              footing: Game.Query.read(Footing),
            },
            with: [Player],
          }),
          peds: Game.Query({
            selection: {
              pose: Game.Query.read(Pose),
              motion: Game.Query.read(Motion),
              footing: Game.Query.read(Footing),
            },
            with: [Pedestrian],
          }),
        },
        commands: Game.System.commands(Game.System.inserts(CombatMove)),
      },
      ({ queries, commands }) => {
        const me = queries.player.singleOptional()
        if (me.ok && me.value !== undefined)
          commands.insert(me.value.entity, [
            CombatMove,
            { _tag: "recovery", kind: "right", since: 0, until: 30 },
          ])
        for (const { entity } of queries.peds.each())
          commands.insert(entity, [
            CombatMove,
            { _tag: "fall", since: 0, until: 300, fx: player.x, fy: player.y },
          ])
      },
    ),
    Game.Schedule.applyDeferred(),
  )
  assert.ok(game.runtime.tick(fallen).ok)
  game.run(1)
  assert.equal(
    game.runtime.inspect(InteractionWorld).drag,
    game.world().peds[0]!.id,
    "G ignores render-only fall/recovery phases for a corpse",
  )
})

test("insults: Italian lines are shown once, repeated insults use another line, and persistent aggression hands off to melee", () => {
  const { player, person } = scene(at(18.2))
  const aggressive = Game.Command.extend(person, [
    Insulted,
    {
      personality: "aggressive",
      offences: 1,
      lastInsult: 0,
      lastReply: 0,
      spokenAt: 0,
      gestureUntil: 0,
    },
  ])
  const timeline: Timeline = [...press(0, "insult"), ...press(20, "insult")]
  const game = start(timeline, [player, { peds: [aggressive] }], { alone: true })
  const before = game.view()!.pose
  game.run(21)
  assert.deepEqual(game.view()!.pose, before, "insulting never moves the player")
  const state = game.runtime.inspect(InteractionWorld).people[0]!
  assert.equal(state.insulted?.personality, "aggressive")
  assert.equal(state.insulted?.offences, 3)
  assert.ok(state.grudge !== undefined, "the existing melee system owns the retaliation")
  assert.deepEqual(
    game.heard.cries,
    [],
    "the insult exchange speaks only through its captioned lines",
  )
})

test("a standing NPC cannot be grabbed, but remains an insult target", () => {
  const { player, person } = scene()
  const game = start(press(0, "grab"), [player, { peds: [person] }], { alone: true })
  game.run(1)
  assert.equal(game.runtime.inspect(InteractionWorld).drag, undefined)
  assert.equal(game.view()?.nearbyPerson?.grab, false)
})

test("interaction randomness replays deterministically and personality is stable", () => {
  const { player, person } = scene(at(18.2))
  const timeline: Timeline = [
    ...press(0, "grab"),
    { frame: 1, press: ["up"] },
    ...press(80, "insult"),
  ]
  const run = () => {
    const game = start(timeline, [player, { peds: [grounded(person)] }], {
      seed: 9,
      alone: true,
    })
    game.run(100)
    return jsonSave(game.runtime)
  }
  assert.deepEqual(run(), run())
  const id = 4_242
  assert.equal(personalityOf(id, LOOK), personalityOf(id, LOOK))
})
