import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { damageAt, type Gun, GUNS } from "../guns.ts"
import {
  Animal,
  CombatMove,
  Dead,
  Fighter,
  FULL_HEALTH,
  Game,
  type Look,
  Motion,
  Player,
  Pose,
  Roam,
  Shot,
  Time,
} from "../index.ts"
import { animal, pedestrian } from "../spawning.ts"
import { shotSteps } from "../spread.ts"
import { press } from "../testing-controls.ts"
import { BATTISTI, jsonSave, LOOK, ON_BATTISTI, start } from "../testing.ts"
import { leftWith } from "./hurting.ts"
import { ahead, click, play, ringOf } from "./shooter.ts"

const { range, aimed } = GUNS.basco92
const INTERVAL = shotSteps("basco92")
/** The steps in `seconds`. */
const s = (seconds: number) => Math.round(seconds * 60)

const Bodies = Game.Inspector(
  "Test/Bodies",
  {
    queries: {
      bodies: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          fighter: Game.Query.optional(Fighter),
          move: Game.Query.optional(CombatMove),
          dead: Game.Query.optional(Dead),
          player: Game.Query.optional(Player),
          animal: Game.Query.optional(Animal),
          roam: Game.Query.optional(Roam),
        },
      }),
    },
  },
  ({ queries }) =>
    queries.bodies.each().map(({ entity, data }) => ({
      id: entity.id,
      player: data.player.present,
      pose: data.pose.get(),
      motion: data.motion.get(),
      health: data.fighter.value()?.health ?? FULL_HEALTH,
      hit: data.fighter.value()?.hit,
      move: data.move.value()?._tag,
      dead: data.dead.present,
      mood: data.roam.value()?.mood,
    })),
)
type Played = ReturnType<typeof start>
const bodyOf = (game: Pick<Played, "runtime">, id: number) =>
  game.runtime.inspect(Bodies).find((body) => body.id === id)!
const playerOf = (game: Pick<Played, "runtime">) =>
  game.runtime.inspect(Bodies).find((body) => body.player)!

/** Somebody like `look` standing `d` m up the street, staying where they are. */
const standing = (d: number, look: Look = LOOK) =>
  pedestrian(
    look,
    ahead(d),
    { ...BATTISTI, side: 0 },
    { mood: "chat", until: 100_000, fx: ON_BATTISTI.x, fy: ON_BATTISTI.y },
  )

/** A gun fired by nobody from `away` m, whose bullet hits the body `who` through `pierced` walls. */
const struck = (who: number, away: number, gun: Gun = "basco92", pierced = 0) =>
  Game.Schedule(
    Game.System(
      "Test/Struck",
      {
        queries: { bodies: Game.Query({ selection: { pose: Game.Query.read(Pose) } }) },
        resources: { time: Game.System.readResource(Time) },
        events: { shots: Game.System.writeEvent(Shot) },
      },
      ({ queries, resources, events }) => {
        const body = queries.bodies.each().find(({ entity }) => entity.id === who)!
        const { x, y } = body.data.pose.get()
        events.shots.emit({
          gun,
          shooter: -1,
          x: x - away,
          y,
          z: 0,
          rays: [
            {
              x,
              y,
              z: 0,
              met: "person",
              who,
              passed: Array.from({ length: pierced }, () => ({ x, y, z: 0, met: "wall" as const })),
            },
          ],
          step: resources.time.get().step,
        })
      },
    ),
  )

/** How many hits from `away` m kill the player, or else the one standing beside them. */
const hitsToKill = (away: number, whom: "player" | "pedestrian") => {
  const game = play({}, { cast: { peds: [standing(6)] } }),
    id = whom === "player" ? playerOf(game).id : game.world().peds[0]!.id
  for (let hits = 1; hits <= 20; hits++) {
    assert.ok(game.runtime.tick(struck(id, away)).ok)
    game.run(1)
    if (bodyOf(game, id).dead) return hits
  }
  return assert.fail("still alive after 20 hits")
}

