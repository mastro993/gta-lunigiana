// The roads' bends as curves. OSM draws a road as straights from node to node, so each bend is a run
// of corners and a street's turn a point; here each is rounded (`roundCorners`), along the chain the
// road makes through the ways OSM splits it into, before anything stands on it or reads its line.
import { isBored, isDrivable } from "../sim/map/kinds.ts"
import { chainsOf, type Linear, type Link } from "./chains.ts"
import { r1, type V } from "./geometry.ts"
import { roundCorners, type Rounding, turnOf } from "./round-corners.ts"

/**
 * How a road's bends are rounded:
 * - `turn`: under it a vertex is a smooth curve's own.
 * - `off`: about OSM's accuracy, so the curve is as true to the road as OSM's straights are.
 * - `radius`: a driver steers a wider bend as a straight.
 * - `near`: none, so a road runs through every node OSM has of it but a corner between long straights.
 * - `keep`: the map's own 0.1 m grid. At half of it the roads held 1.4 times the vertices for no bend a player can see.
 * - `sharp`: a sharp turn is sharp in the real street too (the user's choice, 2027-01-02): a right angle between straights keeps
 *   within 0.3 m of its point, and only a bend, which OSM draws in several nodes, is a wide curve.
 * - `lead`: a long straight is one in the real road, where OSM's mappers saw no bend to draw a node for: one of 80 m or more
 *   bowed 0.4 m at the median and 1.1 m at one in ten, and the SR445's 172 m tunnel by Groppoli was a bend.
 */
export const ROAD_ROUNDING: Rounding = {
  turn: 3,
  off: 1.5,
  radius: 500,
  near: 0,
  keep: 0.1,
  sharp: { from: 30, to: 60, off: 0.3, reach: 15 },
  lead: 20,
}
/** Past a junction a road runs on into the way most nearly straight on, turning at most `turn` degrees (headings over `span` m). */
const THROUGH = { turn: 45, span: 10 }
/** How many vertices past a loop's joint, or into the bore a road runs into, its curve is led by: the spline reads one past a segment, and a corner slides by the next. */
const WRAP = 3

const walked = <T extends Linear>({ item, rev }: Link<T>): ReadonlyArray<V> =>
  rev ? [...item.pts].reverse() : item.pts

/** `pts` with no two in a row on one 0.1 m point of the map: of two, the one `held` says stays, else the one with an id. */
const apart = (pts: ReadonlyArray<V>, held: (v: V) => boolean): Array<V> => {
  const rank = (v: V) => (held(v) ? 2 : v.id === undefined ? 0 : 1)
  const out: Array<V> = []
  for (const v of pts) {
    const prev = out.at(-1)
    if (prev === undefined || r1(prev.x) !== r1(v.x) || r1(prev.y) !== r1(v.y)) out.push(v)
    else if (rank(v) > rank(prev)) out[out.length - 1] = v
  }
  return out
}

/**
 * `roads` with the bends of those a car drives rounded, in the same order; paths and steps keep OSM's corners. A vertex another
 * line runs through (a junction, a level crossing, a culvert; `others` are the rail and the water) and each end of a way stays
 * where OSM has it, and the curve runs through it. A bore takes no curve from the road outside: turned toward it, its mouth left
 * three portals no room (Cesena's trunk tunnel 34433040's, both of Lunigiana's service tunnel 85526654's). The road outside curves into it. A curve keeps none of its own vertices where not `inside`, the play area.
 */
export const curveRoads = <T extends Linear & { readonly cls: string }>(
  roads: ReadonlyArray<T>,
  others: ReadonlyArray<Linear>,
  inside: (x: number, y: number) => boolean,
): Array<T> => {
  /** How many segments meet at each id: 2 along one road, more where lines meet. */
  const meets = new Map<string, number>()
  for (const { pts } of [...roads, ...others])
    pts.forEach((v, i) => {
      if (v.id !== undefined)
        meets.set(v.id, (meets.get(v.id) ?? 0) + (i === 0 || i === pts.length - 1 ? 1 : 2))
    })
  const meeting = (v: V) => (v.id === undefined ? 0 : meets.get(v.id)!)
  const curved = new Map<T, ReadonlyArray<V>>()

  /** Curves `chain`, led by the line `into` it and the line `on` from it. */
  const curve = (
    chain: ReadonlyArray<Link<T>>,
    into: ReadonlyArray<V> = [],
    on: ReadonlyArray<V> = [],
  ) => {
    // One line through the chain's joints; `cuts` are its members' ends in it.
    const line: Array<V> = [walked(chain[0]!)[0]!],
      cuts = [0]
    for (const link of chain) {
      line.push(...walked(link).slice(1))
      cuts.push(line.length - 1)
    }
    const last = line.length - 1
    const loop = line[0]!.id !== undefined && line[0]!.id === line[last]!.id && last > WRAP
    const before = loop ? line.slice(last - WRAP, last) : into.slice(0, -1).slice(-WRAP),
      after = loop ? line.slice(1, WRAP + 1) : on.slice(1, WRAP + 1)
    // Each vertex an object of its own, so the ones that stay are found again on the curve.
    const all = [...before, ...line, ...after].map((v) => ({ ...v }))
    const ends = cuts.map((k) => all[before.length + k]!)
    const held = new Set<V>(ends)
    all.forEach((v, i) => {
      if (i < before.length || i > before.length + last || meeting(v) > 2) held.add(v)
    })
    const rounded = roundCorners(
      all,
      () => true,
      (i) => !held.has(all[i]!),
      ROAD_ROUNDING,
    )
    chain.forEach(({ item, rev }, k) => {
      const pts = apart(
        rounded.slice(rounded.indexOf(ends[k]!), rounded.indexOf(ends[k + 1]!) + 1),
        (v) => held.has(v),
      )
      // Every vertex of `all` still has its id or is held: the rest are the curve's.
      const marked = pts.flatMap((v): ReadonlyArray<V> => {
        if (v.id !== undefined || held.has(v)) return [v]
        return inside(v.x, v.y) ? [{ ...v, curve: true }] : []
      })
      curved.set(item, rev ? marked.reverse() : marked)
    })
  }

  /** Curves the stretches of `chain` in a bore and out of one, each on its own. */
  const curveOut = (chain: ReadonlyArray<Link<T>>) => {
    const bored = (k: number) => chain[k] !== undefined && isBored(chain[k].item)
    for (let from = 0, k = 1; k <= chain.length; k++) {
      if (k < chain.length && bored(k) === bored(from)) continue
      curve(
        chain.slice(from, k),
        !bored(from) && from > 0 ? walked(chain[from - 1]!) : [],
        !bored(from) && k < chain.length ? walked(chain[k]!) : [],
      )
      from = k
    }
  }

  for (const chain of chainsOf(
    roads.filter((r) => isDrivable(r.cls)),
    THROUGH,
  )) {
    // Two roads that end on a third from one side meet there and no more: neither runs on into the other.
    let from = 0
    for (let k = 1; k < chain.length; k++) {
      const into = walked(chain[k - 1]!),
        on = walked(chain[k]!)
      if (meeting(on[0]!) <= 2 || turnOf(into.at(-2)!, on[0]!, on[1]!) <= THROUGH.turn) continue
      curveOut(chain.slice(from, k))
      from = k
    }
    curveOut(chain.slice(from))
  }
  return roads.map((road) => {
    const pts = curved.get(road)
    return pts === undefined ? road : { ...road, pts }
  })
}
