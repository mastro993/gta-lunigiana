/**
 * The bus-stop checks `bus-stops.test.ts` runs over the bus lanes round one spot and
 * `bus-stops.map-test.ts` over every bus lane of the map, with the lanes' stops as a bus finds them.
 *
 * @module sim/__tests__/bus-stops-found
 */
import assert from "node:assert/strict"

import { Ops } from "@typeonce/ritmo-math"

import { OVERSHOOT, stopAhead } from "../bus-stops.ts"
import { laneOf, lanePoint, type Step } from "../lanes.ts"
import { MAP } from "../map/index.ts"
import { allowsClass, roadOf } from "../route.ts"

/** A stop on a lane, as a bus finds it: which of `MAP.busStops` and how far down the lane, m. */
export interface Found {
  readonly id: number
  readonly step: Step
  readonly along: number
}

/** Fosdinovo's district centre: two stops of its bus lanes are drawn twice, so a check over a disc round it meets merged twins. */
export const FOSDINOVO = { x: -8889.1, y: -3103.5 }
/** Pallerone's district centre: bus lanes with two lanes in a row into a stop's, none of which holds a stop. */
export const PALLERONE = { x: -10149.7, y: 4806.2 }

/**
 * The stops each lane of `edges` that a bus drives holds on its own, found by `stopAhead` from the lane's start, one after
 * another. Those a lane lists from a stop near the end of the lane before it lie behind its start and are left out.
 */
export const ownStops = (edges: Iterable<number>): ReadonlyArray<Found> => {
  const own: Array<Found> = []
  for (const edge of edges) {
    if (!allowsClass(edge, "bus")) continue
    for (const forward of [true, false]) {
      const step: Step = { edge, forward },
        length = laneOf(edge, forward).length
      // within this lane alone: the next one's start lies past the reach
      for (let along = 0, stop = stopAhead(step, step, 0, length - 1e-6); stop !== undefined;) {
        if (along + stop.gap >= 0) own.push({ id: stop.id, step, along: along + stop.gap })
        along += stop.gap + OVERSHOOT + 0.01
        stop = stopAhead(step, step, along, length - along - 1e-6)
      }
    }
  }
  return own
}

/** Every stop of `own` stands within 25 m of its lane, with the lane on its right bar the carriageway's middle, and serves at most two lanes. */
export const checkServes = (own: ReadonlyArray<Found>): void => {
  const lanesOf = new Map<number, number>()
  for (const { id, step, along } of own) {
    const stop = MAP.busStops[id]!,
      lane = laneOf(step.edge, step.forward),
      on = lanePoint(lane, along, 0)
    assert.ok(
      Ops.hypot(stop.x - on.x, stop.y - on.y) <= 25.01,
      `stop ${id} is ${Ops.hypot(stop.x - on.x, stop.y - on.y).toFixed(1)} m from its lane`,
    )
    if (roadOf(step.edge).oneway !== true) {
      const right = (stop.x - lane.x) * lane.rx + (stop.y - lane.y) * lane.ry
      assert.ok(
        right >= -1,
        `stop ${id} stands ${(-right).toFixed(1)} m left of the lane it serves`,
      )
    }
    lanesOf.set(id, (lanesOf.get(id) ?? 0) + 1)
  }
  for (const [id, lanes] of lanesOf) assert.ok(lanes <= 2, `stop ${id} serves ${lanes} lanes`)
}

/** Two stops of `own` on one lane stand at least 12 m apart: a stop drawn twice is merged. */
export const checkApart = (own: ReadonlyArray<Found>): void => {
  const byLane = Map.groupBy(own, (f) => `${f.step.edge}:${f.step.forward}`)
  for (const stops of byLane.values())
    for (let k = 1; k < stops.length; k++)
      assert.ok(
        stops[k]!.along - stops[k - 1]!.along >= 12 - 1e-9,
        `stops ${stops[k - 1]!.id} and ${stops[k]!.id}`,
      )
}
