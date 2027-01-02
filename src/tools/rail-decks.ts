import { DECK_BALLAST } from "../sim/map/kinds.ts"
// The rail bridges' decks as the roads the build walls and stands people on (src/sim/map/rail-decks.ts):
// their parapets (parapets.ts) and the walls round the low space under them (deck-walls.ts) are a
// road bridge's.
import { RAIL_DECK, railDecks } from "../sim/map/rail-decks.ts"
import type { Line } from "./deck-space.ts"
import type { RailF, RoadF } from "./features.ts"
import { segIndex } from "./spatial-index.ts"

/** How far off its line a track on the ground goes on from a deck beside it, m: its ballast, and a car driven along it. */
const BED = DECK_BALLAST.width / 2 + 0.5

/** The decks of the bridges among `rails` as roads (`RAIL_DECK`), in order. */
export const railDeckRoads = (rails: ReadonlyArray<RailF>): ReadonlyArray<RoadF> =>
  rails.flatMap(({ id, pts, bridge }) =>
    bridge === true ? [{ ...RAIL_DECK, id, private: true, rail: true as const, pts }] : [],
  )

/** The decks of the bridges among `rails` (each with its line as shipped), as roads, those roads' lines, the lines the game stands bodies on (`railDecks`: run on over the track's bed) and their places in `rails`, in order. */
export const railDeckWays = (
  rails: ReadonlyArray<Line & { readonly r: RailF }>,
): {
  readonly roads: ReadonlyArray<RoadF>
  readonly lines: ReadonlyArray<Line>
  readonly ground: ReadonlyArray<Line>
  readonly of: ReadonlyArray<number>
} => {
  const of = rails.flatMap(({ r }, i) => (r.bridge === true ? [i] : [])),
    bridges = of.map((i) => rails[i]!)
  return {
    roads: railDeckRoads(bridges.map(({ r }) => r)),
    lines: bridges.map(({ pts, z }) => ({ pts, z })),
    ground: railDecks(
      rails.map(({ r, pts, z }) => ({ pts, z, bridge: r.bridge, tunnel: r.tunnel })),
    ),
    of,
  }
}

/**
 * The level of the track on the ground (neither on a bridge nor in a tunnel) among `rails` whose ballast reaches (x, y), if any: what
 * a rail bridge's deck goes on onto beside it. The bed that carries on from a bridge ends square at the joint: round it, it opened the
 * last metre of the bridge's own parapets, as a road did of a road bridge's before issue #488.
 */
export const trackBeds = (
  rails: ReadonlyArray<
    Line & {
      readonly r: { readonly bridge?: boolean | undefined; readonly tunnel?: boolean | undefined }
    }
  >,
): ((x: number, y: number) => number | undefined) => {
  const beds = segIndex<{
      readonly za: number
      readonly zb: number
      readonly fromDeck: boolean
      readonly toDeck: boolean
    }>(),
    place = (pts: ReadonlyArray<number>, k: number) => `${pts[2 * k]},${pts[2 * k + 1]}`,
    joints = new Set(
      rails.flatMap(({ r, pts, z }) =>
        r.bridge === true ? [place(pts, 0), place(pts, z.length - 1)] : [],
      ),
    )
  for (const { r, pts, z } of rails)
    if (r.bridge !== true && r.tunnel !== true)
      for (let k = 0; k + 1 < z.length; k++)
        beds.add(pts[2 * k]!, pts[2 * k + 1]!, pts[2 * k + 2]!, pts[2 * k + 3]!, BED, {
          za: z[k]!,
          zb: z[k + 1]!,
          fromDeck: joints.has(place(pts, k)),
          toDeck: joints.has(place(pts, k + 1)),
        })
  return (x, y) => {
    let level: number | undefined
    beds.within(x, y, ({ ax, ay, bx, by, data: { za, zb, fromDeck, toDeck } }, _, t) => {
      if (fromDeck && (x - ax) * (bx - ax) + (y - ay) * (by - ay) < 0) return
      if (toDeck && (x - bx) * (ax - bx) + (y - by) * (ay - by) < 0) return
      level = za + (zb - za) * t
    })
    return level
  }
}
