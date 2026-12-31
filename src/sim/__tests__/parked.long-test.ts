import assert from "node:assert/strict"
import { test } from "node:test"

import { Clock } from "@typeonce/ritmo"
import { Vec2 } from "@typeonce/ritmo-math"

import { Dead, Down, Game, Player, Time } from "../index.ts"
import { MAP } from "../map/index.ts"
import { CARABINIERI, carOn, PARKED, PARKING, pristine, spotsWithin } from "../population/parked.ts"
import { WASTED } from "../systems/explosions.ts"
import { TRAFFIC } from "../systems/populate.ts"
import { start } from "../testing.ts"
import { VIEW_REACH } from "../view.ts"
import { go, inFirst, looks, outFrom, spotPose, START, VILLAGES } from "./parking.ts"

test("parking: driving across the map, every village has traffic and its spots their parked cars once the player nears it, new ones come out of view, and the vehicles stay within 200 parked and 20 traffic", () => {
  const game = inFirst()
  const seen = new Set(game.world().vehicles.map((v) => v.id))
  // Where the player stood before the step `check` follows, when that step jumped them.
  let jumpedFrom: Vec2.Vec2 | undefined
  const check = () => {
    const me = game.view()!.pose,
      { vehicles } = game.world()
    const traffic = vehicles.filter((v) => v.traffic).length
    assert.ok(traffic <= TRAFFIC.max, `${traffic} traffic cars`)
    assert.ok(vehicles.length - traffic <= PARKED, `${vehicles.length - traffic} parked`)
    for (const v of vehicles) {
      if (seen.has(v.id)) continue
      seen.add(v.id)
      // Out of view of the player; a car parked on a jump's step, of where they stood before it.
      const from = v.parked === undefined ? me : (jumpedFrom ?? me)
      assert.ok(
        Vec2.distance(v, from) >= VIEW_REACH,
        `a ${v.model} came ${Vec2.distance(v, from).toFixed(1)} m from the player`,
      )
    }
    jumpedFrom = undefined
  }
  let from: Vec2.Vec2 = START,
    parkedIn = 0
  for (const name of VILLAGES) {
    const village = MAP.districts.find((d) => d.name === name)!
    // From 400 m out, 50 m every half second, on the way from the last village.
    for (let m = 400; m >= 0; m -= 50) {
      jumpedFrom = game.view()!.pose
      go(game, outFrom(village, from, m), 30, check)
    }
    game.run(60, check)
    const { vehicles } = game.world()
    // Each spot the seed parks a car on (`carOn`) holds it. A hamlet's few spots may hold none, at about 0.27 each: on seed 1
    // Tenerano's 8 hold none, since spots are kept by their own place (they were 13).
    const held = spotsWithin(village, PARKING.fill[1]).filter((i) => carOn(1, i) !== undefined)
    for (const i of held)
      assert.ok(
        vehicles.some((v) => v.parked === i),
        `spot ${i} in ${name} holds the seed's car`,
      )
    if (held.length > 0) parkedIn++
    assert.ok(
      vehicles.some((v) => v.traffic && Vec2.distance(v, village) <= TRAFFIC.despawn),
      `traffic in ${name}`,
    )
    assert.ok(
      vehicles
        .filter((v) => v.parked !== undefined && pristine(v.parked, v, v.damage))
        .every((v) => Vec2.distance(v, village) <= PARKING.despawn),
      `in ${name}, every untouched parked car is within ${PARKING.despawn} m`,
    )
    from = village
  }
  assert.ok(parkedIn >= VILLAGES.length - 1, `parked cars in ${parkedIn} villages`)
  const carabinieri = game.world().vehicles.filter((v) => v.model === "carabinieri")
  assert.deepEqual(
    carabinieri.map((v) => [v.x, v.y]),
    CARABINIERI.map((i) => [spotPose(i).x, spotPose(i).y]),
    "the Carabinieri stay at their station",
  )
})

/** Kills the player where they stand, `WASTED` ago (`runtime.tick` it), so `Respawn` brings them back at the start the next step. */
const died = Game.Schedule(
  Game.System(
    "Test/Died",
    {
      queries: { player: Game.Query({ selection: {}, with: [Player] }) },
      resources: { time: Game.System.readResource(Time) },
      commands: Game.System.commands(Game.System.inserts(Down, Dead)),
    },
    ({ queries, resources, commands }) => {
      const since = resources.time.get().step - Clock.steps(WASTED)
      for (const { entity } of queries.player.each())
        commands.insert(entity, [Down, { until: since }], [Dead, { since }])
    },
  ),
  Game.Schedule.applyDeferred(),
)

test("parking: the step the player jumps back to the start, by a death far away or a teleport, its spots hold the cars setup parked there, those in view included", () => {
  // A seed whose dice park a car in view of the start: seed 1 parks none of the 3 spots there.
  const seed = Array.from({ length: 20 }, (_, i) => i + 1).find((s) =>
    spotsWithin(START, VIEW_REACH).some((i) => carOn(s, i) !== undefined),
  )
  assert.ok(seed !== undefined, "no seed parks a car in view of the start")
  const game = start([], undefined, { seed })
  game.run(1)
  const parked = looks(game, START)
  const away = { x: START.x + 900, y: START.y, angle: 0 }
  for (const jump of ["respawn", "teleport"]) {
    go(game, away, 60)
    assert.equal(looks(game, START).size, 0, "gone once the player is far")
    if (jump === "respawn") {
      assert.ok(game.runtime.tick(died).ok)
      game.run(1)
      assert.equal(game.view()?.mode, "foot")
    } else go(game, START, 1)
    assert.ok(Vec2.distance(game.view()!.pose, START) < 1, `${jump}: at the start`)
    assert.deepEqual(looks(game, START), parked, `seed ${seed}, the step of the ${jump}`)
  }
})
