// The road passes, after the rail's: every road of ROAD_PASSES profiled class by class, each chain
// from the levels set before it, over or under the ways it crosses (road-levels.ts, rail-levels.ts);
// a pass fitted again in another order where it leaves a bridge short over a road fitted after it
// (`unmet`), and all of them where a junction pinned before a deck or a bore left that short, or the
// road from it too steep (deck-limits.ts).
import { chainsOf, type Linear, type Link } from "./chains.ts"
import { deckLimits } from "./deck-limits.ts"
import type { RoadF } from "./features.ts"
import type { Graded, Limit } from "./junction-reach.ts"
import { type makeProfiler, ROAD_PASSES } from "./profiles.ts"
import type { railLevels } from "./rail-levels.ts"
import type { roadLevels } from "./road-levels.ts"

/** The most times a road pass is fitted again in another order (`unmet`), and all of them for the decks they left short (`reopen`). */
const MAX_REFITS = 3

/** The roads of a pass's classes. */
const ofClass = (roads: ReadonlyArray<RoadF>, cls: ReadonlyArray<string>) =>
  roads.filter((r) => cls.includes(r.cls))

/**
 * Every road a pass profiles, at the steepest grade its fit draws, which a junction keeps within
 * reach of (junction-reach.ts), with the levels it keeps on the way: what the readers in `limits`
 * give, which `roadPasses` adds once the rail's levels are set.
 */
export const roadLinks = (roads: ReadonlyArray<RoadF>) => {
  const limits: Array<(piece: Linear) => ReadonlyArray<Limit>> = []
  const links: Array<Graded> = ROAD_PASSES.flatMap(({ classes, grade, relax }) =>
    ofClass(roads, classes).map((piece) => ({
      piece,
      grade: relax * grade,
      limits: () => limits.flatMap((of) => of(piece)),
    })),
  )
  return { links, limits }
}

/** What the road passes read. */
interface RoadPassesInput {
  readonly roads: ReadonlyArray<RoadF>
  /** The uncarved ground. */
  readonly ground: (x: number, y: number) => number
  /** The roads' links the profiler was made with (`roadLinks`). */
  readonly reach: ReturnType<typeof roadLinks>
  readonly profiler: ReturnType<typeof makeProfiler>
  readonly rail: Pick<ReturnType<typeof railLevels>, "roadBounds" | "roadLimits">
  readonly overpasses: ReturnType<typeof roadLevels>
}

/** Profiles every road of ROAD_PASSES, its claims on the grid recorded in the profiler's. */
export const roadPasses = ({
  roads,
  ground,
  reach: { links, limits },
  profiler: { profile, grown, nodeZ, deckEndsOf, save, restore },
  rail: { roadBounds, roadLimits },
  overpasses,
}: RoadPassesInput): void => {
  const railLimits = roadLimits()
  const decks = deckLimits({
    links,
    ground,
    zOf: (id) => nodeZ.get(id),
    ends: deckEndsOf,
    short: overpasses.short,
  })
  limits.push((piece) => railLimits.get(piece) ?? [], decks.limits)
  const unfitted = save()
  for (let refit = 0; ; refit++) {
    for (const { classes, ...pass } of ROAD_PASSES) {
      const chains = chainsOf(ofClass(roads, classes)),
        before = save()
      for (let round = 0; ; round++) {
        const order = new Map<ReadonlyArray<Link<RoadF>>, number>()
        for (const ch of grown(chains)) {
          order.set(ch, order.size)
          profile(ch, { w: (r) => r.w, ...pass, mouths: true, reach: true, meets: true }, [
            ...roadBounds(ch),
            ...overpasses.bounds(ch),
            ...decks.bounds(ch),
          ])
        }
        const short = overpasses.unmet(chains, (ch) => order.get(ch)!)
        if (short.length === 0 || round === MAX_REFITS) break
        for (const ch of short) overpasses.rise(ch)
        restore(before)
      }
    }
    if (refit === MAX_REFITS || !decks.reopen()) return
    restore(unfitted)
  }
}
