// The OSM waterways' sizes no terrain shows, by name and kind (`waterSize`), and how much water comes
// down each (`upstreamKm`). A stream's or a river's width by reach is water-reaches.ts's.
import { PLAIN } from "../sim/map/kinds.ts"
import { toLocal } from "./geometry.ts"
import type { Osm, OsmWay } from "./osm.ts"

/** Water width, gravel-bed half-width and depth of a watercourse, m. */
export interface WaterSize {
  readonly w: number
  readonly bed: number
  readonly depth: number
}

/**
 * Watercourses measured by hand, whose channel the terrain does not show. The Parmignola, the
 * regional border (its names in OSM), runs 5 m wide between its banks all its course (median of 146
 * sections on the NC5, 4.6-5.5 m by reach), and so does the Canale Lunense, lined (3.3-6.3 m, median
 * 5.3, 80 sections). Cesena's Borello and Mazzocco have no banks in OSM and are read on its 5 m DTM,
 * in sections 60 m apart: the Borello's floor is 10 m wide within 0.5 m of its lowest point and 18 m
 * within 1 m (medians of 177 sections), a channel 12 m between steep banks with no gravel beside it.
 * At 4 m a yearly spate would run over its road bridges, and a 22 m bed cut 9 m away under a house
 * 11 m off its line by its mouth. The Mazzocco's is 28 and 70 m (78 sections). The Lucido's river,
 * from Monzone to Gragnola, runs in 22 m of gravel on the 2010 orthophoto, where its channel gives 16:
 * it is where the game starts.
 */
const MEASURED: Readonly<Record<string, WaterSize & { readonly only?: "river" }>> = {
  "Torrente Lucido": { w: 11, bed: 11, depth: 2.5, only: "river" },
  "Torrente Parmignola": { w: 5, bed: 3.5, depth: 1 },
  Parmignola: { w: 5, bed: 3.5, depth: 1 },
  "Canale Lunense": { w: 5, bed: 3.5, depth: 1 },
  "Torrente Borello": { w: 12, bed: 6, depth: 2.5 },
  "Torrente Mazzocco": { w: 14, bed: 11, depth: 2.5 },
}

/** The size measured by hand of the watercourse `name`, if it is one of `MEASURED` (the Lucido's for its river alone); a river's 2.5 m deep. */
export const measuredSize = (
  name: string | undefined,
  kind: "river" | "stream",
): WaterSize | undefined => {
  const found = name !== undefined && Object.hasOwn(MEASURED, name) ? MEASURED[name] : undefined
  if (found === undefined || (found.only ?? kind) !== kind) return undefined
  const { w, bed, depth } = found
  return { w, bed, depth: kind === "river" ? 2.5 : depth }
}

/**
 * The size of a small or a dug watercourse by its name and `waterway` alone: 4 m of water where OSM
 * names it, 2 m where it does not. A canal on the plain (`PLAIN`, `z` its mean ground) is 4 m
 * between its banks on the NC5 (median of 360 sections along 37 ways, 2.8-7.2 m between the 10th and
 * the 90th percentile), where a ditch, whose channel the NC5 draws at half its sections, keeps 2 m.
 */
export const waterSize = (
  name: string | undefined,
  kind: "river" | "stream",
  z: number,
  waterway?: string,
): WaterSize =>
  measuredSize(name, kind) ?? {
    w: name === undefined && !(waterway === "canal" && z < PLAIN) ? 2 : 4,
    bed: 3,
    depth: kind === "river" ? 2.5 : 1,
  }

/** Water that comes in at a point from beyond the extracts, as `km` of watercourse, down the way `name`d so. */
interface Inflow {
  readonly name: string
  readonly at: readonly [number, number]
  readonly km: number
}

/** How far the watercourse an inflow comes down may lie from its point, m. */
const INFLOW_REACH = 300

