// The places the sight lines' and the see-through cut's tests look from, round the spawn
// (src/render/__tests__/sightline.test.ts, see-through-host.test.ts): found by geometry.
import { Vector3 } from "three"

import { pointInRing } from "../../sim/collide.ts"
import { crownOf, heightOf, MAP, treesIn } from "../../sim/map/index.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { topOf } from "../buildings/recipes.ts"
import { terrainY } from "../ground.ts"
import { viewAxes } from "../pipeline.ts"
import { sight } from "../sightline.ts"
import { residentAround, vectorsAround } from "../testing.ts"
import { siteAt } from "../tree-species.ts"

/** The home camera's back axis. */
export const HOME = viewAxes(0).back
const spawn = MAP.spawns.player
/** How far from the spawn the tests look, m, and the tiles they hold round it (the sight lines run 500 m past it). */
const LOOK = 1500
export const HOLD = LOOK + 500
// Far along a sight line the terrain comes from the coarse grid where no tile is in memory: here every one round the
// spawn is.
residentAround([spawn], HOLD)

/** Three space at map (x, y), `over` m above the terrain. */
export const at = (x: number, y: number, over: number) => new Vector3(x, terrainY(x, y) + over, -y)

/** The first building near the spawn at least 6 m to its ridge, and the point on the ground 2 m past its far wall from the home camera. */
export const behindHouse = (() => {
  // Away from the camera on the ground: −back, flattened.
  const away = { x: -HOME.x, y: HOME.z },
    n = Math.hypot(away.x, away.y)
  let found: Vector3 | undefined
  buildingsIn(spawn.x - 80, spawn.y - 80, spawn.x + 80, spawn.y + 80, (_i, b) => {
    if (found !== undefined || b.holes !== undefined) return
    let cx = 0,
      cy = 0
    const corners = b.outer.length / 2
    for (let k = 0; k < b.outer.length; k += 2) {
      cx += b.outer[k]! / corners
      cy += b.outer[k + 1]! / corners
    }
    if (!pointInRing(cx, cy, b.outer) || topOf(b) - terrainY(cx, cy) < 6) return
    // Walk away from the camera until out of the walls, then 2 m on.
    let s = 0
    while (pointInRing(cx + (away.x / n) * s, cy + (away.y / n) * s, b.outer)) s += 0.25
    const x = cx + (away.x / n) * (s + 2),
      y = cy + (away.y / n) * (s + 2)
    let inside = false
    buildingsIn(x, y, x, y, (_j, other) => (inside ||= pointInRing(x, y, other.outer)))
    if (!inside) found = at(x, y, 0.4)
  })
  if (found === undefined) throw new Error("no house near the spawn")
  return found
})()

/** The first road point within `LOOK` of the spawn, with no building within 60 m, that a hill hides from the home camera, 20–150 m off along the sight line. */
export const UNDER_HILL = (() => {
  for (const road of vectorsAround([spawn], LOOK).roads.items)
    for (let k = 0; k + 1 < road.pts.length; k += 10) {
      const x = road.pts[k]!,
        y = road.pts[k + 1]!
      if (Math.hypot(x - spawn.x, y - spawn.y) > LOOK) continue
      const { hidden, ground } = sight(at(x, y, 0.4), HOME)
      let near = 0
      buildingsIn(x - 60, y - 60, x + 60, y + 60, () => near++)
      if (hidden && ground >= 20 && ground <= 150 && near === 0) return { x, y, ground }
    }
  throw new Error("no road under a hill")
})()

/**
 * The first living chestnut near the spawn with a broad, low crown (12 m tall at most, 3.5 m across or more) whose spot
 * `fits`: from its trunk, 1.5 m up (a head under the crown), the home camera's line, 30° up, climbs through the crown. As
 * `inCrown` takes it: (x, y, size, seed).
 */
export const chestnut = (fits: (x: number, y: number) => boolean = () => true) => {
  // Gathered first: `siteAt` reads the trees round each (its edge), and a visit must not query again.
  const near: Array<readonly [number, number, number, number]> = []
  treesIn(spawn.x - 300, spawn.y - 300, spawn.x + 300, spawn.y + 300, (x, y, size, id) => {
    near.push([x, y, size, 3 * id])
  })
  const tree = near.find(([x, y, size, seed]) => {
    if (heightOf(size) > 12 || crownOf(size) < 3.5) return false
    const { kind, snag } = siteAt(x, y, seed)
    return kind === "chestnut" && !snag && fits(x, y)
  })
  if (tree === undefined) throw new Error("no such chestnut near the spawn")
  return tree
}
/** 08:00 in Rome on `day` `month` 2027. */
export const on = (month: number, day: number) =>
  utcFromRome(daysFromCivil(2027, month, day) * DAY + 8 * 3600)
