import assert from "node:assert/strict"
import { test } from "node:test"

import { Vec2 } from "@typeonce/ritmo-math"

import { midpointOf } from "../edges.ts"
import { graph, vergeOf } from "../map/index.ts"
import {
  inFile,
  insideRailing,
  isWalkEdge,
  laneOf,
  lanePoint,
  laneSide,
  roadOf,
  walkIndex,
  walkPoint,
  walkSide,
} from "../route.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { VEHICLES } from "../vehicles.ts"
import { bridgeWalks, faultsOver } from "./bridge-walks.ts"
import { GRAGNOLA } from "./spots.ts"

/** Via Borgo Lucido's bridge over the Lucido in Gragnola, by geometry: the walk edge nearest (-1832, 3305). */
const BORGO = walkIndex.nearest(-1832, 3305)

// Regression (#478): a walker kept to the verge 0.8 m past the carriageway's edge, where the drawn deck ends 0.4 m past it.
test("walkSide: on a bridge people walk inside the railings; off it, on the verge, and on a footbridge near its middle", () => {
  const road = roadOf(BORGO)
  assert.ok(road.bridge === true && road.name === "Via Borgo Lucido")
  assert.ok(
    walkSide(road) + PERSON_RADIUS < road.w / 2 + 0.25,
    `${walkSide(road)} m off the middle`,
  )
  assert.equal(walkSide({ ...road, bridge: undefined }), vergeOf(road.cls, road.w))
  assert.equal(walkSide({ ...road, cls: "path", w: 1.5 }), vergeOf("path", 1.5))
  // A verge the build pulls in off the railway holds on a bridge too where it is the nearer.
  assert.equal(walkSide({ ...road, verge: 1 }), 1)
  assert.equal(walkSide({ ...road, verge: 9 }), walkSide(road))
})

test("bridges: round Gragnola everyone who crosses a road bridge, by any way on and off, walks on its deck and through no railing", () => {
  const near = (edge: number) => {
    const a = graph.edgeA(edge)
    return Vec2.distance({ x: graph.nodeX(a), y: graph.nodeY(a) }, GRAGNOLA) < 1500
  }
  const { walked, faults } = faultsOver(bridgeWalks(near))
  assert.ok(walked >= 8, `${walked} walks`)
  assert.deepEqual(faults, [])
})

test("walkPoint: the line leaves the verge before a bridge and is inside its railings a metre short of it, with no jump", () => {
  const lane = laneOf(BORGO, true)
  const ends = [graph.edgeA(BORGO), graph.edgeB(BORGO)].flatMap((node) =>
    graph
      .edgesAt(node)
      .filter((e) => roadOf(e).bridge !== true && walkSide(roadOf(e)) > walkSide(roadOf(BORGO)))
      .map((edge) => ({ edge, forward: graph.edgeB(edge) === node })),
  )
  assert.ok(ends.length > 0 && lane.length > 0, "a way onto the bridge")
  for (const step of ends) {
    const on = laneOf(step.edge, step.forward),
      side = walkSide(roadOf(step.edge)),
      way = { ...step, side }
    const off = (along: number) => {
      const p = walkPoint(way, on, along)
      return (p.x - on.x) * on.rx + (p.y - on.y) * on.ry
    }
    assert.ok(off(on.length) <= walkSide(roadOf(BORGO)) + 1e-3, `${off(on.length)} m at the bridge`)
    assert.ok(
      Math.abs(off(on.length) - off(Math.max(0, on.length - 1))) < 1e-3,
      "inside a metre short of it",
    )
    for (let s = 0.1; s <= on.length; s += 0.1)
      assert.ok(Math.abs(off(s) - off(s - 0.1)) < 0.05, `a jump at ${s.toFixed(1)} m`)
    assert.ok(inFile(way, on.length), "in single file at the bridge")
  }
})

test("insideRailing: who would stand past a bridge's railing stands on the line inside it; anyone else where they would", () => {
  const lane = laneOf(BORGO, true),
    most = walkSide(roadOf(BORGO)),
    inside = lanePoint(lane, 2, most - 0.5),
    past = insideRailing(BORGO, lanePoint(lane, 2, -most - 1))
  assert.equal(insideRailing(BORGO, inside), inside)
  assert.ok(Vec2.distance(past, lanePoint(lane, 2, -most)) < 1e-9)
})

test("laneSide: on a bridge wide enough for two cars, a Panda passes whoever walks inside the railing 0.5 m off or more, and an oncoming one", () => {
  const wide = graph.trafficEdges.filter((e) => {
    const { bridge, oneway, w } = roadOf(e)
    return (
      bridge === true &&
      isWalkEdge(e) &&
      oneway !== true &&
      w >= 6.5 &&
      Vec2.distance(midpointOf(e), GRAGNOLA) < 3000
    )
  })
  assert.ok(wide.length > 0)
  const half = VEHICLES.panda.width / 2
  for (const edge of wide) {
    const side = laneSide({ edge, forward: true }, "panda")
    assert.ok(
      walkSide(roadOf(edge)) - PERSON_RADIUS - side - half > 0.5,
      `edge ${edge}: a lane ${side} m off the middle`,
    )
  }
})
