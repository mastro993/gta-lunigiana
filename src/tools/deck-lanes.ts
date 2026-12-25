// The roads that run along under a road bridge's edge: a road at grade whose centreline never
// crosses the deck's, but whose carriageway the deck covers as far as the middle of its nearer lane,
// so a vehicle in that lane and whoever walks beside it are under the deck. Such a road is under the
// bridge as one crossing it is, and keeps the same clearance (road-levels.ts).
import { isDrivable } from "../sim/map/kinds.ts"
import { lifted } from "./chains.ts"
import { END_RUN } from "./deck-ground.ts"
import type { RoadF } from "./features.ts"
import { arcLengths, boxesMeet, type Crossing, lineBox, nearestAlong, pointAt } from "./geometry.ts"

/** The step a road is walked by beside a deck, m. */
const STEP = 0.5

/**
 * How far off `deck`'s line the centreline of `road` lies, at most, where the deck covers the middle
 * of its nearer lane, m: the deck's half-width and a quarter of the road's.
 */
export const laneReach = (deck: { readonly w: number }, road: { readonly w: number }): number =>
  deck.w / 2 + road.w / 4

/**
 * The stretches of `road` under the edge of `deck` (within `laneReach` of its line, abeam of it), as
 * the point of each nearest the deck's line (`Crossing`: `sa` along the deck, `sb` along the road).
 * None of a road that meets the deck at a node (it climbs onto it) or that crosses it there (its
 * crossing binds it), of a path (it follows its own rule: `clearances`), or within END_RUN of an end
 * of the bridge (`outer`: its first and its last end, no other bridge going on from it), where the
 * deck still meets the ground: a side road beside a bridge's end is on its level.
 */
const lanesUnder = (
  deck: RoadF,
  road: RoadF,
  outer: readonly [boolean, boolean],
): Array<Crossing> => {
  const nodes = new Set(deck.pts.flatMap((v) => (v.id === undefined ? [] : [v.id])))
  if (road.pts.some((v) => v.id !== undefined && nodes.has(v.id))) return []
  const reach = laneReach(deck, road),
    arc = arcLengths(road.pts),
    arcDeck = arcLengths(deck.pts),
    from = outer[0] ? END_RUN : 0,
    to = arcDeck.at(-1)! - (outer[1] ? END_RUN : 0)
  const out: Array<Crossing> = []
  let best: (Crossing & { readonly d: number }) | undefined,
    sides = new Set<boolean>()
  const close = () => {
    if (best !== undefined && sides.size === 1) {
      const { d: _, ...at } = best
      out.push(at)
    }
    best = undefined
    sides = new Set()
  }
  for (let sb = 0; sb <= arc.at(-1)!; sb += STEP) {
    const { x, y } = pointAt(road.pts, arc, sb),
      o = nearestAlong(deck.pts, arcDeck, x, y)
    if (o.d > reach || o.s <= from || o.s >= to) {
      close()
      continue
    }
    sides.add(o.left)
    if (best === undefined || o.d < best.d) best = { x, y, sa: o.s, sb, d: o.d }
  }
  close()
  return out
}

/** A road at grade running along under a bridge's edge: the two, and the point nearest the bridge's line (`lanesUnder`). */
export interface LaneUnder {
  readonly up: RoadF
  readonly down: RoadF
  readonly c: Crossing
}

/** Whether `a` and `b` are the two carriageways of one road, each its own oneway way: they keep on one level (`twinsOf` in road-levels.ts). */
const oneRoad = (a: RoadF, b: RoadF) =>
  a.oneway === true && b.oneway === true && a.ref !== undefined && a.ref === b.ref

/** Every road at grade among `roads` that runs along under the edge of a bridge that passes `over` it, but for the other carriageway of its road. */
export const lanesUnderDecks = (
  roads: ReadonlyArray<RoadF>,
  over: (up: RoadF, down: RoadF) => boolean,
): Array<LaneUnder> => {
  const ends = new Map<string, number>()
  for (const r of roads)
    if (r.bridge === true)
      for (const v of [r.pts[0]!, r.pts.at(-1)!])
        if (v.id !== undefined) ends.set(v.id, (ends.get(v.id) ?? 0) + 1)
  const outer = (id: string | undefined) => id === undefined || ends.get(id) === 1
  const atGrade = roads
    .filter((r) => !lifted(r) && isDrivable(r.cls))
    .map((r) => ({ r, box: lineBox(r.pts) }))
  return roads.flatMap((up) => {
    if (up.bridge !== true || !isDrivable(up.cls)) return []
    const [x0, y0, x1, y1] = lineBox(up.pts),
      open = [outer(up.pts[0]!.id), outer(up.pts.at(-1)!.id)] as const
    return atGrade.flatMap(({ r: down, box }) => {
      const reach = laneReach(up, down)
      if (!boxesMeet([x0 - reach, y0 - reach, x1 + reach, y1 + reach], box)) return []
      if (!over(up, down) || oneRoad(up, down)) return []
      return lanesUnder(up, down, open).map((c) => ({ up, down, c }))
    })
  })
}