test("a Basco 92's bullet takes 34 up close, 20 at full range and no more than it did nearer in between", () => {
  assert.deepEqual(
    [0, range / 3, range].map((d) => damageAt("basco92", d)),
    [34, 34, 20],
  )
  assert.ok(Math.abs(damageAt("basco92", (range * 2) / 3) - 27) < 1e-9)
})

test("a Basco 92 kills in 3 hits at 5 m and 5 at 25 m, the player in twice as many, give or take one, from anywhere", () => {
  assert.equal(hitsToKill(5, "pedestrian"), 3)
  assert.equal(hitsToKill(range, "pedestrian"), 5)
  for (const away of [1, 5, 9, 12, 16, 20, range]) {
    const [theirs, ours] = [hitsToKill(away, "pedestrian"), hitsToKill(away, "player")]
    assert.ok(Math.abs(ours - 2 * theirs) <= 1, `${away} m: ${theirs} and ${ours}`)
  }
})

test("shot three times from 5 m, someone staggers back each time, then dies where a car's victim would", () => {
  const game = play(
    {
      mouse: [
        { frame: 0, press: ["secondary"] },
        ...[12, 12 + 2 * INTERVAL, 12 + 4 * INTERVAL].flatMap((frame) => click(frame)),
      ],
    },
    { cast: { peds: [standing(5)] } },
  )
  const id = game.world().peds[0]!.id,
    before = bodyOf(game, id).pose
  game.run(14)
  const once = bodyOf(game, id)
  assert.deepEqual([once.health, once.move, once.dead], [66, "stagger", false])
  game.run(2 * INTERVAL - 2)
  const pushed = bodyOf(game, id)
  const along = (p: { readonly x: number; readonly y: number }) =>
    (p.x - before.x) * Ops.cos(ON_BATTISTI.angle) + (p.y - before.y) * Ops.sin(ON_BATTISTI.angle)
  assert.ok(along(pushed.pose) > 0.1, `pushed ${along(pushed.pose)} m`)
  assert.equal(pushed.move, undefined, "on their feet again")
  game.run(2 * INTERVAL + 4)
  const dead = bodyOf(game, id)
  assert.deepEqual([dead.health, dead.dead, dead.move], [0, true, undefined])
  assert.equal(game.world().peds.find((ped) => ped.id === id)?.down, true)
  game.run(s(3))
  assert.equal(bodyOf(game, id).dead, true)
  assert.equal(game.world().score.knocked, 0)
})

test("a bullet that kills the player ends the game as a crash does, and they come back whole", () => {
  const game = play(),
    { id } = playerOf(game)
  for (let hit = 0; hit < 6; hit++) {
    assert.ok(game.runtime.tick(struck(id, 5)).ok)
    game.run(1)
  }
  assert.deepEqual([game.view()?.mode, game.view()?.health], ["dead", 0])
  assert.equal(game.view()?.knockedOut, undefined)
  game.run(s(6))
  assert.deepEqual([game.view()?.mode, game.view()?.health], ["foot", undefined])
})

test("a bullet passes by a child and hits the grown-up behind them", () => {
  const game = play(
    { mouse: [{ frame: 0, press: ["secondary"] }, ...click(12)] },
    { cast: { peds: [standing(4, { ...LOOK, age: "kid", height: 1.2 }), standing(8)] } },
  )
  const [child, adult] = game.world().peds.map(({ id }) => id)
  game.run(14)
  assert.equal(bodyOf(game, child!).health, FULL_HEALTH)
  assert.equal(bodyOf(game, adult!).health, 66)
})

