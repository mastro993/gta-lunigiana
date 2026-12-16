import assert from "node:assert/strict"
import { test } from "node:test"

import { stopAhead } from "../bus-stops.ts"
import { laneOf, lanePoint, type Step } from "../lanes.ts"
import { graph, MAP } from "../map/index.ts"
import { nearCrossing } from "../rail/roads.ts"
import { allowsClass, distanceToEdge, endNode, trafficIndex, trafficOptions } from "../route.ts"
import { checkApart, checkServes, ownStops } from "./bus-stops-found.ts"

/** Every stop each bus lane of the map holds on its own. */
const OWN = ownStops(graph.trafficEdges)

test("bus stops: nearly every OSM stop within 25 m of a bus's edge serves the lane that has it on the right, or both from the carriageway's middle, all over the map, its twins merged", () => {
  const ids = new Set(OWN.map((f) => f.id))
  const busEdges = trafficIndex.where((edge) => allowsClass(edge, "bus"))
  const near = MAP.busStops.filter(({ x, y }) =>
    [...busEdges.around(x, y, [0, 45])].some((edge) => distanceToEdge(edge, x, y) <= 25),
  ).length
  assert.ok(ids.size >= 0.9 * near, `${ids.size} of the ${near} stops by a bus's edge serve it`)
  checkServes(OWN)
})

test("bus stops: two stops on one lane stand at least 12 m apart, a stop drawn twice merged, all over the map", () => {
  checkApart(OWN)
})

test("bus stops: no served stop stands within 15 m of a level crossing's middle, where a standing bus's body would cover the box", () => {
  for (const { id, step, along } of OWN) {
    const at = lanePoint(laneOf(step.edge, step.forward), along, 0)
    assert.ok(!nearCrossing(at.x, at.y), `stop ${id} at (${at.x.toFixed(1)}, ${at.y.toFixed(1)})`)
  }
})

test("bus stops: a bus that brakes for a stop near the end of its lane, from the lane before, stands for a stop on that lane's edge or the next one's, not one beside another arm", () => {
  // by edge: a stop at a lane's very end is found on the way back, as the stopAhead reach stops short of the end
  const own = new Set(OWN.map((f) => `${f.step.edge}:${f.id}`))
  const on = (step: Step, id: number) => own.has(`${step.edge}:${id}`)
  const wrong: Array<string> = []
  for (const edge of graph.trafficEdges) {
    if (!allowsClass(edge, "bus")) continue
    for (const forward of [true, false]) {
      const from: Step = { edge, forward },
        length = laneOf(edge, forward).length,
        along = Math.max(0, length - 8),
        left = length - along
      for (const to of trafficOptions(endNode(edge, forward), edge, "bus")) {
        const stop = stopAhead(from, to, along, left + laneOf(to.edge, to.forward).length - 1e-6)
        // a stop on the lane itself is its own, and a spill onto it from its one feeder too
        if (stop === undefined || stopAhead(from, from, along, left - 1e-6)?.id === stop.id)
          continue
        if (!on(from, stop.id) && !on(to, stop.id)) {
          const at = MAP.busStops[stop.id]!
          wrong.push(
            `stop at (${at.x.toFixed(1)}, ${at.y.toFixed(1)}) seen from lane ${edge}:${forward} on to ${to.edge}:${to.forward}`,
          )
        }
      }
    }
  }
  assert.deepEqual(wrong, [])
})
