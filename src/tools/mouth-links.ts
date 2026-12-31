// The mouth links: a drivable road's pieces at grade so short that no vehicle stands on one whole, which join a drivable
// bridge's end to a tunnel's mouth and meet no other drivable road (a path's reach opens their walls, parapets.ts). OSM ends a bridge at its abutment and starts a tunnel at its portal
// or its house's wall, and where those stand that close together, the piece between them is the joint of the two: at Gragnola,
// Via Borgo Lucido runs off its bridge over the Lucido into the passage under a house through 2.2 m at grade over the river's
// bank. The bridge's parapets run on along it to the mouth (parapets.ts).
import { isDrivable } from "../sim/map/kinds.ts"
import { VEHICLES } from "../sim/vehicles.ts"
import type { V } from "./geometry.ts"

/**
 * The longest mouth link, m: the shortest vehicle's length (the Ape's, 2.9 m), so that any vehicle on one stands on its deck or
 * in its tunnel too. A longer piece is a road at grade, its ground beside it.
 */
export const LINK = Math.min(...Object.values(VEHICLES).map((v) => v.length))

/** A road as the link finder reads it: its class, whether it is a bridge or in a tunnel, and its line. */
interface Way {
  readonly cls: string
  readonly bridge?: boolean
  readonly tunnel?: boolean
  readonly pts: ReadonlyArray<V>
}

/** A mouth link: the index of its road, its deck's and its tunnel's, and whether its first point is on the deck. */
export interface MouthLink {
  readonly link: number
  readonly deck: number
  readonly tunnel: number
  readonly fromStart: boolean
}

/** A point's key. */
const keyOf = ({ x, y }: V) => `${x},${y}`

/**
 * Every mouth link of `roads`, by index: a drivable road neither a bridge nor in a tunnel, LINK m long at most, one of its ends a
 * drivable bridge's end and the other a drivable tunnel's (a building passage's too), where no other drivable road has a point
 * at either end or along it: a footway sharing a bridge's end with one left both its sides open.
 */
export const mouthLinks = (roads: ReadonlyArray<Way>): Array<MouthLink> => {
  const at = new Map<string, Array<number>>()
  roads.forEach((r, i) => {
    for (const key of new Set(r.pts.map(keyOf))) at.set(key, [...(at.get(key) ?? []), i])
  })
  /** Whether road `j` ends at `key`. */
  const endsAt = (j: number, key: string) => {
    const { pts } = roads[j]!
    return keyOf(pts[0]!) === key || keyOf(pts.at(-1)!) === key
  }
  /** The drivable roads but road `i` with a point at `key`. */
  const othersAt = (i: number, key: string) =>
    at.get(key)!.filter((j) => j !== i && isDrivable(roads[j]!.cls))
  /** The one other drivable road at the end `key` of road `i`, if it ends there too and `kind` says it may: else undefined. */
  const only = (i: number, key: string, kind: (r: Way) => boolean) => {
    const others = othersAt(i, key)
    return others.length === 1 && endsAt(others[0]!, key) && kind(roads[others[0]!]!)
      ? others[0]
      : undefined
  }
  const deckOf = (r: Way) => r.bridge === true && isDrivable(r.cls),
    tunnelOf = (r: Way) => r.tunnel === true && isDrivable(r.cls)
  return roads.flatMap((r, i): Array<MouthLink> => {
    if (r.bridge === true || r.tunnel === true || !isDrivable(r.cls)) return []
    let length = 0
    for (let k = 1; k < r.pts.length; k++)
      length += Math.hypot(r.pts[k]!.x - r.pts[k - 1]!.x, r.pts[k]!.y - r.pts[k - 1]!.y)
    if (length === 0 || length > LINK) return []
    if (r.pts.slice(1, -1).some((p) => othersAt(i, keyOf(p)).length > 0)) return []
    const first = keyOf(r.pts[0]!),
      last = keyOf(r.pts.at(-1)!)
    for (const fromStart of [true, false]) {
      const deck = only(i, fromStart ? first : last, deckOf),
        tunnel = only(i, fromStart ? last : first, tunnelOf)
      if (deck !== undefined && tunnel !== undefined) return [{ link: i, deck, tunnel, fromStart }]
    }
    return []
  })
}
