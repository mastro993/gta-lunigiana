import assert from "node:assert/strict"
import { test } from "node:test"

import { distanceToSegment } from "../collide.ts"
import { coverAt } from "../map/cover.ts"
import { graph } from "../map/index.ts"
import { isMotorRoad } from "../map/kinds.ts"
import { roadSurface } from "../map/surface.ts"
import { allowsModel, isFarmEdge, roadOf, trafficIndex } from "../route.ts"
import { FIVIZZANO } from "./spots.ts"

const FIELDS = new Set(["farmland", "vineyard", "olive"])
/** The farm edges' reach (src/sim/farm-edges.ts), and half a 4 m cell's diagonal: a point within a field's cell lies that far from its centre at most. */
const REACH = 100,
  HALF_CELL = 2 * Math.SQRT2

/** The ends of traffic edge `edge`. */
const ends = (edge: number) =>
  [
    graph.nodeX(graph.edgeA(edge)),
    graph.nodeY(graph.edgeA(edge)),
    graph.nodeX(graph.edgeB(edge)),
    graph.nodeY(graph.edgeB(edge)),
  ] as const

/** The nearest a point of field cover (read every 2 m, so in every 4 m cell) lies to `edge`, up to `most` m; Infinity past that. */
const nearestField = (edge: number, most: number): number => {
  const [ax, ay, bx, by] = ends(edge)
  let nearest = Infinity
  for (let x = Math.min(ax, bx) - most; x <= Math.max(ax, bx) + most; x += 2)
    for (let y = Math.min(ay, by) - most; y <= Math.max(ay, by) + most; y += 2) {
      const d = distanceToSegment(ax, ay, bx, by, x, y)
      if (d < nearest && d <= most && FIELDS.has(coverAt(x, y))) nearest = d
    }
  return nearest
}

// Map check (pnpm test:map): the worked-out farm edges against the cover read point by point, on a sample of the map's paved edges.
test("farm edges: a sample of them lies within 100 m of a field's cell and of the other paved roads none does; Fivizzano's fields have them, a tractor fits most", () => {
  const paved = graph.trafficEdges.filter(
    (e) => !isMotorRoad(roadOf(e)) && roadSurface(roadOf(e)) === "asphalt",
  )
  // every 60th paved edge off the motor roads, whichever way it is answered
  let farm = 0,
    other = 0
  for (const edge of paved.filter((_, k) => k % 60 === 0)) {
    if (isFarmEdge(edge)) {
      farm++
      assert.ok(nearestField(edge, REACH + HALF_CELL) <= REACH + HALF_CELL, `farm edge ${edge}`)
    } else {
      other++
      assert.equal(nearestField(edge, REACH - HALF_CELL), Infinity, `edge ${edge}, no farm edge`)
    }
  }
  assert.ok(farm > 50 && other > 50, `${farm} farm edges and ${other} others in the sample`)
  // within 2 km of Fivizzano's centre (a copy: `around` reuses its array)
  const near = [...trafficIndex.around(FIVIZZANO.x, FIVIZZANO.y, [0, 2000])].filter(isFarmEdge)
  assert.ok(near.length >= 50, `${near.length} farm edges round Fivizzano`)
  const fits = near.filter((e) => allowsModel(e, "tractor")).length
  assert.ok(fits >= near.length / 2, `a tractor fits ${fits} of ${near.length}`)
})
