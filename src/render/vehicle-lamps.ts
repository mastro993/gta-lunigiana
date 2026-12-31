/**
 * A vehicle's lamps: each model's head, tail and indicator lamps, one shared geometry whose vertices say which lamp they are
 * (`LAMP_ROLE`), and what they show each frame. A running vehicle (traffic, the player's car, its engine alive) lights its head
 * and tail lamps at night, its brake lamps while the throttle is against its motion (`brakePedal`), and a traffic car blinks
 * its indicators toward the turn it takes at the junction ahead until it has turned (`signalOf`). The materials are in
 * `sky/glow.ts`, all one program.
 *
 * @module render/vehicle-lamps
 */
import { BoxGeometry, type BufferGeometry, Float32BufferAttribute } from "three"

import { wrapAngle } from "../sim/body.ts"
import { isTrafficEdge } from "../sim/edges.ts"
import { graph } from "../sim/map/index.ts"
import { alongLane, endNode, laneOf, type Step } from "../sim/route.ts"
import { VEHICLES, type VehicleModel } from "../sim/vehicles.ts"
import { merge, paint } from "./geometry.ts"
import { PALETTE } from "./palette.ts"
import { LAMP_ROLE } from "./sky/glow.ts"

/** The indicators' amber (sRGB hex). */
const AMBER = 0xe8902a

/**
 * When a traffic car signals: from `reach` m before the junction its edge ends at, when its next edge turns off by more than
 * `turn` rad, and on past it while its heading is still more than `straight` rad off its new edge, within `past` m of the
 * junction. The indicators blink once every `period` s, lit half of it: 80 a minute, so a texel changes 2.7 times a second,
 * under the 3 of WCAG 2.3.1.
 */
export const SIGNAL = {
  reach: 30,
  turn: Math.PI / 6,
  straight: 0.2,
  past: 20,
  period: 0.75,
} as const

/** A lamp box on a front or back face: centre x, bottom y, z (its centre's offset to the right, m), width and height. */
interface Lamp {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly w: number
  readonly h: number
}
/** A model's head lamps (on its front face) and tail lamps (on its back face): a pair at ±z, or one in the middle at z 0. */
interface Lamps {
  readonly head: Lamp
  readonly tail: Lamp
}
const lamp = (x: number, y: number, z: number, w: number, h: number): Lamp => ({ x, y, z, w, h })

/** Head and tail lamps per model, standing 3 cm proud of the body. */
const VEHICLE_LAMPS = {
  panda: () => {
    const { length: l, width: w } = VEHICLES.panda
    return {
      head: lamp(l / 2, 0.75, w * 0.32, 0.3, 0.16),
      tail: lamp(-l / 2, 0.8, w * 0.36, 0.24, 0.14),
    }
  },
  ape: () => {
    const { length: l, width: w } = VEHICLES.ape
    return {
      head: lamp(l * 0.49, 0.62, 0, 0.22, 0.16),
      tail: lamp(-l * 0.48, 0.72, w / 2 - 0.06, 0.12, 0.12),
    }
  },
  truck: () => {
    const { length: l, width: w } = VEHICLES.truck
    return {
      head: lamp(l / 2, 0.8, w * 0.36, 0.3, 0.16),
      tail: lamp(-l / 2, 0.92, w * 0.4, 0.26, 0.14),
    }
  },
  // Round head lamps; tall tail lamps.
  cinquecento: () => {
    const { length: l, width: w } = VEHICLES.cinquecento
    return {
      head: lamp(l / 2, 0.7, w * 0.3, 0.2, 0.2),
      tail: lamp(-l / 2, 0.7, w * 0.36, 0.16, 0.22),
    }
  },
  // Long swept head lamps; tall tail lamps up the hatch's sides.
  punto: () => {
    const { length: l, width: w } = VEHICLES.punto
    return {
      head: lamp(l / 2, 0.72, w * 0.33, 0.36, 0.13),
      tail: lamp(-l / 2, 0.72, w * 0.4, 0.14, 0.3),
    }
  },
  duster: () => {
    const { length: l, width: w } = VEHICLES.duster
    return {
      head: lamp(l / 2, 0.88, w * 0.34, 0.32, 0.14),
      tail: lamp(-l / 2, 0.92, w * 0.4, 0.22, 0.16),
    }
  },
  // Wide, low tail lamps across the estate's tailgate.
  tipo: () => {
    const { length: l, width: w } = VEHICLES.tipo
    return {
      head: lamp(l / 2, 0.72, w * 0.33, 0.36, 0.12),
      tail: lamp(-l / 2, 0.78, w * 0.34, 0.36, 0.12),
    }
  },
  // Low head lamps; tall, narrow tail lamps up the rear corners.
  van: () => {
    const { length: l, width: w } = VEHICLES.van
    return {
      head: lamp(l / 2, 0.72, w * 0.34, 0.34, 0.16),
      tail: lamp(-l / 2, 0.85, w * 0.45, 0.14, 0.6),
    }
  },
  // Head lamps in the bonnet's nose, over the front weight; tail lamps under the back of the rear wings, clear of the wheels.
  tractor: () => {
    const { length: l } = VEHICLES.tractor,
      rear = VEHICLES.tractor.wheels.find((wheel) => !wheel.steered)!
    return {
      head: lamp(l / 2 - 0.16, 1.1, 0.24, 0.16, 0.12),
      tail: lamp(rear.x - 0.68, 1.3, rear.y + 0.1, 0.14, 0.12),
    }
  },
  // Head lamps low in the front's corners; tall tail lamps up the back's.
  bus: () => {
    const { length: l, width: w } = VEHICLES.bus
    return {
      head: lamp(l / 2, 0.6, w * 0.38, 0.4, 0.18),
      tail: lamp(-l / 2, 0.9, w * 0.44, 0.18, 0.7),
    }
  },
  carabinieri: () => {
    const { length: l, width: w } = VEHICLES.carabinieri
    return {
      head: lamp(l / 2, 0.7, w * 0.32, 0.34, 0.16),
      tail: lamp(-l / 2, 0.78, w * 0.35, 0.3, 0.14),
    }
  },
} as const satisfies Record<VehicleModel, () => Lamps>

