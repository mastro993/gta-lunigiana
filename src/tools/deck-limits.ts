// The levels a bridge or a tunnel asks its two ends to keep, for those a first fit of the roads left
// short. A road fitted in an earlier chain sets the junction a deck ends at, or one a few metres
// from its end, at the ground, a level the deck's own fit cannot move: the deck then stands short of
// its clearance, or its fit moves its free end and the road from there to the junction is drawn
// straight, however steep. `reopen` finds those ends once every road is fitted; the roads are then
// fitted again, each junction kept within reach of the levels those ends ask (`limits`, read by
// junction-reach.ts), as of the rail's clearances (`roadLimits` in rail-levels.ts). A deck that
// clears as first fitted asks nothing: asked of every deck, the coast's tertiary bridge 160009179
// over the A12, which its hump clears, rose 7.9 and 7.5 m at its ends. A bridge's end on the face of
// a bank asks too, whatever it crosses: the level the roads at grade from it climb to those on the
// bank's top from, within their grade (`onBank`).
import { type Linear, lifted, type Link } from "./chains.ts"
import type { Ask } from "./deck-humps.ts"
import { arcLengths, type V } from "./geometry.ts"
import { KNOT, type Limit } from "./junction-reach.ts"
import type { Bound } from "./profiles.ts"
import { UNMET } from "./road-levels.ts"

/** An end of a deck or a bore, which may run over several pieces, and what its clearances asked of it (`Ask`), at its arc length `s` along the piece it ends. */
export interface DeckEnd {
  readonly v: V
  readonly pieces: ReadonlySet<Linear>
  readonly asks: ReadonlyArray<Ask & { readonly s: number }>
}

/** What the limits are read from. */
interface DeckLimitsInput {
  /** Every road a pass fits, with the steepest grade its fit draws. */
  readonly links: ReadonlyArray<{ readonly piece: Linear; readonly grade: number }>
  readonly ground: (x: number, y: number) => number
  /** The level set at a node. */
  readonly zOf: (id: string) => number | undefined
  /** The ends of the decks and bores fitted, by the piece each ends (`deckEnds` in profiles.ts). */
  readonly ends: ReadonlyMap<Linear, ReadonlyArray<DeckEnd>>
  /** The bridges and tunnels left short of a clearance (`short` in road-levels.ts). */
  readonly short: () => ReadonlySet<Linear>
}

/**
 * The levels the ends of the roads' decks and bores ask of the junctions round them: `limits`, by
 * the piece each ends (`Graded.limits`), none until `reopen` finds the end; `bounds`, the same for
 * the fit of a chain those pieces lie on, for an end that is no junction, as the deck's own road runs
 * on through it (`junctionReach` reads no piece of the chain it is asked for: 1202071335's near end
 * kept the level the first fit gave it, issue #297); and `reopen`, which once
 * the passes are fitted adds the ends that asked a level the roads do not keep: both of a deck left
 * short of a clearance, and one a road at grade leaves past the steepest grade its fit draws and
 * past the ground's climb; and each bridge's end on a bank's face (`onBank`). It returns whether it added any: the roads are to be fitted again.
 */
