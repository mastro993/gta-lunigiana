import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { wrapAngle } from "../body.ts"
import type { Aim } from "../controls.ts"
import { GUNS } from "../guns.ts"
import {
  CombatMove,
  Down,
  Fighter,
  Footing,
  Game,
  type Look,
  Motion,
  Player,
  Pose,
  Time,
} from "../index.ts"
import { animal, parkedCar, pedestrian } from "../spawning.ts"
import { press } from "../testing-controls.ts"
import { BATTISTI, flood, LOOK, ON_BATTISTI } from "../testing.ts"
import { AIM_SPEED, WALK_SPEED } from "../tuning.ts"
import { LUCIDO } from "./lucido.ts"
import { ahead, click, play, ringOf } from "./shooter.ts"

const { aimed, magazine } = GUNS.basco92
const RAISED = { frame: 0, press: ["secondary"] } as const

/** What befalls the player at the next step: a blow that staggers them, hands that shake, or a fall. */
const suffer = (what: "blow" | "shaking" | "fall") =>
  Game.Schedule(
    Game.System(
      "Test/Suffer",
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
        },
        resources: { time: Game.System.readResource(Time) },
        commands: Game.System.commands(Game.System.inserts(CombatMove, Down, Fighter)),
      },
      ({ queries, resources, commands }) => {
        const since = resources.time.get().step + 1
        for (const { entity } of queries.player.each())
          if (what === "blow")
            commands.insert(entity, [CombatMove, { _tag: "stagger", since, until: since + 15 }])
          else if (what === "fall") commands.insert(entity, [Down, { until: since + 20 }])
          else commands.insert(entity, [Fighter, { health: 29, next: "left" }])
      },
    ),
    Game.Schedule.applyDeferred(),
  )

test("walking, a blow, a fast swing and low health each open the ring of a raised gun by its own amount", () => {
  const opens = (game: ReturnType<typeof play>, by: number, say: string) =>
    assert.ok(
      Math.abs(ringOf(game) - aimed - by) <= 0.05 * by,
      `${say}: ${ringOf(game) - aimed}° more, not ${by}°`,
    )
  const walks = play({ mouse: [RAISED], keys: [{ frame: 0, press: ["up"] }] })
  walks.run(40)
  opens(walks, (1.5 * AIM_SPEED) / WALK_SPEED, "a walk")

  for (const [what, by] of [
    ["blow", 3],
    ["shaking", 2],
  ] as const) {
    const hurt = play({ mouse: [RAISED] })
    hurt.run(30)
    assert.ok(hurt.runtime.tick(suffer(what)).ok)
    hurt.run(2)
    opens(hurt, by, what)
  }

  let angle = 0
  const turning = (): Aim => {
    angle += (270 * Math.PI) / 180 / 60
    return { by: "pointer", x: Ops.cos(angle) * 8, y: Ops.sin(angle) * 8, yaw: 0 }
  }
  const swings = play({ mouse: [RAISED], aimOf: turning })
  swings.run(60)
  // The ring is measured on the ground drawn under the pointer, which a slope moves a little.
  const by = ringOf(swings) - aimed
  assert.ok(by > 1.2 && by < 1.8, `a swing at 270° a second: ${by}°`)
})

test("the bullets of a magazine land all over the spread, none outside it", () => {
  const game = play({
    mouse: Array.from({ length: magazine }, (_, i) => click(10 + 60 * i)).flat(),
  })
  game.run(60 * magazine + 10)
  const { pose, gun } = game.view()!,
    straight = Ops.atan2(gun!.aim!.y - pose.y, gun!.aim!.x - pose.x)
  const off = game.heard.shots.map(
    ({ x, y, rays: [ray] }) =>
      (wrapAngle(Ops.atan2(ray!.y - y, ray!.x - x) - straight) * 180) / Math.PI,
  )
  assert.equal(off.length, magazine)
  assert.ok(
    off.every((angle) => Math.abs(angle) <= GUNS.basco92.hip + 1e-6),
    off.join(", "),
  )
  assert.ok(Math.max(...off) - Math.min(...off) > GUNS.basco92.hip, "a wide scatter")
})

