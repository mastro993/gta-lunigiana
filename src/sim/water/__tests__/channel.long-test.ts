import assert from "node:assert/strict"
import { test } from "node:test"

import { segDist2 } from "../../collide.ts"
import { atGrade } from "../../map/ground.ts"
import type { Water } from "../../map/index.ts"
import { eachTile } from "../../map/tiles.ts"
import { bedOf } from "../channel.ts"
import { waterIndex } from "../rivers.ts"
import { HERE, STATION } from "./station.ts"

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
