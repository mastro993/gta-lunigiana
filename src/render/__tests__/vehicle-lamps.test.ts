import assert from "node:assert/strict"
import { test } from "node:test"

import { Color } from "three"

import { isTrafficEdge } from "../../sim/edges.ts"
import { graph } from "../../sim/map/index.ts"
import { alongLane, endNode, laneOf, lanePoint, type Step } from "../../sim/route.ts"
import { BATTISTI, straightOn } from "../../sim/testing.ts"
import { VEHICLE_MODELS, type VehicleModel, VEHICLES } from "../../sim/vehicles.ts"
import { vehicleNode } from "../actors.ts"
import { solidMaterial } from "../geometry.ts"
import { PALETTE } from "../palette.ts"
import { LAMP_ROLE } from "../sky/glow.ts"
import { shownProxy } from "../testing.ts"
import { blinkLit, SIGNAL, signalOf } from "../vehicle-lamps.ts"

/**
 * How far a model's lowest gear stands proud of the faces its lamps sit on (m): the tractor's front weight 0.16 m ahead of its
 * bonnet's nose, its three-point hitch 0.4 m behind its cab and rear wings. Every other model's lamps sit on its ends.
 */
const PROUD: Partial<Record<VehicleModel, { readonly front: number; readonly back: number }>> = {
  tractor: { front: 0.16, back: 0.4 },
}

test("every vehicle model has white head lamps on its front face, red tail lamps on its back and amber indicators at both ends of each side, inside its x-ray box", () => {
  const white = new Color(PALETTE.marbleWhite),
    red = new Color(PALETTE.signalRed)
  for (const model of VEHICLE_MODELS) {
    const node = vehicleNode(model, 0x3d6155, solidMaterial),
      lamps = node.lamps.geometry,
      half = VEHICLES[model].length / 2,
      { front, back } = PROUD[model] ?? { front: 0, back: 0 }
    const position = lamps.getAttribute("position"),
      color = lamps.getAttribute("color"),
      role = lamps.getAttribute("lamp")
    const count = { head: 0, tail: 0, left: { front: 0, back: 0 }, right: { front: 0, back: 0 } }
    for (let i = 0; i < position.count; i++) {
      const is = (c: Color) =>
        Math.abs(color.getX(i) - c.r) +
          Math.abs(color.getY(i) - c.g) +
          Math.abs(color.getZ(i) - c.b) <
        1e-6
      const x = position.getX(i),
        z = position.getZ(i),
        atFront = x > half - front - 0.1,
        atBack = x < -half + back + 0.1
      assert.ok(atFront || atBack, `${model}: lamps only on its ends`)
      switch (role.getX(i)) {
        case LAMP_ROLE.head:
          assert.ok(is(white) && atFront, `${model}: white head lamps at the front`)
          count.head++
          break
        case LAMP_ROLE.tail:
          assert.ok(is(red) && atBack, `${model}: red tail lamps at the back`)
          count.tail++
          break
        default: {
          const side = role.getX(i) === LAMP_ROLE.left ? "left" : "right"
          assert.equal(role.getX(i), LAMP_ROLE[side])
          assert.ok(!is(white) && !is(red), `${model}: indicators neither white nor red`)
          assert.ok(
            side === "right" ? z > 0.1 : z < -0.1,
            `${model}: the ${side} indicator on its side`,
          )
          count[side][atFront ? "front" : "back"]++
        }
      }
    }
    assert.ok(count.head > 0 && count.tail > 0, `${model}: head and tail lamps`)
    for (const side of ["left", "right"] as const)
      assert.ok(
        count[side].front > 0 && count[side].back > 0,
        `${model}: ${side} indicators front and back`,
      )
    assert.equal(node.lamps.parent, node.body, "they ride on the body (its cg offset)")
    node.showXray(true)
    const box = shownProxy(node)!.geometry
    box.computeBoundingBox()
    lamps.computeBoundingBox()
    assert.ok(box.boundingBox!.containsBox(lamps.boundingBox!), `${model}: inside the x-ray box`)
  }
})

// The junction east down Via Cesare Battisti past BATTISTI, found by geometry: a turn off to the left and one to the right
// (about 67° and 49° off the approach), and a oneway on about straight (20°).
const APPROACH = straightOn(BATTISTI),
  JUNCTION = endNode(APPROACH.edge, APPROACH.forward),
  IN = laneOf(APPROACH.edge, APPROACH.forward),
  HEADING = Math.atan2(IN.dy, IN.dx)
const exits = graph
  .edgesAt(JUNCTION)
  .filter((edge) => edge !== APPROACH.edge && isTrafficEdge(edge))
  .map((edge): Step => ({ edge, forward: graph.edgeA(edge) === JUNCTION }))
