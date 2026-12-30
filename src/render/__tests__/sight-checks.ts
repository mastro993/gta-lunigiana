/**
 * The sight lines' check over a whole map (`sightline.map-test.ts`, `sightline-cesena.map-test.ts`),
 * and the plain look it compares `sight` with (`stepByStep`).
 *
 * @module render/__tests__/sight-checks
 */
import assert from "node:assert/strict"

import { Vector3 } from "three"

import { pointInRing } from "../../sim/collide.ts"
import { MAP, treesIn } from "../../sim/map/index.ts"
import { TILE } from "../../sim/map/kinds.ts"
import { dropTile, residentTiles, tilesOver, tileVectors } from "../../sim/map/tiles.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { DAY, daysFromCivil } from "../../sim/sky/calendar.ts"
import { type Season, seasonOn } from "../../sim/sky/leaves.ts"
import { topOf } from "../buildings/recipes.ts"
import { crossesCityWall } from "../city-walls.ts"
import { farTerrainY, terrainY, yOf } from "../ground.ts"
import { viewAxes } from "../pipeline.ts"
import { type Sight, sight } from "../sightline.ts"
import { residentAround } from "../testing.ts"
import type { TreeSite } from "../tree-species.ts"
import { inCrown } from "../trees.ts"

/**
 * What `sight` answers, looked for a step at a time: the terrain every 2 m from 1 m to 500 m, then the city walls, and the buildings and crowns
 * round each point every 0.75 m up to 100 m.
 */
export const stepByStep = (from: Vector3, back: Vector3, season?: Season): Sight => {
  const along = (t: number) =>
    [from.x + back.x * t, -(from.z + back.z * t), from.y + back.y * t] as const
  for (let t = 1; t <= 500; t += 2) {
    const [x, y, h] = along(t)
    if (farTerrainY(x, y) > h) return { hidden: true, ground: t }
  }
  const [x0, y0, h0] = along(0)
  if (crossesCityWall({ x: x0, y: y0, h: h0, dx: back.x, dy: -back.z, dh: back.y }, 100))
    return { hidden: true, ground: Number.POSITIVE_INFINITY }
  for (let t = 0.75; t <= 100; t += 0.75) {
    const [x, y, h] = along(t)
    let hidden = false
    buildingsIn(x, y, x, y, (_i, b) => {
      hidden ||=
        h < topOf(b) &&
        h > yOf(b.z0) - 0.5 &&
        pointInRing(x, y, b.outer) &&
        !(b.holes ?? []).some((hole) => pointInRing(x, y, hole))
    })
    const trees: Array<readonly [number, number, number, number]> = []
    treesIn(x - 13.5, y - 13.5, x + 13.5, y + 13.5, (tx, ty, size, id) => {
      trees.push([tx, ty, size, 3 * id])
    })
    if (hidden || trees.some((tree) => inCrown(...tree, season)(x, y, h)))
      return { hidden: true, ground: Number.POSITIVE_INFINITY }
  }
  return { hidden: false, ground: Number.POSITIVE_INFINITY }
}

/** Holds the tiles within `reach` m of (x, y) and lets the rest go, as the host does round the player. */
const hold = (x: number, y: number, reach: number): void => {
  const near = new Set(tilesOver(x - reach, y - reach, x + reach, y + reach))
  for (const key of residentTiles()) if (!near.has(key)) dropTile(key)
  residentAround([{ x, y }], reach)
}

/** Midwinter, high summer and November: bare, in leaf and part of each. */
const DAYS = [
  [1, 15],
  [7, 15],
  [11, 8],
].map(([month, day]) => seasonOn(daysFromCivil(2027, month!, day!) * DAY))

/**
 * Checks `sight` against `stepByStep` on every tile of the map: from four points spread over it, one
 * on its seam and the first point of its first bridge and first tunnel, each at another height, way of
 * looking and day, the trees' sites kept throughout. Returns how many lines met nothing, a hill, and
 * something else.
 */
export const assertSightEverywhere = (): Readonly<Record<"open" | "hill" | "other", number>> => {
  const met = { open: 0, hill: 0, other: 0 },
    sites = new Map<number, TreeSite>(),
    { minX, minY, maxX, maxY } = MAP.bounds
  let k = 0
  for (const { i, j } of MAP.tiles) {
    const x0 = TILE * i,
      y0 = TILE * j,
      { ids, items } = tileVectors(`${i}_${j}`).roads,
      first = (which: "bridge" | "tunnel") => {
        const n = ids.findIndex((id) => MAP.roads[id]![which] === true)
        return n < 0 ? [] : [[items[n]!.pts[0]!, items[n]!.pts[1]!] as const]
      }
    // Every tile the lines' near ends read, whichever spot they start from: the row's next tile keeps most of them.
    hold(x0 + TILE / 2, y0 + TILE / 2, TILE / 2 + 200)
    const spots = [
      [x0 + 412, y0 + 530],
      [x0 + 1530, y0 + 377],
      [x0 + 615, y0 + 1488],
      [x0 + 1391, y0 + 1622],
      [x0 + (k % 2 === 0 ? 1.5 : TILE - 1.5), y0 + 1003],
      ...first("bridge"),
      ...first("tunnel"),
    ] as const
    for (const [x, y] of spots) {
      if (x < minX || x > maxX || y < minY || y > maxY) continue
      const from = new Vector3(x, terrainY(x, y) + [0.4, 1.6, 3.4][k % 3]!, -y),
        back = viewAxes(1.1 * k).back,
        season = DAYS[(k >> 1) % 3],
        seen = sight(from, back, season, sites)
      assert.deepEqual(seen, stepByStep(from, back, season), `line ${k} from (${x}, ${y})`)
      met[seen.ground < Number.POSITIVE_INFINITY ? "hill" : seen.hidden ? "other" : "open"]++
      k++
    }
    if (sites.size > 4096) sites.clear()
  }
  return met
}
