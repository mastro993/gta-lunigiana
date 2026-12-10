import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { SPATE } from "../../__tests__/flows.ts"
import { atGrade, terrainZ } from "../../map/ground.ts"
import { eachTile } from "../../map/tiles.ts"
import { bedOf, channelOf, STAGE } from "../channel.ts"
import { waterIndex } from "../rivers.ts"
import { checkBedDry } from "./rail-bed.ts"
import { HERE, STATION } from "./station.ts"

// Regression: the bed under the track was the rail bed the map build lays across a stream and the bank it raises beside it,
// so the water stood on the track, and on the bed's edge beside two of its culverts even at the mean flow.
test("channel: a stream crossing the track by Monzone station runs under it, through its culvert or under its deck: the rail bed stays dry at the mean, in a spate and in the 30 years' highest flood", () => {
  checkBedDry(HERE, 3)
})

// Regression: a stream beside a road on the plain below Arcola (373093516) ran under the road's
// fill, which the road's core lays over the channel the build carves beside it, and its bed was
// that fill, 1.2–2.5 m over the water's own surface: a spate stood on it, and on the verge of the
// 6 m bridge 373320292 over it.
test("channel: a stream whose surface runs 2 m under the ground by Monzone station (a road's fill over its channel) runs in a culvert under it: the ground stays dry in a spate", () => {
  // The vertices of the streams within 1 km of the station off any road, the water's surface set
  // 2 m under the ground there.
  const pts: Array<number> = []
  eachTile(STATION.x - 1000, STATION.y - 1000, STATION.x + 1000, STATION.y + 1000, ({ vectors }) =>
    vectors.water.items.forEach((w) => {
      for (let k = 0; k < w.pts.length && pts.length < 2 * 40; k += 2) {
        const x = w.pts[k]!,
          y = w.pts[k + 1]!
        if (
          w.w <= 2 &&
          Ops.hypot(x - STATION.x, y - STATION.y) < 1000 &&
          atGrade(x, y) === terrainZ(x, y)
        )
          pts.push(x, y)
      }
    }),
  )
  const z = Array.from(
    { length: pts.length / 2 },
    (_, k) => terrainZ(pts[2 * k]!, pts[2 * k + 1]!) - 2,
  )
  const fill = { id: 1, kind: "stream", w: 2, bed: 3, depth: 1, pts, z, area: z.map(() => 5) }
  const floor = bedOf(fill)
  const index = waterIndex([{ ...fill, floor }], [])
  let dry = 0
  for (let k = 0; k < z.length; k++) {
    const x = pts[2 * k]!,
      y = pts[2 * k + 1]!
    assert.equal(floor[k], z[k]! - 0.5, `the culvert's bed at (${x}, ${y})`)
    assert.equal(index.at(x, y, terrainZ(x, y), SPATE), undefined, `the ground at (${x}, ${y})`)
    dry++
  }
  assert.ok(dry > 20, `${dry} vertices`)
})

// Regression (issue #21): the Magra is one OSM way of 25 m carrying 1,664 km² into a polygon 170 m
// across, where a spate stood 5.46 m deep and flooded the Ponte della Colombiera.
test("channel: a river's depth and speed read its flow width (`span`) where a polygon draws it wider than `w`, never its line's", () => {
  const river = {
    id: 1,
    kind: "river",
    w: 25,
    bed: 13.5,
    depth: 2,
    pts: [0, 0, 100, 0, 200, 0],
    z: [10, 9.9, 9.8],
    area: [1000, 1000, 1000],
    floor: [8, 7.9, 7.8],
  }
  const line = channelOf(river),
    wide = channelOf({ ...river, span: [25, 170, 170] })
  assert.equal(wide.stage[0], line.stage[0])
  // Depth goes as (1/width)^STAGE, the speed as the discharge over width and depth: the same flow.
  assert.ok(Math.abs(wide.stage[1]! / line.stage[1]! - Ops.pow(25 / 170, STAGE)) < 1e-9)
  assert.ok(
    Math.abs(wide.speed[1]! * 170 * wide.stage[1]! - line.speed[1]! * 25 * line.stage[1]!) < 1e-9,
  )
  assert.deepEqual(Array.from(wide.bed), Array.from(line.bed))
})