test("a shot animal bolts from the shooter, and dies at no health", () => {
  // A cow of size 1 is as tall as the muzzle is high: on a street that falls by a centimetre the bullet clears its back.
  const cow = animal({ species: "cow", coat: 0x6b4a2e, patch: 0x6b4a2e, size: 1.1 }, ahead(8))
  const game = play(
    { mouse: [{ frame: 0, press: ["secondary"] }, ...click(12)] },
    { cast: { animals: [cow] } },
  )
  const { id } = game.world().animals[0]!
  game.run(14)
  assert.deepEqual([bodyOf(game, id).health, bodyOf(game, id).mood], [66, "flee"])
  for (let hit = 0; hit < 2; hit++) {
    assert.ok(game.runtime.tick(struck(id, 5)).ok)
    game.run(1)
  }
  assert.deepEqual([bodyOf(game, id).health, bodyOf(game, id).dead], [0, true])
})

test("a bullet taken opens the ring of a raised gun by 3°, once", () => {
  const game = play({ mouse: [{ frame: 0, press: ["secondary"] }] })
  game.run(30)
  assert.ok(game.runtime.tick(struck(playerOf(game).id, 5)).ok)
  game.run(2)
  assert.equal(game.held().aiming?.heat, 3)
  assert.ok(ringOf(game) >= aimed + 3)
  game.run(10)
  assert.ok(game.held().aiming!.heat < 3, "and it closes")
})

test("health waits 10 s without a hit, then climbs 5 a second to 50 and stops there; over 50 it stays", () => {
  const game = play()
  assert.ok(game.runtime.tick(leftWith(20)).ok)
  game.run(s(9.9))
  assert.equal(game.view()?.health, 20)
  game.run(s(13) - s(9.9))
  assert.ok(Math.abs(game.view()!.health! - 35) <= 1, `${game.view()?.health} at 13 s`)
  game.run(s(16) - s(13))
  assert.equal(game.view()?.health, 50)
  game.run(s(20))
  assert.equal(game.view()?.health, 50)

  const well = play()
  assert.ok(well.runtime.tick(leftWith(60)).ok)
  well.run(s(20))
  assert.equal(well.view()?.health, 60)
})

test("a hit restarts the wait", () => {
  const game = play()
  assert.ok(game.runtime.tick(leftWith(40)).ok)
  game.run(s(9))
  assert.ok(game.runtime.tick(struck(playerOf(game).id, 5)).ok)
  game.run(s(9.9))
  assert.equal(game.view()?.health, 23)
  game.run(s(6.2))
  assert.equal(game.view()?.health, 50)
})

test("without guns no blow's step is kept, and health never comes back", () => {
  const punched = (gunplay: boolean) => {
    const game = start(press(0, "punch"), [ON_BATTISTI, { peds: [standing(0.81)] }], {
      alone: true,
      gunplay,
    })
    const { id } = game.world().peds[0]!
    game.run(15)
    return bodyOf(game, id)
  }
  assert.deepEqual([punched(false).health, punched(false).hit], [82, undefined])
  assert.equal(punched(true).health, 82)
  assert.ok(punched(true).hit !== undefined)
})

test("a game saved as someone staggers from a bullet plays on alike when it is loaded", () => {
  const scene = { cast: { peds: [standing(5)] } },
    game = play({}, scene),
    { id } = game.world().peds[0]!
  assert.ok(game.runtime.tick(leftWith(20, s(9.9)), struck(id, 5)).ok)
  game.run(3)
  assert.equal(bodyOf(game, id).move, "stagger")
  const again = play({}, scene)
  assert.ok(again.runtime.restore(jsonSave(game.runtime)).ok)
  game.run(s(2))
  again.run(s(2))
  assert.deepEqual(again.runtime.inspect(Bodies), game.runtime.inspect(Bodies))
  assert.ok(playerOf(again).health > 20)
})

test("each garden wall or car a bullet went through halves what it takes", () => {
  const left = (pierced: number) => {
    const game = play({}, { cast: { peds: [standing(6)] } }),
      { id } = game.world().peds[0]!
    assert.ok(game.runtime.tick(struck(id, 5, "motosega42", pierced)).ok)
    game.run(1)
    return bodyOf(game, id).health
  }
  assert.deepEqual([0, 1, 2].map(left), [64, 82, 91])
})
