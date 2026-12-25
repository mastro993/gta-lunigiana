// Where a path's or steps' bridge or bore ends indoors: at a lift, whose shaft joins ways on two
// levels, or at a door with no way on past it. OSM gives a lift one node, which the ways on both its
// levels pass through, and a build that joins ways by their nodes set them all at one height there;
// and a bore ending at a basement's door ends under the ground, never at a mouth in it. Such an end
// takes an id of its own, by its OSM level, so it joins only what goes on from it on that level, and
// the path pass runs its deck or bore level to it (`isIndoor`).
import type { RoadF } from "./features.ts"
import type { Osm, Tags } from "./osm.ts"

/** What the id of an indoor end starts with. */
const INDOOR = "indoor:"

/** Whether node `id` is an indoor end's (`indoorEnds`): no ground, road or approach sets its level. */
export const isIndoor = (id: string): boolean => id.startsWith(INDOOR)

const isLift = (t: Tags | undefined) => t?.highway === "elevator"
const isDoor = (t: Tags | undefined) =>
  (t?.entrance !== undefined && t.entrance !== "no") || (t?.door !== undefined && t.door !== "no")

/** A way's OSM level: its `layer`, else 1 on a bridge, −1 in a bore and 0 at grade, a building's passage included. */
const levelOf = (r: RoadF): number =>
  r.layer ?? (r.bridge === true ? 1 : r.tunnel === true && r.passage !== true ? -1 : 0)

/**
 * `roads` with each indoor end of their paths' and steps' bridges and bores under its own id: at a
 * lift, where no way runs on from it or one leaves it on another level (Vezzano Ligure station's
 * stub 1419380934 off its subway, under the footway 1419380935 leaving the same lift at the
 * street); at a door, where no other way passes it (the 1.4 m bore 717088463 to a basement by Aulla).
 */
export const indoorEnds = (osm: Osm, roads: ReadonlyArray<RoadF>): Array<RoadF> => {
  const indoors = (r: RoadF) =>
    (r.cls === "path" || r.cls === "steps") &&
    (r.bridge === true || (r.tunnel === true && r.passage !== true))
  /** The levels of the ways through each lift's and door's node, one a way. */
  const through = new Map<string, Array<number>>()
  for (const r of roads)
    for (const id of new Set(r.pts.map((v) => v.id))) {
      const tags = id === undefined ? undefined : osm.nodes.get(id)?.tags
      if (isLift(tags) || isDoor(tags)) through.set(id!, [...(through.get(id!) ?? []), levelOf(r)])
    }
  const ends = (r: RoadF, id: string | undefined): id is string => {
    const levels = id === undefined ? undefined : through.get(id)
    if (levels === undefined) return false
    return (
      levels.length === 1 ||
      (isLift(osm.nodes.get(id!)?.tags) && levels.some((level) => level !== levelOf(r)))
    )
  }
  return roads.map((r) => {
    const last = r.pts.length - 1
    if (!indoors(r) || ![r.pts[0]!.id, r.pts[last]!.id].some((id) => ends(r, id))) return r
    return {
      ...r,
      pts: r.pts.map((v, k) =>
        (k === 0 || k === last) && ends(r, v.id)
          ? { ...v, id: `${INDOOR}${v.id}:${levelOf(r)}` }
          : v,
      ),
    }
  })
}