/** The player aims up the street at somebody like `look` standing `d` m on, with `cast` beside, and fires once. */
const aimedAt = (
  look: Look,
  d: number,
  cast: NonNullable<Parameters<typeof play>[1]>["cast"] = {},
) => {
  const game = play(
    { mouse: [RAISED, ...click(12)] },
    {
      cast: {
        ...cast,
        peds: [
          pedestrian(
            look,
            ahead(d),
            { ...BATTISTI, side: 0 },
            { mood: "chat", until: 10_000, fx: ON_BATTISTI.x, fy: ON_BATTISTI.y },
          ),
        ],
      },
    },
  )
  const { peds, vehicles, animals } = game.world()
  game.run(14)
  const ray = game.heard.shots[0]?.rays[0]
  return { ids: { ped: peds[0]?.id, car: vehicles[0]?.id, beast: animals[0]?.id }, ray, game }
}

test("the crosshair reddens over a person, and a shot tells who it hit", () => {
  const { game, ids, ray } = aimedAt(LOOK, 15)
  assert.equal(game.view()?.gun?.aim?.person, true)
  assert.deepEqual([ray?.met, ray?.who], ["person", ids.ped])
})

test("a child is no target: the crosshair stays white over one, and the bullet passes by", () => {
  const { game, ray } = aimedAt({ ...LOOK, age: "kid", height: 1.2 }, 15)
  assert.equal(game.view()?.gun?.aim?.person, false)
  assert.notEqual(ray?.met, "person")
})

test("a parked car and an animal in the way stop the bullet", () => {
  const broadside = { ...ahead(8), angle: ON_BATTISTI.angle + Math.PI / 2 }
  const car = aimedAt(LOOK, 15, { cars: [parkedCar("panda", 0xb8312b, broadside)] })
  assert.deepEqual([car.ray?.met, car.ray?.who], ["vehicle", car.ids.car])
  const cow = aimedAt(LOOK, 15, {
    animals: [animal({ species: "cow", coat: 0x6b4a2e, patch: 0x6b4a2e, size: 1 }, broadside)],
  })
  assert.deepEqual([cow.ray?.met, cow.ray?.who], ["animal", cow.ids.beast])
})

test("there is no gun in hand knocked down, and it comes back on one's feet; in the water none either", () => {
  const falls = play({ mouse: click(8) })
  falls.run(5)
  assert.ok(falls.held().aiming !== undefined)
  assert.ok(falls.runtime.tick(suffer("fall")).ok)
  falls.run(10)
  assert.equal(falls.held().aiming, undefined)
  assert.equal(falls.heard.shots.length, 0)
  falls.run(60)
  assert.ok(falls.held().aiming !== undefined)

  const wades = play({ mouse: click(20) }, { at: { x: LUCIDO.x, y: LUCIDO.y, angle: 0 } })
  assert.ok(wades.runtime.tick(flood(0.02)).ok)
  wades.run(30)
  assert.equal(wades.held().aiming, undefined)
  assert.equal(wades.held().guns?.drawn, true)
  assert.equal(wades.heard.shots.length, 0)
})

test("grabbing a body puts the gun away, and no draw brings it back while it is dragged", () => {
  const near = ahead(0.8)
  const game = play(
    {
      keys: [
        ...press(3, "grab"),
        ...press(20, "firstGun"),
        ...press(40, "grab"),
        ...press(60, "firstGun"),
      ],
    },
    {
      cast: {
        bodies: [
          pedestrian(
            LOOK,
            near,
            { ...BATTISTI, side: 0 },
            { mood: "walk", until: 0, fx: near.x, fy: near.y },
          ),
        ],
      },
    },
  )
  game.run(10)
  assert.equal(game.view()?.dragging, true)
  assert.equal(game.held().guns?.drawn, false)
  game.run(20)
  assert.equal(game.held().guns?.drawn, false)
  game.run(40)
  assert.equal(game.view()?.dragging, false)
  assert.ok(game.held().guns?.drawn === true && game.held().aiming !== undefined)
})
