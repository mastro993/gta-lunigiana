import assert from "node:assert/strict"
import { test } from "node:test"

import { HostClock } from "@typeonce/ritmo"
import { Keyboard } from "@typeonce/ritmo-browser"
import { Determinism } from "@typeonce/ritmo-devtools"
import { Ops } from "@typeonce/ritmo-math"

import { wallsAlong } from "../body.ts"
import {
  bindings,
  CombatMove,
  Fighter,
  Footing,
  FULL_HEALTH,
  Game,
  Grudge,
  KeyboardInput,
  type Look,
  makeRuntime,
  Motion,
  Pedestrian,
  Person,
  Player,
  Pose,
  SetPlayer,
  setup,
  update,
} from "../index.ts"
import { atGrade } from "../map/ground.ts"
import { MAP } from "../map/index.ts"
import { canReach } from "../melee.ts"
import { noTrains } from "../rail/testing.ts"
import { animal, pedestrian } from "../spawning.ts"
import { BATTISTI, jsonSave, LOOK, ON_BATTISTI, press, stage, start, teleport } from "../testing.ts"

const Inspect = Game.Inspector(
  "Test/Melee",
  {
    queries: {
      people: Game.Query({
        selection: {
          fighter: Game.Query.optional(Fighter),
          combat: Game.Query.optional(CombatMove),
          player: Game.Query.optional(Player),
        },
        with: [Pose],
      }),
    },
  },
  ({ queries }) =>
    queries.people.each().map(({ entity, data }) => ({
      id: entity.id,
      player: data.player.present,
      health: data.fighter.value()?.health ?? FULL_HEALTH,
      move: data.combat.value(),
    })),
)

const player = ON_BATTISTI
const walkerAt = (distance: number, direction = 0, look: Look = LOOK) => {
  const angle = player.angle + direction
  const at = {
    x: player.x + distance * Ops.cos(angle),
    y: player.y + distance * Ops.sin(angle),
    angle: angle + Math.PI,
  }
  return pedestrian(
    look,
    at,
    { ...BATTISTI, side: 0 },
    {
      mood: "chat",
      until: 10_000,
      fx: player.x,
      fy: player.y,
    },
  )
}

const cast = (distance: number, direction = 0) => ({ peds: [walkerAt(distance, direction)] })

test("a punch commits once after its wind-up, and restoring the wind-up reproduces the hit", () => {
  const game = start([...press(0, "punch"), ...press(5, "heavyPunch")], [player, cast(0.81)], {
    alone: true,
  })
  const health = () => game.runtime.inspect(Inspect).find((person) => !person.player)?.health
  game.run(5)
  assert.equal(health(), 100)
  const saved = jsonSave(game.runtime)
  game.run(20)
  const after = health()
  assert.ok(after !== undefined && after < 100 && after > 70)
  game.run(15)
  assert.equal(health(), after)
  assert.ok(game.runtime.restore(saved).ok)
  game.run(20)
  assert.equal(health(), after)
})

test("punches whiff outside reach and behind the attacker", () => {
  for (const [distance, direction] of [
    [1.8, 0],
    [0.81, Math.PI],
  ] as const) {
    const game = start(press(0, "heavyPunch"), [player, cast(distance, direction)], { alone: true })
    game.run(30)
    assert.equal(game.runtime.inspect(Inspect).find((person) => !person.player)?.health, 100)
  }
})

test("a walk wall or a difference in footing stops a close strike", () => {
  const z = atGrade(player.x, player.y)
  const wall = wallsAlong("walk", player.x, player.y, 0, 0, 35, z).find(
    (wall) => Ops.hypot(wall.bx - wall.ax, wall.by - wall.ay) > 1,
  )
  assert.ok(wall, "a walk wall near the staged fight")
  const dx = wall.bx - wall.ax,
    dy = wall.by - wall.ay
  const width = Ops.hypot(dx, dy)
  const centre = { x: (wall.ax + wall.bx) / 2, y: (wall.ay + wall.by) / 2 }
  const x = (0.45 * dy) / width,
    y = (-0.45 * dx) / width
  const near = { at: { x: centre.x - x, y: centre.y - y, angle: 0 }, z }
  const across = { at: { x: centre.x + x, y: centre.y + y, angle: 0 }, z }
  assert.equal(canReach(near, across, 1.13), false)
  assert.equal(canReach(near, { ...near, z: z + 1.5 }, 1.13), false)
})

const prepare = (mode: "hostile" | "low-health") =>
  Game.Schedule(
    Game.System(
      "Test/PrepareFight",
      {
        queries: {
          player: Game.Query({
            selection: { pose: Game.Query.read(Pose) },
            with: [Player, Person, Footing, Motion],
          }),
          peds: Game.Query({
            selection: { look: Game.Query.read(Person) },
            with: [Pedestrian, Pose, Footing, Motion],
          }),
        },
        commands: Game.System.commands(Game.System.inserts(Fighter, Grudge)),
      },
      ({ queries, commands }) => {
        const player = queries.player.single()
        assert.ok(player.ok)
        if (mode === "low-health") {
          for (const { entity, data } of queries.peds.each())
            if (data.look.get().age === "elder")
              commands.insert(entity, [Fighter, { health: 55, next: "left" }])
          return
        }
        commands.insert(player.value.entity, [Fighter, { health: 15, next: "left" }])
        for (const { entity } of queries.peds.each())
          commands.insert(entity, [
            Grudge,
            {
              attacker: Game.Entity.handle(player.value.entity, Player),
              ready: 0,
              until: 400,
              retaliates: true,
            },
          ])
      },
    ),
    Game.Schedule.applyDeferred(),
  )

