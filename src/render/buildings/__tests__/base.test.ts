import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing } from "../../../sim/collide.ts"
import type { Building } from "../../../sim/map/index.ts"
import { MAP } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { Triangles } from "../../geometry.ts"
import { terrainY } from "../../ground.ts"
import { BASE } from "../../see-through.ts"
import { residentAround } from "../../testing.ts"
import { drawBase } from "../base.ts"
import { footprintOf } from "../roof-mesh.ts"
import { facesOf } from "./shapes.ts"

const { x: X, y: Y } = MAP.spawns.player
/** How far from the spawn the buildings are taken, m: a works within it stands over a terrace's step of 6.5 m, which no number of splits evens out. */
const REACH = 600

test("round the spawn each building's base is closed over its whole footprint, under none of the ground but at a terrace's step", () => {
  residentAround([{ x: X, y: Y }], REACH + 100)
  const buildings: Array<Building> = []
  buildingsIn(X - REACH, Y - REACH, X + REACH, Y + REACH, (_i, b) => void buildings.push(b))
  assert.ok(buildings.length > 300)
  let looked = 0,
    under = 0
  for (const b of buildings) {
    const tris = new Triangles()
    drawBase(tris, b)
    let area = 0
    for (const { at, up } of facesOf(tris)) {
      assert.ok(up > 0, `${b.id}: looks up`)
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = at as [
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
      ]
      area += Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2
      const x = (ax + bx + cx) / 3,
        y = -(az + bz + cz) / 3
      looked++
      if (terrainY(x, y) > (ay + by + cy) / 3) under++
      for (const [px, py, pz] of [
        [ax, ay, az],
        [bx, by, bz],
        [cx, cy, cz],
      ] as const)
        assert.ok(Math.abs(py - terrainY(px, -pz) - BASE) < 1e-6, `${b.id}: BASE over the ground`)
      assert.ok(pointInRing(x, y, b.outer), `${b.id}: inside its walls`)
    }
    const whole = footprintOf(b).reduce(
      (sum, [p, q, r]) => sum + Math.abs((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y)) / 2,
      0,
    )
    assert.ok(Math.abs(area - whole) < 0.01 * whole + 0.01, `${b.id}: ${area} of ${whole} m²`)
  }
  assert.ok(under / looked < 0.01, `${under} of ${looked} under the ground`)
})
