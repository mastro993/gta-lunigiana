/**
 * Where traffic drives by a bridge: on the ways that lead on to one and off it, a driver keeps as near the middle as on the bridge
 * until its body is clear of the railings' ends, and only then moves over to a wider road's lane. Static, worked out from `graph` and
 * the lanes on first use.
 *
 * @module drive-line
 */
import {
  allowsModel,
  isRailed,
  isTrafficEdge,
  laneOf,
  laneSide,
  type Step,
  stepKey,
  straightOn,
} from "./route.ts"
import type { VehicleModel } from "./vehicles.ts"

/**
 * How far past a bridge's end, or short of it, a driver keeps to the bridge's line, m. TUNED: it aims 6 m ahead or more, so from
 * nearer it moved over while still on the bridge, into the railing's last metres; 3 and 10 m do as well.
 */
const KEEP = 6
/** How far a driver then moves over for each metre on, m. TUNED. */
const EASE = 0.2

const reversed = ({ edge, forward }: Step): Step => ({ edge, forward: !forward })

/** The railed bridge straight on from each step (by `stepKey`), once asked for: null for none, or where the step is on one itself. */
const bridges = new Map<number, Step | null>()
const bridgeOn = (step: Step): Step | null => {
  const key = stepKey(step)
  let bridge = bridges.get(key)
  if (bridge === undefined) {
    const on = isRailed(step.edge) ? undefined : straightOn(step, isTrafficEdge)
    bridge = on !== undefined && isRailed(on.edge) ? on : null
    bridges.set(key, bridge)
  }
  return bridge
}

/** How far right of the middle of `step`, m, `model` may drive `at` m down it for the railings of a bridge straight on from it or straight behind; `Infinity` by none. */
export const besideRailings = (step: Step, model: VehicleModel): ((at: number) => number) => {
  const on = bridgeOn(step),
    behind = bridgeOn(reversed(step)),
    sideOn = (bridge: Step | null): number =>
      bridge !== null && allowsModel(bridge.edge, model) ? laneSide(bridge, model) : Infinity,
    before = sideOn(on),
    past = sideOn(behind && reversed(behind)),
    { length } = laneOf(step.edge, step.forward)
  return (at) =>
    Math.min(before + EASE * Math.max(0, length - at - KEEP), past + EASE * Math.max(0, at - KEEP))
}
