// The checks location.map-test.ts runs on every built map: the road the HUD names (`roadOn`) to
// someone standing in every named road tunnel, on every named road bridge and under its deck.
import { segD2 } from "../../sim/collide.ts"
import { DECK_SLAB, isBored, isRoadClass, ONE_LEVEL } from "../../sim/map/kinds.ts"
import { PERSON_HEIGHT } from "../../sim/tuning.ts"
import { latticeGround } from "../../tools/build-ground.ts"
import type { JoinedMap } from "../../tools/map-file.ts"
import { segIndex } from "../../tools/spatial-index.ts"
import { roadOn } from "../location.ts"

type Road = JoinedMap["roads"][number]

/** How far apart along a road the checks stand, m. */
const STEP = 2
/** How far in from each mouth or each end of a deck they stand, m. */
const IN = 60
/** A deck's top stands at least this far over the ground where someone fits under it, m. */
const ROOM = DECK_SLAB.depth + PERSON_HEIGHT
/** How near a road's line `roadOn` looks, m, and a metre to spare. */
const REACH = 16

const titleOf = (road: Road): string | undefined => road.name ?? road.ref
const named = (road: Road): boolean =>
  titleOf(road) !== undefined &&
  isRoadClass(road.cls) &&
  road.cls !== "track" &&
  road.cls !== "path"

/** The points STEP apart up to IN from either end of `road`, short of the ends themselves (as much the next road's), on its line and on both edges of its carriageway. */
const stands = ({ pts, w }: Road): Array<readonly [number, number]> => {
  const out: Array<readonly [number, number]> = []
  let whole = 0
  for (let k = 0; k + 3 < pts.length; k += 2)
    whole += Math.hypot(pts[k + 2]! - pts[k]!, pts[k + 3]! - pts[k + 1]!)
  let from = 0
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const [ax, ay, bx, by] = [pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!],
      l = Math.hypot(bx - ax, by - ay)
    if (l === 0) continue
    for (let s = Math.ceil(from / STEP) * STEP; s < from + l; s += STEP) {
      if (s === 0 || (s > IN && s < whole - IN)) continue
      const t = (s - from) / l
      for (const side of [0, w / 2, -w / 2])
        out.push([
          ax + (bx - ax) * t - ((by - ay) / l) * side,
          ay + (by - ay) * t + ((bx - ax) / l) * side,
        ])
    }
    from += l
  }
  return out
}

/** `map`'s ground, and the HUD's name for someone standing at (x, y) on ground at `z`. */
const lookup = (map: JoinedMap) => {
  const { heightmap, roads } = map,
    ground = latticeGround(heightmap, (n) => heightmap.data[n]!, roads),
    lines = segIndex<number>()
  roads.forEach(({ pts }, i) => {
    for (let k = 0; k + 3 < pts.length; k += 2)
      lines.add(pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!, REACH, i)
  })
  const near = (x: number, y: number) => {
    const found = new Set<number>()
    lines.within(x, y, (s) => void found.add(s.data))
    return [...found].sort((a, b) => a - b)
  }
  /** The name there, `without` a road of the map if one is given. */
  const name = (x: number, y: number, z: number, without?: number) =>
    roadOn(
      near(x, y).flatMap((i) => (i === without ? [] : [roads[i]!])),
      x,
      y,
      z,
      ground.atGrade(x, y),
    )
  /**
   * Whether (x, y) at `z` lies in the carriageway of another bridge or tunnel than road `index` named `got` too,
   * where that name is as true: two carriageways the map lays over each other (a twin's edge),
   * or the joint the two meet at.
   */
  const shared = (index: number, got: string | undefined, x: number, y: number, z: number) =>
    near(x, y).some((i) => {
      const { bridge, tunnel, pts, w } = roads[i]!
      if (i === index || titleOf(roads[i]!) !== got || (bridge !== true && tunnel !== true))
        return false
      if (Math.abs(ground.roadLevel(i, x, y)! - z) >= ONE_LEVEL) return false
      for (let k = 0; k + 3 < pts.length; k += 2)
        if (segD2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!) <= (w / 2) ** 2) return true
      return false
    })
  return { ground, name, shared }
}

/** Each road of `roads` with a fault at any stand, `faultAt`'s first and how many. */
const faulty = (
  roads: ReadonlyArray<Road>,
  picked: (road: Road) => boolean,
  faultAt: (road: Road, index: number, x: number, y: number) => string | undefined,
): Array<string> =>
  roads.flatMap((road, index) => {
    if (!named(road) || !picked(road)) return []
    const at = stands(road),
      faults = at.flatMap(([x, y]) => faultAt(road, index, x, y) ?? [])
    return faults.length === 0
      ? []
      : [`${road.id} ${titleOf(road)}: ${faults.length} of ${at.length}, ${faults[0]}`]
  })

/** Every named road tunnel of `map` that the HUD names otherwise to someone in its bore, and in no other (`shared`). */
export const tunnelFaults = (map: JoinedMap): Array<string> => {
  const { ground, name, shared } = lookup(map)
  return faulty(map.roads, isBored, (road, index, x, y) => {
    const z = ground.roadLevel(index, x, y)!
    if (ground.boreAt(x, y, z) === undefined) return undefined
    const got = name(x, y, z)
    return got === titleOf(road) || shared(index, got, x, y, z)
      ? undefined
      : `${got} at (${x.toFixed(1)}, ${y.toFixed(1)})`
  })
}

/**
 * Every named road bridge of `map` that the HUD names otherwise to someone on its deck and no other
 * (`shared`), or that changes the name it shows someone with the room to stand under it.
 */
export const deckFaults = (map: JoinedMap): Array<string> => {
  const { ground, name, shared } = lookup(map)
  return faulty(
    map.roads,
    (road) => road.bridge === true,
    (road, index, x, y) => {
      const z = ground.roadLevel(index, x, y)!,
        grade = ground.atGrade(x, y),
        here = `at (${x.toFixed(1)}, ${y.toFixed(1)})`,
        got = name(x, y, z)
      if (got !== titleOf(road) && !shared(index, got, x, y, z)) return `${got} on it ${here}`
      return z - grade >= ROOM && name(x, y, grade) !== name(x, y, grade, index)
        ? `named under it ${here}`
        : undefined
    },
  )
}
