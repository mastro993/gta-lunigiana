import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { segDist2 } from "../collide.ts"
import { roadLevel } from "../map/ground.ts"
import { MAP } from "../map/index.ts"
import { isDrivable } from "../map/kinds.ts"
import { placeAt } from "../map/tiles.ts"
import { rolling, start } from "../testing.ts"
import { VEHICLES } from "../vehicles.ts"

/** About where Via Borgo Lucido at Gragnola runs off its bridge over the Lucido into the passage under a house. */
const SPOT = { x: -1813.3, y: 3315.4 }

/**
 * The road at grade nearest SPOT, found by geometry so the fixture survives a map rebuild: the 2.2 m piece between the bridge's
 * east end and the passage's mouth, over the river's bank. Its line from the deck's end (`from`) toward the mouth (`along`), its
 * left (`across`), its middle, its half-width (m) and its surface there (m a.s.l.).
 */
const LINK = (() => {
  const { ids, items } = placeAt(SPOT.x, SPOT.y).vectors.roads
  let best = Infinity,
    pick = -1
  ids.forEach((road, k) => {
    const r = MAP.roads[road]!,
      { pts } = items[k]!
    if (r.bridge === true || r.tunnel === true || !isDrivable(r.cls)) return
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const { d2 } = segDist2(SPOT.x, SPOT.y, pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!)
      if (d2 < best) [best, pick] = [d2, k]
    }
  })
  const road = ids[pick]!,
    { pts } = items[pick]!
  assert.ok(pts.length === 4, `road ${MAP.roads[road]!.id} is one segment`)
  /** Whether a bridge's line of the place ends at (x, y). */
  const onDeck = (x: number, y: number) =>
    ids.some((other, k) => {
      const line = items[k]!.pts
      return (
        MAP.roads[other]!.bridge === true &&
        ((line[0] === x && line[1] === y) || (line.at(-2) === x && line.at(-1) === y))
      )
    })
  const [ax, ay, bx, by] = onDeck(pts[0]!, pts[1]!)
    ? [pts[0]!, pts[1]!, pts[2]!, pts[3]!]
    : [pts[2]!, pts[3]!, pts[0]!, pts[1]!]
  assert.ok(onDeck(ax, ay), `road ${MAP.roads[road]!.id} runs off a bridge's end`)
  const len = Ops.hypot(bx - ax, by - ay),
    mid = { x: (ax + bx) / 2, y: (ay + by) / 2 }
  return {
    from: { x: ax, y: ay },
    mid,
    along: { x: (bx - ax) / len, y: (by - ay) / len },
    across: { x: -(by - ay) / len, y: (bx - ax) / len },
    half: MAP.roads[road]!.w / 2,
    z: roadLevel(road, mid.x, mid.y)!,
  }
})()

/** Where the player stands out of the way: on the bridge, 20 m back from its end. */
const ASIDE = {
  x: LINK.from.x - LINK.along.x * 20,
  y: LINK.from.y - LINK.along.y * 20,
  angle: 0,
}

// Regression: at Gragnola, Via Borgo Lucido runs off its bridge over the Lucido into a passage under a house through a 2.2 m
// piece at grade over the river's bank, and nothing walled that piece: the bridge's parapets opened where the road carried on,
// the house stood beyond, and a car driven off its side dropped 3–5 m into the river.
test("parapets: a Panda or an Ape driven off the piece at grade between Via Borgo Lucido's bridge at Gragnola and its passage stays on its level", () => {
  const off: Array<string> = []
  for (const model of ["panda", "ape"] as const)
    for (const turn of [90, -90, 135, -135]) {
      const a = Ops.atan2(LINK.along.y, LINK.along.x) + (turn * Math.PI) / 180,
        pose = { ...LINK.mid, angle: a }
      const game = start([], [ASIDE, { cars: [rolling(model, pose, 6, 0.6, 0, LINK.z)] }], {
        alone: true,
      })
      let lowest = Infinity
      game.run(180, () => {
        const car = game.world().vehicles[0]!
        lowest = Math.min(lowest, car.chassis.z - VEHICLES[model].cg)
      })
      if (lowest < LINK.z - 0.5)
        off.push(
          `${model} turned ${turn}° off the road: its wheels down to ${lowest.toFixed(2)} m (the road at ${LINK.z.toFixed(2)} m)`,
        )
    }
  assert.deepEqual(off, [])
})
