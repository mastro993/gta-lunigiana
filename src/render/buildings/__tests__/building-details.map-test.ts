// The details on the real maps (issue #162, docs/specs/building-types.md): the three monuments the
// spec names show theirs, and most churches have a front.
import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing } from "../../../sim/collide.ts"
import type { Building } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { PALETTE } from "../../palette.ts"
import { streetLampOf } from "../../sky/lamps.ts"
import { residentAround } from "../../testing.ts"
import { churchFrontOf } from "../church-front.ts"
import { clearOfFronts } from "../front-lamps.ts"
import { lookOf, topOf } from "../recipes.ts"
import { wallsOf } from "../walls.ts"
import { detailsOf, facesOf } from "./shapes.ts"

/** The buildings of `type` over (x, y). */
const at = (x: number, y: number, type: Building["type"]): Array<Building> => {
  const found: Array<Building> = []
  residentAround([{ x, y }], 60)
  buildingsIn(x, y, x, y, (_i, b) => {
    if (b.type === type && pointInRing(x, y, b.outer)) found.push(b)
  })
  assert.ok(found.length > 0, `no ${type} at ${x}, ${y}`)
  return found
}

test("Sarzana's cathedral has a rose window on the west end of its nave", () => {
  const [b] = at(-13402, -5505, "church"),
    { rose, portal, wall } = churchFrontOf(b!, lookOf(b!), lookOf(b!).details.rose!)!
  assert.ok(rose !== undefined && rose.r > 1.5 && portal !== undefined)
  // Its outside, (dy, −dx), looks west.
  assert.ok(wall.dy < -0.5)
  assert.ok(facesOf(detailsOf(b!), PALETTE.windowGlass).length > 0)
})

test("Pontremoli's Campanone has a belfry: arches on every wall of the tower and of the lantern over it", () => {
  const tower = at(-19768, 23968, "bell-tower")
  assert.equal(tower.length, 2)
  for (const b of tower) {
    const walls = wallsOf(b.outer),
      arches = walls.reduce((sum, { len }) => sum + (len > 4.2 ? 2 : 1), 0)
    // An arch is six faces.
    assert.equal(facesOf(detailsOf(b), PALETTE.tunnelDark).length, 6 * arches)
  }
})

test("the Fortezza di Sarzanello has battlements round its walls", () => {
  const [b] = at(-12701, -5173, "castle"),
    round = wallsOf(b!.outer).reduce((sum, { len }) => sum + len, 0),
    tops = facesOf(detailsOf(b!)).filter(
      ({ at: p, up }) => up > 0.99 && p[1]! > topOf(b!) + 0.9 - 1e-6,
    )
  // Two faces to a merlon's top, a merlon to every 2.1 m but for the corners.
  assert.ok(tops.length / 2 > (0.8 * round) / 2.1, `${tops.length / 2} merlons on ${round} m`)
})

test("four churches in five, and two chapels in three, have a front with a rose window", (t) => {
  for (const [type, least] of [
    ["church", 0.8],
    ["chapel", 0.66],
  ] as const) {
    const all = wholeMap().buildings.filter((b) => b.type === type && b.annexOf === undefined),
      fronts = all.filter((b) => {
        const look = lookOf(b)
        return churchFrontOf(b, look, look.details.rose!)?.rose !== undefined
      })
    t.diagnostic(`${type}: ${fronts.length} of ${all.length}`)
    assert.ok(fronts.length > least * all.length, `${type}: ${fronts.length} of ${all.length}`)
  }
})

// Regression: nine wall lanterns, hung on a wall skewed to its church's front or set back from it, stood inside the front.
test("no wall lantern stands in a church's front, and each on one hangs from its face", (t) => {
  const { buildings, lamps } = wholeMap(),
    lanterns = lamps.map(streetLampOf).map(clearOfFronts)
  let on = 0
  for (const b of buildings) {
    if ((b.type !== "church" && b.type !== "chapel") || b.annexOf !== undefined) continue
    const look = lookOf(b),
      front = churchFrontOf(b, look, look.details.rose!)
    if (front === undefined) continue
    const { wall, span } = front
    for (const { x, y, nx, ny } of lanterns) {
      const dx = x - wall.ax,
        dy = y - wall.ay,
        s = dx * wall.dx + dy * wall.dy,
        out = dx * wall.dy - dy * wall.dx
      if (s < span[0] || s > span[1] || out < -1 || out > 1.1) continue
      // The lanterns of its side walls hang past the corners.
      if (nx * wall.dy - ny * wall.dx < 0.7) continue
      on++
      assert.ok(Math.abs(out - 1) < 1e-6, `${b.type} ${b.id}: a lantern ${out} m out`)
    }
  }
  t.diagnostic(`${on} lanterns on fronts`)
  assert.ok(on > 20)
})