/** An indicator's size (m): at least this wide, and this tall, a texel or more at every zoom; it stands this far under its lamp. */
const INDICATOR = { w: 0.1, h: 0.1, gap: 0.02 } as const

/**
 * The indicators beside `lamp` on a `width` m wide model: under the outer half of each lamp of a pair, or either side of a
 * middle one, in its face's plane. Right first.
 */
const indicatorsBy = (at: Lamp, width: number): readonly [Lamp, Lamp] => {
  const right =
    at.z === 0
      ? lamp(at.x, at.y, width * 0.45 - INDICATOR.w, INDICATOR.w, INDICATOR.h)
      : lamp(
          at.x,
          at.y - INDICATOR.gap - INDICATOR.h,
          at.z + at.w / 2 - Math.max(at.w / 2, INDICATOR.w) / 2,
          Math.max(at.w / 2, INDICATOR.w),
          INDICATOR.h,
        )
  return [right, { ...right, z: -right.z }]
}

/** `at`'s boxes (a pair, or one at z 0) painted `hex`, each vertex marked `role`; `mirror` false keeps only the one at `at.z`. */
const boxes = (at: Lamp, hex: number, role: number, mirror = true): Array<BufferGeometry> =>
  (at.z === 0 || !mirror ? [at.z] : [at.z, -at.z]).map((z) => {
    const geometry = paint(
      new BoxGeometry(0.06, at.h, at.w).translate(at.x, at.y + at.h / 2, z),
      hex,
    )
    const count = geometry.getAttribute("position").count
    return geometry.setAttribute(
      "lamp",
      new Float32BufferAttribute(new Float32Array(count).fill(role), 1),
    )
  })

/** A model's lamps, each vertex marked with its role: white head lamps, red tail lamps, amber indicators front and back. */
const lampPieces = (model: VehicleModel): Array<BufferGeometry> => {
  const { head, tail } = VEHICLE_LAMPS[model](),
    { width } = VEHICLES[model]
  return [
    ...boxes(head, PALETTE.marbleWhite, LAMP_ROLE.head),
    ...boxes(tail, PALETTE.signalRed, LAMP_ROLE.tail),
    ...[head, tail].flatMap((at) => {
      const [right, left] = indicatorsBy(at, width)
      return [
        ...boxes(right, AMBER, LAMP_ROLE.right, false),
        ...boxes(left, AMBER, LAMP_ROLE.left, false),
      ]
    }),
  ]
}

const lampGeometry = new Map<VehicleModel, BufferGeometry>()
/** A model's lamps, built once and shared by every vehicle of the model (never disposed). */
export const lampsOf = (model: VehicleModel): BufferGeometry => {
  let geometry = lampGeometry.get(model)
  if (geometry === undefined) lampGeometry.set(model, (geometry = merge(lampPieces(model))))
  return geometry
}

/** Whether a node is a junction a driver signals at: three traffic edges or more meet there (not a bend in one road). */
const junction = (node: number): boolean =>
  graph.edgesAt(node).filter((edge) => isTrafficEdge(edge)).length >= 3

/** The side toward which the heading `from` turns to `to` (rad, CCW from east), or none within `within` rad of straight on. */
const sideOf = (from: number, to: number, within: number): "left" | "right" | undefined => {
  const turn = wrapAngle(to - from)
  return Math.abs(turn) <= within ? undefined : turn > 0 ? "left" : "right"
}

/** A traffic car's indicators: the junction (graph node) it signals a turn at, and toward which side. */
export interface Signal {
  readonly node: number
  readonly side: "left" | "right"
}

/**
 * What a traffic car on `route` at `at`, its `next` edge chosen, signals now, having signalled `was` the frame before: within
 * `SIGNAL.reach` m of the junction its edge ends at, a turn onto its next edge by more than `SIGNAL.turn`; once its route has moved
 * on past that junction (a few metres short of the node), the same turn, until its heading is within `SIGNAL.straight` of its new
 * edge or it is `SIGNAL.past` m down it. None at a bend that is no junction, nor going on about straight.
 */
export const signalOf = (
  was: Signal | undefined,
  route: Step,
  next: Step,
  at: { readonly x: number; readonly y: number; readonly angle: number },
): Signal | undefined => {
  const lane = laneOf(route.edge, route.forward),
    along = alongLane(lane, at.x, at.y),
    heading = Math.atan2(lane.dy, lane.dx),
    node = endNode(route.edge, route.forward)
  if (lane.length - along <= SIGNAL.reach && junction(node)) {
    const after = laneOf(next.edge, next.forward),
      side = sideOf(heading, Math.atan2(after.dy, after.dx), SIGNAL.turn)
    if (side !== undefined) return { node, side }
  }
  const turning =
    was !== undefined &&
    was.node === endNode(route.edge, !route.forward) &&
    along <= SIGNAL.past &&
    sideOf(at.angle, heading, SIGNAL.straight) === was.side
  return turning ? was : undefined
}

/**
 * Whether indicators are in the lit half of their blink at `now` (sim s); `seed` (the vehicle's id) staggers one car's from the
 * next. Under reduced motion they glow steadily.
 */
export const blinkLit = (now: number, seed: number, reduced: boolean): boolean =>
  reduced || (now / SIGNAL.period + seed * 0.618034) % 1 < 0.5
