// The culverts `extractWater` drops, found again for the catchments to burn (issue #24).
import { type Clip, lineVertices, toPlay, WATERCOURSES, type WaterF } from "./features.ts"
import type { V } from "./geometry.ts"
import { type Osm } from "./osm.ts"
import { clipBeyond } from "./play-area.ts"
import { upstreamKm, waterSize } from "./water-sizes.ts"

/** How far the ground along `line` (every 2 m) stands over its first vertex, m. */
const riseOf = (line: ReadonlyArray<V>, ground: (x: number, y: number) => number): number => {
  const z0 = ground(line[0]!.x, line[0]!.y)
  let rise = 0
  for (let k = 0; k + 1 < line.length; k++) {
    const a = line[k]!,
      b = line[k + 1]!,
      n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2))
    for (let s = 0; s <= n; s++)
      rise = Math.max(rise, ground(a.x + ((b.x - a.x) * s) / n, a.y + ((b.y - a.y) * s) / n) - z0)
  }
  return rise
}

/**
 * How far the ground over a culvert stands over its upstream end, m, for the catchments to burn it:
 * under a road's embankment the pit its upstream end makes fills a few metres and spills over it, as
 * the water does, but where the ground rises so high the pit's lake would drown the valley (10 m
 * at a 5 % fall is 200 m of it, and the sill is the lowest rim round it) the water must go through.
 */
const CULVERT_SILL = 10

/**
 * The culverts `extractWater` drops (a `tunnel=culvert` way no survey shows in the open) under
 * ground standing more than CULVERT_SILL over their upstream end, cut by each of `clips` (the play
 * area's and what lies beyond it, by default). They are no water the game draws, but the catchments
 * burn them like the rest, owning no node: a stream that goes under a hill in one would end in a pit
 * its upstream end, which the priority flood fills to the lowest rim round it, and D8 runs the
 * stream across the lake into whatever lies by that rim (the Torrente Teglia's 26 km² under
 * Pontremoli's ridge, 31 m over its upstream end, ran into a tributary's trench).
 */
export const extractCulverts = (
  osm: Osm,
  ground: (x: number, y: number) => number,
  open: (pts: ReadonlyArray<V>) => boolean = () => false,
  clips: ReadonlyArray<Clip> = [toPlay, clipBeyond],
): Array<WaterF> => {
  const watercourses = [...osm.ways.values()].filter((w) => WATERCOURSES.has(w.tags.waterway ?? ""))
  const drained = upstreamKm(osm, watercourses)
  return watercourses
    .filter((w) => w.tags.tunnel === "culvert")
    .flatMap((w) => {
      const t = w.tags,
        kind = t.waterway === "river" ? "river" : "stream",
        line = lineVertices(osm, w.nds)
      if (open(line) || riseOf(line, ground) <= CULVERT_SILL) return []
      return clips
        .flatMap((clip) => clip(line))
        .map(({ pts, from }): WaterF => {
          const z = pts.reduce((s, p) => s + ground(p.x, p.y), 0) / pts.length
          return {
            id: +w.id,
            kind,
            ...(t.name ? { name: t.name } : {}),
            ...waterSize(t.name, kind, z, drained(w)),
            pts,
            from,
          }
        })
    })
}