test("an engaged pedestrian closes distance, knocks the player out, and the player respawns at the start", () => {
  const game = start([], [player, cast(2)], { alone: true })
  assert.ok(game.runtime.tick(prepare("hostile")).ok)
  game.run(145)
  assert.equal(game.view()?.mode, "dead")
  assert.equal(game.view()?.knockedOut, true)
  assert.equal(game.view()?.health, 0)
  game.run(250)
  assert.equal(game.view()?.mode, "foot")
  assert.equal(game.view()?.health, undefined)
  assert.deepEqual(game.view()?.pose, MAP.spawns.player)
})

test("a front guard reduces a punch and leaving the fight clears the attacker's grudge", () => {
  const game = start([{ frame: 0, press: ["guard"] }], [player, cast(0.9)], { alone: true })
  assert.ok(game.runtime.tick(prepare("hostile")).ok)
  game.run(31)
  const blocked = game.view()?.health
  assert.ok(blocked !== undefined && blocked > 0 && blocked < 15)
  game.runtime.send(SetPlayer, { ...player, x: player.x + 20 })
  game.run(30)
  assert.equal(game.view()?.health, blocked)
  game.runtime.send(SetPlayer, player)
  game.run(50)
  assert.equal(game.view()?.health, blocked)
})

test("repeated heavy punches kill a pedestrian permanently while a witness flees unharmed", () => {
  const game = start(
    [...press(0, "heavyPunch"), ...press(61, "heavyPunch")],
    [
      player,
      {
        peds: [
          walkerAt(0.81, 0, { ...LOOK, age: "elder" }),
          walkerAt(2, Math.PI / 2, { ...LOOK, age: "kid" }),
        ],
      },
    ],
    { alone: true },
  )
  assert.ok(game.runtime.tick(prepare("low-health")).ok)
  const [victim, witness] = game.world().peds.map(({ id }) => id)
  const read = () => game.world().peds.find(({ id }) => id === victim)
  game.run(77)
  const hurt = read()
  assert.ok(hurt)
  assert.equal(hurt.dead, undefined)
  assert.equal(game.runtime.inspect(Inspect).find(({ id }) => id === victim)?.health, 19)
  assert.equal(game.world().peds.find(({ id }) => id === witness)?.mood, "flee")
  assert.ok(
    game.runtime.tick(
      Game.Schedule(
        teleport({
          x: hurt.x - 0.65 * Ops.cos(player.angle),
          y: hurt.y - 0.65 * Ops.sin(player.angle),
          angle: player.angle,
        }),
      ),
    ).ok,
  )
  game.run(8)
  const fallen = read()
  assert.ok(fallen?.down && fallen.dead !== undefined)
  assert.equal(game.runtime.inspect(Inspect).find(({ id }) => id === victim)?.health, 0)
  assert.equal(game.runtime.inspect(Inspect).find(({ id }) => id === witness)?.health, FULL_HEALTH)
  game.run(300)
  assert.equal(read()?.dead, fallen.dead)
  assert.equal(read()?.down, true)
})

test("J alternates left punch, kick, right punch and kick", () => {
  const game = start(
    [0, 50, 100, 150].flatMap((frame) => press(frame, "punch")),
    [player, {}],
    {
      alone: true,
    },
  )
  for (const [index, kind] of ["left", "kick", "right", "kick"].entries()) {
    game.run(index === 0 ? 2 : 50)
    const move = game.runtime.inspect(Inspect).find((actor) => actor.player)?.move
    assert.equal(move?._tag, "windup")
    assert.equal(move.kind, kind)
  }
})

test("a punch can hit a short pedestrian and a dog on the same footing", () => {
  const dog = animal(
    { species: "dog", size: 1, coat: 0x73634c, patch: 0 },
    {
      x: player.x + 0.81 * Ops.cos(player.angle),
      y: player.y + 0.81 * Ops.sin(player.angle),
      angle: player.angle,
    },
  )
  for (const cast of [{ peds: [walkerAt(0.81, 0, { ...LOOK, age: "kid" })] }, { animals: [dog] }]) {
    const game = start(press(0, "punch"), [player, cast], { alone: true })
    game.run(12)
    const id = (game.world().peds[0] ?? game.world().animals[0])?.id
    const target = game.runtime.inspect(Inspect).find((actor) => actor.id === id)
    assert.equal(target?.health, 82)
    assert.equal(target.move?._tag, "stagger")
  }
})

test("a scripted melee exchange replays deterministically", () => {
  const result = Determinism.check(
    ({ hostClock }) => {
      const made = makeRuntime({
        seed: 1,
        services: Game.Runtime.services(
          Game.Runtime.service(KeyboardInput, Keyboard.scripted(bindings, press(0, "heavyPunch"))),
        ),
        debug: { hostClock },
      })
      assert.ok(made.ok)
      const runtime = made.value
      assert.ok(runtime.tick(noTrains, setup, stage(player, cast(0.85)), prepare("hostile")).ok)
      return { runtime, schedules: { update } }
    },
    { schedule: "update", frames: 80, hostClock: HostClock.test() },
  )
  assert.deepEqual(result, { ok: true, frames: 80 })
})
