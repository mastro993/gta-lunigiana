import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { distanceToSegment } from "../collide.ts"
import { midpointOf } from "../edges.ts"
import { coverAt } from "../map/cover.ts"
import { graph } from "../map/index.ts"
import { isMotorRoad } from "../map/kinds.ts"
import { roadSurface } from "../map/surface.ts"
import { allowsModel, isFarmEdge, roadOf } from "../route.ts"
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

// Map check (pnpm test:map): the baked farm edges against the cover read point by point.
test("farm edges: each is paved and no motor road; a sample of them lies within 100 m of a field's cell and of the other paved roads none does; Fivizzano's fields have them, a tractor fits most", () => {
  const farm = graph.trafficEdges.filter(isFarmEdge)
  for (const edge of farm) {
    const road = roadOf(edge)
    assert.ok(!isMotorRoad(road), `farm edge ${edge} on ${road.cls}`)
    assert.equal(roadSurface(road), "asphalt", `farm edge ${edge} on ${road.surface}`)
  }
  // every 50th farm edge, and every 200th other paved edge off the motor roads
  const others = graph.trafficEdges.filter(
    (e) => !isFarmEdge(e) && !isMotorRoad(roadOf(e)) && roadSurface(roadOf(e)) === "asphalt",
  )
  for (const edge of farm.filter((_, k) => k % 50 === 0))
    assert.ok(nearestField(edge, REACH + HALF_CELL) <= REACH + HALF_CELL, `farm edge ${edge}`)
  for (const edge of others.filter((_, k) => k % 200 === 0))
    assert.equal(nearestField(edge, REACH - HALF_CELL), Infinity, `edge ${edge}, no farm edge`)
  // within 2 km of Fivizzano's centre
  const near = farm.filter((e) => {
    const m = midpointOf(e)
    return Ops.hypot(m.x - FIVIZZANO.x, m.y - FIVIZZANO.y) < 2000
  })
  assert.ok(near.length >= 50, `${near.length} farm edges round Fivizzano`)
  const fits = near.filter((e) => allowsModel(e, "tractor")).length
  assert.ok(fits >= near.length / 2, `a tractor fits ${fits} of ${near.length}`)
})
