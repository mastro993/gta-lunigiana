import assert from "node:assert/strict"
import { test } from "node:test"

import { SR445, tunnelAt } from "../../render/mouths/__tests__/tunnels.ts"
import { groundZ } from "../../sim/map/ground.ts"
import { MAP } from "../../sim/map/index.ts"
import { gainToDb } from "../acoustics.ts"
import { capped } from "../director/one-shot.ts"
import { rig, world } from "../director/testing.ts"
import { heard } from "../lab-heard.ts"
import { HELD, residentAround } from "../testing.ts"

// The SR445's 172 m tunnel by Groppoli.
residentAround([SR445], HELD)
const [road, id] = tunnelAt(SR445)
const mouths = MAP.derived.mouths.filter((m) => m.road === id)
const east = mouths.reduce((a, b) => (b.x > a.x ? b : a)),
  west = mouths.reduce((a, b) => (b.x < a.x ? b : a))
const LONG = Math.hypot(road.pts[0]! - road.pts.at(-2)!, road.pts[1]! - road.pts.at(-1)!)
/** The road's surface `d` m in from the tunnel's east mouth. */
const bore = (d: number) => {
  const x = east.x - Math.cos(east.angle) * d,
    y = east.y - Math.sin(east.angle) * d
  return { x, y, z: groundZ(x, y, east.z + ((west.z - east.z) * d) / LONG) }
}

// Regression: the page left out what a bore takes a metre, and played a far shot in a tunnel 15 dB too loud at 300 m.
test("the audition page's tunnel plays a far shot as loud as the game's does in a road tunnel", () => {
  for (const r of [5, 60, 130]) {
    const ears = bore(20),
      muzzle = bore(20 + r),
      director = rig(),
      frame = world(ears, {
        happenings: [{ kind: "shot", gun: "basco92", shooter: 1, ...muzzle, z: muzzle.z + 1.6 }],
      })
    director.hear({ ...frame, listener: { ...frame.listener, z: ears.z } })
    const [game] = director.take("gunshot")
    const { hearing } = heard(
      { kind: "gunshot", gun: "basco92", take: 0, pitch: 1, db: 0, tilt: 0 },
      { r, side: 0, cabin: undefined, place: "tunnel" },
    )
    const lab = gainToDb(capped("gunshot", hearing.placement).gain),
      played = gainToDb(game!.at.gain)
    assert.ok(Math.abs(lab - played) < 1, `at ${r} m: ${lab} dB against the game's ${played}`)
  }
})
