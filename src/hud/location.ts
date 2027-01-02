/**
 * Where the player is, in words: the name of the road they are on or the nearest one, if it has one
 * (tracks skipped, and a path or steps named by its name alone, a path's ref being a trail number),
 * and the district from the map.
 *
 * @module hud/location
 */
import { atGrade } from "../sim/map/ground.ts"
import { districtAt, MAP } from "../sim/map/index.ts"
import {
  BORE_KERB,
  footReach,
  holdsWord,
  isBored,
  isDrivable,
  isRoadClass,
  ONE_LEVEL,
  ROAD_LIFT,
  roadClassOf,
} from "../sim/map/kinds.ts"
import { isResidentAt, placeAt } from "../sim/map/tiles.ts"
import { segDist2 } from "../tools/geometry.ts"

/** How far from a road's line the HUD still names it, m. */
const REACH = 15

/** What the road's name reads of a road: its attributes, its line and its profile, m a.s.l. */
interface NamedRoad {
  readonly cls: string
  readonly name?: string
  readonly ref?: string
  readonly w: number
  readonly verge?: number
  readonly bridge?: boolean
  readonly tunnel?: boolean
  readonly passage?: boolean
  readonly pts: ArrayLike<number>
  readonly z: ArrayLike<number>
}

/**
 * Whether the HUD can name `road`: not a track, a way people only walk (a path or steps) only by a
 * name that holds a word (a CAI path's ref is its trail number, and some carry it as their name:
 * "291", "37B"; `holdsWord`), and never a class the build does not emit.
 */
export const nameable = (road: Pick<NamedRoad, "cls" | "name">): boolean =>
  isRoadClass(road.cls) && road.cls !== "track" && (isDrivable(road.cls) || holdsWord(road.name))

/** How far either side of its line someone is on bridge or tunnel `road`, m: out to its bore's walls, else to its walkers' verges. */
const sideOf = (road: NamedRoad): number =>
  isBored(road) ? road.w / 2 + BORE_KERB : footReach(road.cls, road.w, road.verge)

/**
 * The name (or ref) of the road that someone standing at (x, y) on ground at `z` m a.s.l. is on or
 * nearest, among the `roads` the HUD can name (`nameable`) within REACH; undefined when that road
 * has none. `grade` is the ground at grade there.
 *
 * On a bridge's deck or in a tunnel, beside its line and not past its ends, it is that road: another
 * road's line can lie nearer in plan, over the hill or at the mouth. Where several are (a fork, two
 * bores side by side), it is the one the point lies deepest in as a share of half its carriageway, so
 * someone on one's edge is not on a narrower one whose verge they are in. Elsewhere it is the road
 * whose line is nearest, a tie to the first. A bridge or a tunnel ONE_LEVEL or more over or under `z`
 * is passed over, and, for someone that far off `grade` (on a deck, in a bore, on a train's bridge),
 * so is a road at grade.
 */
export const roadOn = (
  roads: Iterable<NamedRoad>,
  x: number,
  y: number,
  z: number,
  grade: number,
): string | undefined => {
  const offGrade = Math.abs(z - grade) >= ONE_LEVEL
  let near = REACH * REACH,
    on = Infinity,
    nearest: string | undefined,
    stoodOn: string | undefined
  for (const road of roads) {
    if (!nameable(road)) continue
    const { pts } = road,
      lifted = road.bridge === true || road.tunnel === true,
      side = lifted ? sideOf(road) : 0,
      last = road.z.length - 2
    // How near its line comes on the point's level, squared, how near off it, and whether the nearest point is an end the point lies past.
    let own = Infinity,
      over = Infinity,
      past = false
    for (let k = 0; k <= last; k++) {
      const ax = pts[2 * k]!,
        ay = pts[2 * k + 1]!,
        bx = pts[2 * k + 2]!,
        by = pts[2 * k + 3]!,
        { d2, t } = segDist2(x, y, ax, ay, bx, by)
      if (d2 >= own) continue
      if (lifted || offGrade) {
        const level = road.z[k]! + (road.z[k + 1]! - road.z[k]!) * t + ROAD_LIFT[roadClassOf(road)]
        if (Math.abs(level - z) >= ONE_LEVEL) {
          over = Math.min(over, d2)
          continue
        }
      }
      own = d2
      past =
        (k === 0 && (x - ax) * (bx - ax) + (y - ay) * (by - ay) < 0) ||
        (k === last && (x - bx) * (ax - bx) + (y - by) * (ay - by) < 0)
    }
    // Under its deck, or over its bore: where it comes down to the point's level farther on, the point is still not by it.
    if (over < own && own > side * side) continue
    const title = road.name ?? road.ref
    if (own < near) [near, nearest] = [own, title]
    if (!lifted || past || own > side * side) continue
    const share = own / (road.w / 2) ** 2
    if (share < on) [on, stoodOn] = [share, title]
  }
  return on < Infinity ? stoodOn : nearest
}

/**
 * The road named at (x, y) on ground at `z` (`roadOn`), among the roads of the point's place
 * (`placeAt`: every road within the tiles' `HALO` of it, which is more than REACH) in the whole
 * map's order; where that place is not in memory (never under the player: the host keeps the tiles
 * round it) it names none.
 */
const roadAt = (x: number, y: number, z: number): string | undefined => {
  if (!isResidentAt(x, y)) return undefined
  const { ids, items } = placeAt(x, y).vectors.roads
  return roadOn(
    items.map((line, k) => ({ ...MAP.roads[ids[k]!]!, pts: line.pts, z: line.z })),
    x,
    y,
    z,
    atGrade(x, y),
  )
}

/** Road (if any) and district at (x, y), for someone standing on ground at `z` m a.s.l. (`PlayerViewModel.z`). */
export const locationAt = (
  x: number,
  y: number,
  z: number,
): { readonly road: string | undefined; readonly district: string } => ({
  road: roadAt(x, y, z),
  district: districtAt(x, y).name,
})
