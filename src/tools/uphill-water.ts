// Watercourses OSM draws up their valley, turned the way their water runs. OSM draws a waterway
// downstream, and its surface never climbs that way (water.ts), so one drawn uphill kept its first
// vertex's level under the whole hill it climbs, in a trench.
import type { WaterF } from "./features.ts"

/**
 * How far (m) the ground climbs from a watercourse's first vertex to its last where it is drawn uphill. Under it lie
 * most of the terrain's own errors along a stream drawn right (the Torrente Gordana's gorge, 9 m on the 10 m DTM) and a
 * canal along a slope (the Canale Lunense, 9 m); the rest (the Torrente Teglia, 15 m up to the mouth of its culvert)
 * lie along the middle of a watercourse, which the waters it joins keep as drawn.
 */
const UPHILL = 10

/** How many of `water`'s pieces hold each OSM node, and how many run on from it. */
const nodesOf = (water: ReadonlyArray<WaterF>) => {
  const held = new Map<string, number>(),
    left = new Map<string, number>()
  for (const { pts } of water)
    for (const [k, { id }] of pts.entries()) {
      if (id === undefined) continue
      held.set(id, (held.get(id) ?? 0) + 1)
      if (k < pts.length - 1) left.set(id, (left.get(id) ?? 0) + 1)
    }
  return { held, left }
}

/**
 * `water` with each piece drawn uphill turned round: the `ground` climbs more than UPHILL m along it,
 * and turning it breaks no stream's way down. So no other water holds its last vertex, and at its
 * first either no other water stands or some runs on from there, which takes its water as a
 * tributary's. Nor is one turned with an end off the ground `real` holds (all of it by default, as
 * in play): past the listed tiles the DTM's edge is drawn on, and the Canale di Suvero, which falls
 * 213 m to their edge, read a mountain beyond it. Turned, the unnamed stream 788260386 beside the
 * SP52 falls 34 m with its ground instead of holding 765.7 m under it, 34.8 m down from the road's
 * shoulder.
 */
export const turnDownhill = (
  water: ReadonlyArray<WaterF>,
  ground: (x: number, y: number) => number,
  real: (x: number, y: number) => boolean = () => true,
): Array<WaterF> => {
  const { held, left } = nodesOf(water)
  /** How many of `counts` at node `id` are other pieces than the one asking, which counts once in each. */
  const others = (counts: ReadonlyMap<string, number>, id: string | undefined) =>
    id === undefined ? 0 : counts.get(id)! - 1
  return water.map((piece) => {
    const first = piece.pts[0]!,
      last = piece.pts.at(-1)!
    if (!real(first.x, first.y) || !real(last.x, last.y)) return piece
    if (ground(last.x, last.y) - ground(first.x, first.y) <= UPHILL) return piece
    if (others(held, last.id) > 0) return piece
    if (others(held, first.id) > 0 && others(left, first.id) === 0) return piece
    return { ...piece, pts: piece.pts.toReversed() }
  })
}
