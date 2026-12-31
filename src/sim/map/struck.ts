/**
 * What a vehicle hitting a drive wall struck at the contact point: a tree's trunk, a building's
 * wall, a barrier (a garden wall, a fence, a hedge, a guard rail, a town's wall, a cliff, a
 * breakwater) or, with none of those near, the bank itself (a steep slope, the end of the map). The
 * audio hears it by its material, the render throws its debris.
 *
 * @module map/struck
 */
import { Ops } from "@typeonce/ritmo-math"

import { segDist2 } from "../collide.ts"
import { type Cover, coverAt } from "./cover.ts"
import { type Barrier, type Building, treesIn, TRUNK, wallsNear } from "./index.ts"
import { derived, type Place, placeAt } from "./tiles.ts"
import { buildingsIn } from "./vectors.ts"

/** The barriers that stand as a wall a car can strike (`Barrier.kind`): the rest are lines no one meets as a wall. */
const STRIKING = [
  "guard_rail",
  "wall",
  "fence",
  "hedge",
  "city_wall",
  "cliff",
  "breakwater",
] as const
/** A barrier kind a car can strike (`STRIKING`). */
export type StrikingKind = (typeof STRIKING)[number]
const striking = (barrier: Barrier): barrier is Barrier & { readonly kind: StrikingKind } =>
  (STRIKING as ReadonlyArray<string>).includes(barrier.kind)

/** What was struck: a tree (its trunk at (x, y), its `size` and id as `treesIn` gives them), a building, a barrier or the bank under its land `cover`. */
export type Struck =
  | {
      readonly kind: "tree"
      readonly x: number
      readonly y: number
      readonly size: number
      readonly id: number
    }
  | { readonly kind: "building"; readonly building: Building }
  | { readonly kind: "barrier"; readonly barrier: Barrier & { readonly kind: StrikingKind } }
  | { readonly kind: "bank"; readonly cover: Cover }

/** The distance from (x, y) to the polyline `pts`, m; `closed` adds the edge back to its start (a ring). */
const distanceTo = (pts: ReadonlyArray<number>, closed: boolean, x: number, y: number): number => {
  let d2 = Number.MAX_VALUE
  for (let i = closed ? 0 : 2, n = pts.length, j = closed ? n - 2 : 0; i < n; j = i, i += 2)
    d2 = Math.min(d2, segDist2(x, y, pts[j]!, pts[j + 1]!, pts[i]!, pts[i + 1]!).d2)
  return Math.sqrt(d2)
}

/** The box of each barrier of a tile, flat (x0, y0, x1, y1): a tile holds up to 6,000 of them, and a scraping car asks at every contact. */
const barrierBoxes = derived(({ vectors }: Place): Float64Array => {
  const { items } = vectors.barriers,
    boxes = new Float64Array(4 * items.length)
  items.forEach(({ pts }, k) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]!)
      y0 = Math.min(y0, pts[i + 1]!)
      x1 = Math.max(x1, pts[i]!)
      y1 = Math.max(y1, pts[i + 1]!)
    }
    boxes.set([x0, y0, x1, y1], 4 * k)
  })
  return boxes
})

/** A trunk, building or barrier this much farther than the nearest drive wall is not the wall that was hit, m (a trunk's square wall against its circle, a contact a few cm off). */
const SAME_WALL = 0.6
/** A trunk, building or barrier is looked for this near the contact point, m: well within the vectors' `HALO`, so the point's tile holds every barrier that near. */
const REACH = 3

/**
 * What a vehicle hitting a drive wall at the contact point (x, y) struck: the nearest tree trunk,
 * building wall or barrier within 3 m, if it is the nearest drive wall; else the bank itself. On a
 * tie the first offered wins: trunks, buildings in the broad phase's order, then barriers in the
 * whole map's. Reads the tiles round the point, which must be in memory.
 */
export const struckAt = (x: number, y: number): Struck => {
  const x0 = x - REACH,
    y0 = y - REACH,
    x1 = x + REACH,
    y1 = y + REACH
  let wall = Infinity
  for (const s of wallsNear("drive", x0, y0, x1, y1))
    wall = Math.min(wall, segDist2(x, y, s.ax, s.ay, s.bx, s.by).d2)
  let nearest = Math.min(REACH, Math.sqrt(wall) + SAME_WALL),
    struck: Struck | undefined
  const offer = (d: number, what: () => Struck) => {
    if (d < nearest) [nearest, struck] = [d, what()]
  }
  treesIn(x0, y0, x1, y1, (tx, ty, size, id) =>
    offer(Ops.hypot(tx - x, ty - y) - TRUNK / 2, () => ({ kind: "tree", x: tx, y: ty, size, id })),
  )
  buildingsIn(x0, y0, x1, y1, (_, building) => {
    for (const ring of [building.outer, ...(building.holes ?? [])])
      offer(distanceTo(ring, true, x, y), () => ({ kind: "building", building }))
  })
  // Those of the point's tile that come near it, in the whole map's order.
  const place = placeAt(x, y),
    boxes = barrierBoxes(place)
  place.vectors.barriers.items.forEach((barrier, k) => {
    if (boxes[4 * k]! > x1 || boxes[4 * k + 1]! > y1) return
    if (boxes[4 * k + 2]! < x0 || boxes[4 * k + 3]! < y0) return
    if (striking(barrier))
      offer(distanceTo(barrier.pts, false, x, y), () => ({ kind: "barrier", barrier }))
  })
  return struck ?? { kind: "bank", cover: coverAt(x, y) }
}
