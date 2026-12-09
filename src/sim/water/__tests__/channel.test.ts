import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { SPATE } from "../../__tests__/flows.ts"
import { segDist2 } from "../../collide.ts"
import { atGrade, terrainZ } from "../../map/ground.ts"
import { MAP, type Water } from "../../map/index.ts"
import { eachTile } from "../../map/tiles.ts"
import { bedOf, channelOf, STAGE } from "../channel.ts"
import { waterIndex } from "../rivers.ts"
import { checkBedDry } from "./rail-bed.ts"

/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }

/** The track with a point within 4 km of Monzone station; channel.map-test.ts checks all of the map's. */
const HERE = MAP.rail.filter(({ pts }) =>
  pts.some((_, k) => k % 2 === 0 && Ops.hypot(pts[k]! - STATION.x, pts[k + 1]! - STATION.y) < 4000),
)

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

// Regression (issue #21): the culvert under the track was `depth` under the rail bed, but a ditch by
// Luni station (503040141) drains 4.4 km² in 2 m: its record flood stood 1.87 m deep, 0.5 m over a
// culvert 1 m under the rail bed, and the water stood on the track at 1.72 m³/s per km².
test("channel: a stream of 4.4 km² in 2 m crossing the track by Monzone station runs under it in a culvert as deep as its record flood: the rail bed stays dry at 1.72 m³/s per km²", () => {
  const streams: Array<Water> = []
  eachTile(STATION.x - 2000, STATION.y - 2000, STATION.x + 2000, STATION.y + 2000, ({ vectors }) =>
    vectors.water.items.forEach((w) => {
      if (w.w <= 2 && !streams.some((o) => o.id === w.id)) streams.push(w)
    }),
  )
  let crossings = 0
  for (const piece of streams) {
    const fill = { ...piece, w: 2, depth: 1, area: piece.area.map(() => 4.4) }
    const floor = bedOf(fill)
    const index = waterIndex([{ ...fill, floor }], [])
    for (let k = 0; k < fill.z.length; k++) {
      const x = fill.pts[2 * k]!,
        y = fill.pts[2 * k + 1]!
      const onTrack = HERE.some(({ pts, tunnel, bridge }) =>
        tunnel !== true && bridge !== true
          ? Array.from({ length: pts.length / 2 - 1 }, (_, i) =>
              segDist2(x, y, pts[2 * i]!, pts[2 * i + 1]!, pts[2 * i + 2]!, pts[2 * i + 3]!),
            ).some(({ d2 }) => d2 < 2 * 2)
          : false,
      )
      if (!onTrack) continue
      crossings++
      assert.equal(
        index.at(x, y, atGrade(x, y), 1.72),
        undefined,
        `water on the rail bed at (${x}, ${y})`,
      )
    }
  }
  assert.ok(crossings >= 2, `${crossings} crossings`)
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
