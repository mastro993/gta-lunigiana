import assert from "node:assert/strict"
import { test } from "node:test"

import { Color, type Object3D, Raycaster, Vector3 } from "three"

import { wrapAngle } from "../../sim/body.ts"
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
import { blinkLit, type BrakeLamp, brakeLampOf, SIGNAL, signalOf } from "../vehicle-lamps.ts"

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

/** Whether `object` and every ancestor of it is shown. */
const shown = (object: Object3D | null): boolean =>
  object === null || (object.visible && shown(object.parent))

test("every indicator shows from outside its end: a ray toward its middle along the vehicle's length meets it before the body", () => {
  for (const model of VEHICLE_MODELS) {
    const node = vehicleNode(model, 0x3d6155, solidMaterial)
    node.updateMatrixWorld(true)
    const lamps = node.lamps.geometry,
      position = lamps.getAttribute("position"),
      role = lamps.getAttribute("lamp"),
      groups = new Map<string, Array<Vector3>>()
    for (let i = 0; i < position.count; i++) {
      const r = role.getX(i)
      if (r !== LAMP_ROLE.left && r !== LAMP_ROLE.right) continue
      const at = new Vector3()
          .fromBufferAttribute(position, i)
          .applyMatrix4(node.lamps.matrixWorld),
        key = `${r === LAMP_ROLE.left ? "left" : "right"} ${position.getX(i) > 0 ? "front" : "back"}`
      groups.set(key, [...(groups.get(key) ?? []), at])
    }
    assert.equal(groups.size, 4, `${model}: four indicators`)
    for (const [key, corners] of groups) {
      const middle = corners
          .reduce((sum, corner) => sum.add(corner), new Vector3())
          .divideScalar(corners.length),
        out = new Vector3(key.endsWith("front") ? 1 : -1, 0, 0).transformDirection(
          node.matrixWorld,
        ),
        ray = new Raycaster(middle.clone().addScaledVector(out, 5), out.clone().negate())
      const hit = ray.intersectObject(node, true).find((h) => shown(h.object))
      assert.ok(
        hit?.object === node.lamps &&
          hit.face !== null &&
          hit.face !== undefined &&
          role.getX(hit.face.a) !== LAMP_ROLE.head &&
          role.getX(hit.face.a) !== LAMP_ROLE.tail,
        `${model}: its ${key} indicator shows (met ${hit === undefined ? "nothing" : hit.object === node.lamps ? "another lamp" : "the body"} first)`,
      )
    }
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
/** The heading of `step`'s lane (rad, CCW from east). */
const headingOf = (step: Step) => {
  const lane = laneOf(step.edge, step.forward)
  return Math.atan2(lane.dy, lane.dx)
}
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
    exit: headingOf(LEFT),
  })
  assert.deepEqual(signalOf(undefined, APPROACH, RIGHT, before(15)), {
    node: JUNCTION,
    side: "right",
    exit: headingOf(RIGHT),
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

/** The steps leaving `node` by traffic edges, but `by`. */
const stepsFrom = (node: number, by: number): Array<Step> =>
  graph
    .edgesAt(node)
    .filter((edge) => edge !== by && isTrafficEdge(edge))
    .map((edge) => ({ edge, forward: graph.edgeA(edge) === node }))
/** The turn from `from`'s lane onto `to`'s (rad, CCW positive). */
const turnOf = (from: Step, to: Step) => wrapAngle(headingOf(to) - headingOf(from))
const isJunction = (node: number) => stepsFrom(node, -1).length >= 3
/** The side `to` lies off the heading `from`, beyond `SIGNAL.straight` (rad). */
const sideOf = (from: number, to: number) => {
  const turn = wrapAngle(to - from)
  return Math.abs(turn) <= SIGNAL.straight ? undefined : turn > 0 ? "left" : "right"
}

// Found by geometry: a turn at a junction out by an edge under 4 m long, whose far end is a junction where the route turns
// the other way. The traffic AI moves its route on within 4 m of a node, so it can hop past such an edge mid-turn.
const SHORT = (() => {
  for (let node = 0; node < graph.nodeCount; node++) {
    if (!isJunction(node)) continue
    for (const into of stepsFrom(node, -1).map((s) => ({ edge: s.edge, forward: !s.forward })))
      for (const exit of stepsFrom(node, into.edge)) {
        const far = endNode(exit.edge, exit.forward)
        if (
          graph.edgeLength(exit.edge) >= 4 ||
          !isJunction(far) ||
          Math.abs(turnOf(into, exit)) < 0.6
        )
          continue
        const onward = stepsFrom(far, exit.edge).find(
          (step) =>
            Math.abs(turnOf(exit, step)) > 0.6 &&
            Math.sign(turnOf(exit, step)) !== Math.sign(turnOf(into, exit)),
        )
        if (onward !== undefined) return { into, exit, onward }
      }
  }
  return undefined
})()

test("a signalled turn holds until it is made, though the route hops past a short exit edge to a junction turning the other way", () => {
  assert.ok(SHORT, "a junction left by a short edge to a turn the other way")
  const { into, exit, onward } = SHORT,
    lane = laneOf(into.edge, into.forward),
    heading = headingOf(into),
    was = signalOf(undefined, into, exit, {
      ...lanePoint(lane, lane.length - 3, 1.5),
      angle: heading,
    })
  assert.ok(was, "it signals the first turn")
  const short = laneOf(exit.edge, exit.forward),
    start = { ...lanePoint(short, -2, 1.5), angle: heading }
  assert.deepEqual(signalOf(was, exit, onward, start), was, "on the short edge, not yet turning")
  const after = laneOf(onward.edge, onward.forward)
  assert.deepEqual(
    signalOf(
      was,
      onward,
      { edge: 0, forward: true },
      { ...lanePoint(lane, lane.length - 1, 1.5), angle: heading },
    ),
    was,
    "two hops on a metre short of the junction, the turn still not made",
  )
  // It cuts across the short edge and settles on the one after, never taking the short edge's heading.
  const across = { ...lanePoint(after, 2, 1.5), angle: headingOf(onward) }
  assert.equal(
    sideOf(across.angle, was.exit),
    was.side,
    "the short edge's heading still lies off to the signalled side",
  )
  assert.notEqual(
    signalOf(was, onward, { edge: 0, forward: true }, across)?.node,
    was.node,
    "past the junction, lined up with its lane: the turn is made",
  )
  const made = { ...lanePoint(short, short.length / 2, 1.5), angle: headingOf(exit) }
  assert.deepEqual(
    signalOf(was, exit, onward, made),
    {
      node: endNode(exit.edge, exit.forward),
      side: was.side === "left" ? "right" : "left",
      exit: headingOf(onward),
    },
    "the turn made, the next junction's turn signals",
  )
})

/**
 * The brake lamps shown over `throttles` (one a frame, 60 frames a second) at `speed` m/s, and the most times they changed
 * within one second.
 */
const brakeLamps = (throttles: ReadonlyArray<number>, speed: number) => {
  let shown: BrakeLamp | undefined,
    worst = 0
  const lit: Array<boolean> = [],
    changes: Array<number> = []
  throttles.forEach((throttle, frame) => {
    const now = frame / 60,
      was = shown?.lit ?? false
    shown = brakeLampOf(shown, throttle, speed, now)
    lit.push(shown.lit)
    if (shown.lit !== was) {
      changes.push(now)
      while (changes[0]! <= now - 1) changes.shift()
      worst = Math.max(worst, changes.length)
    }
  })
  return { lit, worst }
}

test("brake lamps light the frame the driver brakes, stay dark through a cruising driver's dither, and change at most 3 times a second", () => {
  assert.equal(brakeLamps([-1], 20).lit[0], true, "braking hard from dark: lit at once")
  assert.equal(brakeLamps([0.2, 0], 20).lit.at(-1), false, "engine braking")
  assert.equal(brakeLamps([1], 20).lit[0], false, "the throttle with the motion: dark")
  const dither = Array.from({ length: 600 }, (_, i) =>
    i % 7 === 3 ? -0.0004 : 0.001 * Math.sin(i),
  )
  assert.ok(!brakeLamps(dither, 12).lit.some(Boolean), "cruising: never lit")
  const dabs = Array.from({ length: 300 }, (_, i) => (i % 5 < 2 ? 1 : -0.1))
  const corner = brakeLamps(dabs, 5)
  assert.ok(corner.lit.slice(30).every(Boolean), "a corner's dabs: steadily lit")
  const released = brakeLamps(
    Array.from({ length: 120 }, (_, i) => (i < 60 ? -1 : 0.3)),
    15,
  )
  assert.equal(released.lit.at(-1), false, "dark again within a second of letting go")
  let seed = 7
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  for (const run of [0, 1, 2]) {
    const throttles = Array.from({ length: 1200 }, () => (random() * (run + 1)) / 3)
    assert.ok(
      brakeLamps(throttles, 10).worst <= 3,
      `random pedal ${run}: at most 3 changes a second`,
    )
  }
  assert.ok(brakeLamps(dabs, 5).worst <= 3)
  const late = brakeLampOf(undefined, -1, 20, 100)
  assert.equal(
    brakeLampOf(late, 0.3, 20, 2).lit,
    false,
    "sim time gone back (a replay): the old timings do not hold them",
  )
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