/**
 * The km of watercourse draining into a node of one of `ways` (OSM's waterways, each flowing from
 * its first node to its last): the way itself down to the node, every way ending on it so far, and
 * theirs, each counted once, so the water above a braid's two arms counts once; and the `inflows`
 * that come in down any of them. A way that starts on a river is an arm, which brings the river's
 * water, where it has the river's name, or the river ends there; where the river goes on under its
 * own name, it is a mill's or a ditch's and brings none of it. A measure of the catchment the build
 * has before the terrain is carved. Undefined for a node off the way.
 */
export const upstreamKm = (
  osm: Osm,
  ways: ReadonlyArray<OsmWay>,
  inflows: ReadonlyArray<Inflow> = [],
): ((way: OsmWay, node: string) => number | undefined) => {
  const into = new Map<string, Array<OsmWay>>(),
    lengths = new Map<string, ReadonlyArray<number>>(),
    brought = new Map<string, number>(),
    leaving = new Map<string, Array<OsmWay>>()
  const place = (id: string) => {
    const n = osm.nodes.get(id)!
    return toLocal(n.lat, n.lon)
  }
  for (const way of ways) {
    const at = way.nds.map(place)
    lengths.set(
      way.id,
      at.map(([x, y], k) =>
        k === 0 ? 0 : Math.hypot(x - at[k - 1]![0], y - at[k - 1]![1]) / 1000,
      ),
    )
    const end = way.nds.at(-1)!
    into.set(end, [...(into.get(end) ?? []), way])
    for (const id of way.nds.slice(0, -1)) leaving.set(id, [...(leaving.get(id) ?? []), way])
  }
  for (const { name, at, km } of inflows) {
    let best = INFLOW_REACH,
      nearest: OsmWay | undefined
    for (const way of ways)
      if (way.tags.name === name)
        for (const id of way.nds) {
          const [x, y] = place(id),
            d = Math.hypot(x - at[0], y - at[1])
          if (d < best) [best, nearest] = [d, way]
        }
    if (nearest !== undefined) brought.set(nearest.id, (brought.get(nearest.id) ?? 0) + km)
  }
  const along = (way: OsmWay): ReadonlyMap<string, number> => {
    const at = new Map<string, number>(),
      /** The last node each way is counted down to; `way` counts itself. */
      counted = new Map([[way.id, Infinity]]),
      open: Array<readonly [OsmWay, number]> = []
    let total = brought.get(way.id) ?? 0
    const count = (w: OsmWay, last: number) => {
      const from = counted.get(w.id) ?? -1
      if (last <= from) return
      if (from < 0) total += brought.get(w.id) ?? 0
      counted.set(w.id, last)
      for (let k = from + 1; k <= last; k++) {
        total += lengths.get(w.id)![k]!
        open.push([w, k])
      }
    }
    /** Counts the ways that bring water to `w` at its node `k`. */
    const gather = (w: OsmWay, k: number) => {
      if (k === w.nds.length - 1) return // those ending with it flow on into the next way, not into it
      const id = w.nds[k]!,
        { name } = w.tags,
        out = k === 0 ? leaving.get(id)! : []
      for (const up of into.get(id) ?? []) {
        const river = up.tags.name,
          goesOn = river !== undefined && river !== name && out.some((o) => o.tags.name === river)
        if (!goesOn) count(up, up.nds.length - 1)
      }
      if (name !== undefined)
        for (const o of out) if (o.tags.name === name) count(o, o.nds.indexOf(id))
    }
    way.nds.forEach((node, k) => {
      total += lengths.get(way.id)![k]!
      gather(way, k)
      for (let next = open.pop(); next !== undefined; next = open.pop()) gather(...next)
      at.set(node, total)
    })
    return at
  }
  const known = new Map<string, ReadonlyMap<string, number>>()
  return (way, node) => {
    let at = known.get(way.id)
    if (at === undefined) known.set(way.id, (at = along(way)))
    return at.get(node)
  }
}
