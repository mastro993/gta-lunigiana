import assert from "node:assert/strict"
import { test } from "node:test"

import { HostClock } from "@typeonce/ritmo"
import { Determinism } from "@typeonce/ritmo-devtools"
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { wheelsAt } from "../chassis.ts"
import { Game, PlayerInput, makeRuntime, SetClock, setup, update } from "../index.ts"
import { roadsNear } from "../map/__tests__/vectors-near.ts"
import { atGrade, groundZ, roadLevel } from "../map/ground.ts"
import { graph, MAP } from "../map/index.ts"
import { alongLane, edgeIndex, laneOf, lanePoint, roadOf } from "../route.ts"
import { scripted } from "../testing-controls.ts"
import { flood, rolling, stage, start } from "../testing.ts"
import { VEHICLES } from "../vehicles.ts"
import { waterAt, waterOver } from "../water/rivers.ts"
import { MEAN, SPATE } from "./flows.ts"
import { SWIM, swimCast } from "./lucido.ts"

test("determinism: swimming, wading and a car afloat in a spate replay bit for bit", () => {
  const result = Determinism.check(
    ({ hostClock }) => {
      const made = makeRuntime({
        seed: 5,
        services: Game.Runtime.services(Game.Runtime.service(PlayerInput, scripted(SWIM))),
        debug: { hostClock },
      })
      if (!made.ok) throw new Error(JSON.stringify(made.error))
      const ready = made.value.tick(setup, stage(...swimCast()), flood(SPATE))
      if (!ready.ok) throw new Error(JSON.stringify(ready.error))
      // A minute a step: the spate drains as it runs.
      made.value.send(SetClock, { rate: 60 })
      return { runtime: made.value, schedules: { update } }
    },
    { schedule: "update", frames: 600, hostClock: HostClock.test() },
  )
  assert.deepEqual(result, { ok: true, frames: 600 })
})

/**
 * The two bores of the A15's Punta Monte tunnel, each where a stream runs over it: on the tunnel road nearest a rough point of
 * either bore, the point nearest it with water over the floor, heading the way the traffic does.
 */
const underStream = () => {
  const bored = edgeIndex(
    graph.trafficEdges.filter((e) => MAP.roads[graph.edgeRoad(e)]!.tunnel === true),
  )
  return [
    { x: -20950, y: 27540 },
    { x: -20975, y: 27550 },
  ].map((rough) => {
    const edge = bored.nearest(rough.x, rough.y),
      lane = laneOf(edge, true),
      near = alongLane(lane, rough.x, rough.y)
    for (let off = 0; off < 60; off++)
      for (const s of [near - off, near + off]) {
        const { x, y } = lanePoint(lane, s, 0),
          level = roadLevel(graph.edgeRoad(edge), x, y)
        if (level !== undefined && waterAt(x, y, level + 3, MEAN) !== undefined)
          return { edge, x, y, level, angle: Ops.atan2(lane.dy, lane.dx) }
      }
    return assert.fail("no stream over the bore")
  })
}

// Regression: the stream floated the cars in the bores off the floor, drowned their engines and threw them over the hill.
test("a car driving through a motorway tunnel under a stream stays dry on its floor", () => {
  const bores = underStream()
  assert.notEqual(roadOf(bores[0]!.edge), roadOf(bores[1]!.edge), "a bore each way")
  for (const { x, y, angle, level } of bores) {
    const floor = groundZ(x, y, level)
    assert.equal(waterOver(x, y, floor, MEAN), undefined)
    const from = { x: x - Ops.cos(angle) * 30, y: y - Ops.sin(angle) * 30, angle },
      car = rolling("panda", from, 22, 0.5, 0, groundZ(from.x, from.y, level)),
      game = start([], [{ x: x - 12, y: y - 60, angle: 0 }, { cars: [car] }], { alone: true })
    assert.ok(game.runtime.tick(flood(MEAN)).ok)
    game.run(150)
    const panda = game.world().vehicles[0]!
    assert.ok(Vec2.distance(panda, from) > 45, "through and past it")
    assert.ok(!panda.damage.drowned && Math.abs(panda.chassis.vz) < 2)
    assert.ok(Math.abs(wheelsAt(VEHICLES.panda, panda.chassis) - floor) < 3, "on its floor")
  }
})

test("a track's tunnel by the Magra is dry to its thin roof's edge; its open mouth stands in the stream over the ground there", () => {
  const wet = { under: 0, mouth: 0 }
  for (const { tunnel, w, pts, z } of roadsNear(-16020, -3851, 15)) {
    if (tunnel !== true || z === undefined || Ops.hypot(pts[0]! + 16020, pts[1]! + 3851) > 30)
      continue
    const length = Ops.hypot(pts[2]! - pts[0]!, pts[3]! - pts[1]!)
    assert.equal(w, 3)
    for (let d = 0; d < length; d += 0.5) {
      const x = pts[0]! + ((pts[2]! - pts[0]!) * d) / length,
        y = pts[1]! + ((pts[3]! - pts[1]!) * d) / length,
        floor = groundZ(x, y, z[0])
      if (waterAt(x, y, floor, MEAN) === undefined) continue
      const roofed = atGrade(x, y) > floor + 0.5
      assert.equal(waterOver(x, y, floor, MEAN) === undefined, roofed, `${d} m in`)
      wet[roofed ? "under" : "mouth"]++
    }
  }
  assert.ok(wet.under > 0 && wet.mouth > 0, JSON.stringify(wet))
})