const turnTo = (step: Step) => {
  const out = laneOf(step.edge, step.forward)
  return Math.atan2(IN.dx * out.dy - IN.dy * out.dx, IN.dx * out.dx + IN.dy * out.dy)
}
const exitTurning = (from: number, to: number) => {
  const found = exits.find((step) => turnTo(step) > from && turnTo(step) < to)
  assert.ok(found, `an exit turning ${from}..${to} rad`)
  return found
}
const LEFT = exitTurning(SIGNAL.turn, Math.PI / 2),
  RIGHT = exitTurning(-Math.PI / 2, -SIGNAL.turn),
  ON = exitTurning(-SIGNAL.turn, SIGNAL.turn)
/** A car `before` m short of the junction on the approach, heading along it. */
const before = (m: number) => ({ ...lanePoint(IN, IN.length - m, 1.5), angle: HEADING })

test("a traffic car signals within 30 m of a junction where its next edge turns off by over 30°, on that side", () => {
  assert.ok(
    IN.length < SIGNAL.reach,
    "the approach is shorter than the signal's reach: all of it signals",
  )
  assert.deepEqual(signalOf(undefined, APPROACH, LEFT, before(15)), {
    node: JUNCTION,
    side: "left",
  })
  assert.deepEqual(signalOf(undefined, APPROACH, RIGHT, before(15)), {
    node: JUNCTION,
    side: "right",
  })
  assert.equal(signalOf(undefined, APPROACH, ON, before(15)), undefined, "going on about straight")
  assert.equal(
    signalOf(undefined, APPROACH, LEFT, before(SIGNAL.reach + 1)),
    undefined,
    "farther than 30 m",
  )
  assert.equal(
    graph.edgesAt(endNode(BATTISTI.edge, BATTISTI.forward)).filter((e) => isTrafficEdge(e)).length,
    2,
    "BATTISTI ends at a bend in one road",
  )
  const next = APPROACH,
    onBattisti = laneOf(BATTISTI.edge, BATTISTI.forward)
  assert.equal(
    signalOf(undefined, BATTISTI, next, {
      ...lanePoint(onBattisti, onBattisti.length - 5, 1.5),
      angle: Math.atan2(onBattisti.dy, onBattisti.dx),
    }),
    undefined,
    "no junction, no signal",
  )
})

test("a traffic car keeps signalling past the junction until it has turned, and only the turn it signalled", () => {
  const was = signalOf(undefined, APPROACH, LEFT, before(3))!
  const out = laneOf(LEFT.edge, LEFT.forward),
    exit = Math.atan2(out.dy, out.dx)
  // Its route moved on to the exit a few metres short of the node: it still heads the approach's way.
  const turning = { ...lanePoint(out, -3, 1.5), angle: HEADING }
  assert.ok(alongLane(out, turning.x, turning.y) < 0)
  assert.deepEqual(signalOf(was, LEFT, { edge: 0, forward: true }, turning), was, "mid-turn")
  assert.equal(
    signalOf(undefined, LEFT, { edge: 0, forward: true }, turning),
    undefined,
    "nothing signalled before",
  )
  const halfway = { ...lanePoint(out, 2, 1.5), angle: (HEADING + exit) / 2 }
  assert.deepEqual(signalOf(was, LEFT, { edge: 0, forward: true }, halfway), was, "halfway round")
  const done = { ...lanePoint(out, 4, 1.5), angle: exit - SIGNAL.straight / 2 }
  assert.equal(signalOf(was, LEFT, { edge: 0, forward: true }, done), undefined, "it has turned")
})

test("indicators blink 60 to 120 times a minute, a texel changing at most 3 times a second, staggered car by car; steady under reduced motion", () => {
  const dt = 1 / 600
  for (const seed of [1, 7, 42]) {
    let flashes = 0,
      changes = 0,
      worst = 0,
      was = blinkLit(0, seed, false)
    const recent: Array<number> = []
    for (let t = dt; t <= 60; t += dt) {
      const lit = blinkLit(t, seed, false)
      if (lit !== was) {
        changes++
        if (lit) flashes++
        recent.push(t)
        while (recent[0]! <= t - 1) recent.shift()
        worst = Math.max(worst, recent.length)
      }
      was = lit
    }
    assert.ok(flashes >= 60 && flashes <= 120, `${flashes} a minute`)
    assert.ok(changes > 0 && worst <= 3, `${worst} changes in a second`)
  }
  const phases = new Set([1, 2, 3, 4, 5].map((seed) => blinkLit(0.1, seed, false)))
  assert.equal(phases.size, 2, "not every car in step")
  for (let t = 0; t < 2; t += 0.05) assert.equal(blinkLit(t, 3, true), true)
})