export const deckLimits = ({ links, ground, zOf, ends, short }: DeckLimitsInput) => {
  // The roads at grade by the nodes at their ends, walked out from there.
  const leaving = new Map<
    string,
    Array<{ readonly pts: ReadonlyArray<V>; readonly grade: number }>
  >()
  // How many roads pass each node.
  const passing = new Map<string, number>()
  for (const { piece, grade } of links) {
    for (const { id } of piece.pts)
      if (id !== undefined) passing.set(id, (passing.get(id) ?? 0) + 1)
    if (lifted(piece)) continue
    for (const pts of [piece.pts, [...piece.pts].reverse()]) {
      const { id } = pts[0]!
      if (id === undefined) continue
      const list = leaving.get(id)
      if (list === undefined) leaving.set(id, [{ pts, grade }])
      else list.push({ pts, grade })
    }
  }
  // The ways at grade from each node to the next ones along them, and the most each climbs there.
  const steps = new Map<
    string,
    Array<{ readonly to: string; readonly length: number; readonly climb: number }>
  >()
  for (const { piece, grade } of links) {
    if (lifted(piece)) continue
    const s = arcLengths(piece.pts)
    let last: { readonly id: string; readonly s: number } | undefined
    piece.pts.forEach(({ id }, i) => {
      if (id === undefined) return
      if (last !== undefined) {
        const length = s[i]! - last.s
        for (const [from, to] of [
          [last.id, id],
          [id, last.id],
        ] as const)
          steps.set(from, [...(steps.get(from) ?? []), { to, length, climb: grade * length }])
      }
      last = { id, s: s[i]! }
    })
  }
  /**
   * The least level of bridge's end `v` from which the roads at grade from it reach each node within
   * KNOT m along them within the steepest grade their fits draw, where it stands lower by more than
   * UNMET: on the face of a bank, as OSM ends the SS330's viaduct at Albiano (1022228595) 20 m short
   * of the roads on its top. The ground climbs there as steeply as the roads would, and it is no
   * ground a road follows: taken at it, the deck ended at 33.5 m, 6.6 m under those roads, and its
   * ramps climbed to them at 31 and 60%.
   */
  const onBank = (v: V): number | undefined => {
    const z = v.id === undefined ? undefined : zOf(v.id)
    if (z === undefined) return undefined
    const climbs = new Map([[v.id!, 0]]),
      ways = [{ id: v.id!, length: 0, climb: 0 }]
    let least = z + UNMET
    for (let way = ways.pop(); way !== undefined; way = ways.pop())
      for (const { to, ...step } of steps.get(way.id) ?? []) {
        const length = way.length + step.length,
          climb = way.climb + step.climb
        if (length > KNOT || (climbs.get(to) ?? Infinity) <= climb) continue
        climbs.set(to, climb)
        ways.push({ id: to, length, climb })
      }
    for (const [id, climb] of climbs) least = Math.max(least, (zOf(id) ?? -Infinity) - climb)
    return least > z + UNMET ? least : undefined
  }
  /** Whether a road at grade leaves the deck's end `v` past its grade, on the way to the next node another road passes. */
  const steep = (v: V): boolean =>
    (v.id === undefined ? [] : (leaving.get(v.id) ?? [])).some(({ pts, grade }) => {
      let j = 1
      while (j + 1 < pts.length && (passing.get(pts[j]!.id ?? "") ?? 0) < 2) j++
      const to = pts[j]!,
        z = to.id === undefined ? undefined : zOf(to.id)
      if (z === undefined) return false
      const reach = Math.max(
        grade * arcLengths(pts)[j]!,
        Math.abs(ground(v.x, v.y) - ground(to.x, to.y)),
      )
      return Math.abs(z - zOf(v.id!)!) > reach + UNMET
    })
  // The ends found, by the piece each ends, and whether each is asked its whole level (`Ask.z`), as
  // the road from it is to come within its grade, or only its share (`Ask.eased`).
  const found = new Map<Linear, Map<V, boolean>>()
  // The least level of each bridge's end found on a bank (`onBank`), by the piece it ends.
  const raised = new Map<Linear, Map<V, number>>()
  const limits = (piece: Linear): ReadonlyArray<Limit & { readonly v: V }> => {
    const by = found.get(piece),
      up = raised.get(piece)
    if (by === undefined && up === undefined) return []
    return (ends.get(piece) ?? []).flatMap(({ v, asks }) => {
      const whole = by?.get(v),
        least = up?.get(v)
      return [
        ...(whole === undefined
          ? []
          : asks.map(({ s, kind, z, eased }) => ({ v, s, kind, z: whole ? z : eased }))),
        ...(least === undefined
          ? []
          : [
              {
                v,
                s: v.id === piece.pts[0]!.id ? 0 : arcLengths(piece.pts).at(-1)!,
                kind: "min" as const,
                z: least,
              },
            ]),
      ]
    })
  }
  const bounds = (chain: ReadonlyArray<Link<Linear>>): Array<Bound> =>
    chain.flatMap(({ item }) =>
      limits(item).map(({ v: { x, y }, z, kind }) => ({ x, y, z, kind, on: item })),
    )
  const reopen = (): boolean => {
    const left = short()
    let added = false
    for (const [piece, list] of ends)
      for (const { v, pieces, asks } of list) {
        const least = piece.bridge === true ? onBank(v) : undefined
        if (least !== undefined) {
          raised.set(piece, (raised.get(piece) ?? new Map<V, number>()).set(v, least))
          added = true
        }
        const by = found.get(piece) ?? new Map<V, boolean>(),
          was = by.get(v)
        if (asks.length === 0 || was === true) continue
        const whole = steep(v)
        if (!whole && (was === false || ![...pieces].some((p) => left.has(p)))) continue
        found.set(piece, by.set(v, whole))
        added = true
      }
    return added
  }
  return { limits, bounds, reopen }
}
