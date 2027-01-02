/**
 * The rail bridges' decks as ground: each is a bridge of a track's class and the ballast's width over
 * the same line (`RAIL_DECK`), so the ground model holds wheels and feet on it as on a road bridge's
 * deck, and the map build raises its parapets and the walls under it alike. Its top lies at the
 * sleepers' (`ROAD_LIFT.track`), 4 cm over the ballast. Imports no map, as the build runs it before
 * the map exists.
 *
 * @module map/rail-decks
 */
import { Ops } from "@typeonce/ritmo-math"

import { DECK_BALLAST } from "./kinds.ts"

/** What a rail bridge's deck counts as: a track's gravel bridge as wide as its ballast. */
export const RAIL_DECK = {
  cls: "track",
  w: DECK_BALLAST.width,
  surface: "gravel",
  bridge: true,
} as const

/**
 * How far a deck runs on over the track's bed past an end where the track goes on over the ground, m, at
 * the end's level: the terrain under the bed falls up to a few metres there, in the cell or two it shares
 * with the cut under the deck, where the ballast as drawn runs on level, and a wheel or a foot dropped
 * off it under the deck's end (by Cesena's bridge 35156715, 2.1 m).
 */
const HEEL = 2

/** A rail piece's line, and whether it is a bridge or in a tunnel. */
interface RailLine {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly bridge?: boolean | undefined
  readonly tunnel?: boolean | undefined
}

/** The point `HEEL` past (ax, ay) from (bx, by). */
const past = (ax: number, ay: number, bx: number, by: number): readonly [number, number] => {
  const length = Ops.hypot(ax - bx, ay - by) || 1
  return [ax + ((ax - bx) * HEEL) / length, ay + ((ay - by) * HEEL) / length]
}

/** The decks of the bridges among `rails`, in order: `RAIL_DECK` on each one's line, run on over the bed (`HEEL`) at each end that no other bridge nor a tunnel goes on from. */
export const railDecks = (rails: ReadonlyArray<RailLine>) => {
  /** How many bridges and tunnels end at each point. */
  const ends = new Map<string, number>()
  for (const { pts, bridge, tunnel } of rails)
    if (bridge === true || tunnel === true)
      for (const key of [pts.slice(0, 2).join(), pts.slice(-2).join()])
        ends.set(key, (ends.get(key) ?? 0) + 1)
  return rails.flatMap(({ pts, z, bridge }) => {
    if (bridge !== true) return []
    const n = pts.length,
      head = ends.get(pts.slice(0, 2).join()) === 1,
      tail = ends.get(pts.slice(-2).join()) === 1
    return [
      {
        ...RAIL_DECK,
        pts: [
          ...(head ? past(pts[0]!, pts[1]!, pts[2]!, pts[3]!) : []),
          ...pts,
          ...(tail ? past(pts[n - 2]!, pts[n - 1]!, pts[n - 4]!, pts[n - 3]!) : []),
        ],
        z: [...(head ? [z[0]!] : []), ...z, ...(tail ? [z.at(-1)!] : [])],
      },
    ]
  })
}
