import type { Linear } from "./chains.ts"
// Where a junction may stand when a chain's fit sets it, so that the roads linking it to junctions
// already set keep their grade. A link fitted after both its ends were set is the straight line
// between them, however steep: the road fitted round a hill east of Collegnago left its junction
// 3.3 m over the ground, and the 12 m unclassified link from there to the junction an earlier fit
// set climbed 53% where the ground between them climbs 18%.
import { arcLengths } from "./geometry.ts"

/** A level a road's fit keeps at arc length `s` along it, under (`max`) or over (`min`). */
export interface Limit {
  readonly s: number
  readonly z: number
  readonly kind: "min" | "max"
}

/**
 * A road piece the profiles fit, and the steepest grade its fit draws: its pass's `relax` times its
 * class's limit; and the levels its fit keeps (`limits`, read when a junction asks: a rail bridge's
 * clearance over it).
 */
export interface Graded {
  readonly piece: Linear
  readonly grade: number
  readonly limits?: () => ReadonlyArray<Limit>
}

/** Where a node id lies: on which link, at which vertex. */
interface At {
  readonly link: number
  readonly i: number
}

/** A way out of the junction still to walk: from a vertex of a link, toward `dir`, the climb and the length walked to it. */
interface Way extends At {
  readonly dir: 1 | -1
  readonly cost: number
  readonly length: number
}

/**
 * How far from a junction the ways out of it branch at the junctions not yet set they meet, m: past
 * the links of a few metres that join the roads of one knot (60 m moves no road of Lunigiana's or Cesena's more).
 */
export const KNOT = 30

/**
 * The least and most z a junction may take: within reach of each junction already set (`zOf`) that
 * a link not yet fitted (`open`) leads to, along it and on through the joints where it alone runs
 * on, and within KNOT m on along every road of a junction not yet set too. Stopped at that junction,
 * the reach left the knot at (−22214, −911) to be set from both sides, 5.8 m apart
 * over two links of 18.5 m, and the 16 m secondary 1571048638 climbed 21.1%. The reach is the link's steepest grade over the way there, or the ground's own climb between
 * the two where that is steeper (an old lane straight up a village's hillside). So too of each level
 * such a link keeps on the way there (`limits`), at its grade: the Pontremolese's bridge 617064928
 * by Vezzano Ligure kept the primary 1295717964 5.5 m under it, but the junction 3.4 m from it,
 * set at 22.0 m by the primary fitted before it, held the road 2.27 m under the deck. Cones that
 * miss each other give the span between them, as near both as the junction can stand.
 */
export const junctionReach = (
  links: ReadonlyArray<Graded>,
  ground: (x: number, y: number) => number,
) => {
  const at = new Map<string, Array<At>>()
  const arcs = links.map(({ piece }) => arcLengths(piece.pts))
  links.forEach(({ piece }, link) =>
    piece.pts.forEach((v, i) => {
      if (v.id === undefined) return
      const list = at.get(v.id)
      if (list === undefined) at.set(v.id, [{ link, i }])
      else list.push({ link, i })
    }),
  )
  /** The one other link ending at node `id` where `link` ends, no other road meeting them. */
  const joint = (id: string | undefined, link: number): At | undefined => {
    const met = id === undefined ? undefined : at.get(id)
    if (met?.length !== 2) return undefined
    const isEnd = (o: At) => o.i === 0 || o.i === links[o.link]!.piece.pts.length - 1
    return met.every(isEnd) ? met.find((o) => o.link !== link) : undefined
  }
  return (
    id: string,
    zOf: (id: string) => number | undefined,
    open: (l: Linear) => boolean,
  ): readonly [number, number] | undefined => {
    const here = at.get(id)
    if (here === undefined) return undefined
    const { x, y } = links[here[0]!.link]!.piece.pts[here[0]!.i]!
    let lo = -Infinity,
      hi = Infinity
    const ways: Array<Way> = []
    // The least climb each junction not yet set was branched from at.
    const branched = new Map<string, number>()
    /** Adds the ways out of node `n`, reached along link `along`, unless it was reached with less climb. */
    const branch = (n: string, cost: number, length: number, along?: number) => {
      if ((branched.get(n) ?? Infinity) <= cost) return
      branched.set(n, cost)
      for (const { link, i } of at.get(n)!)
        if (link !== along)
          for (const dir of [-1, 1] as const) ways.push({ link, i, dir, cost, length })
    }
    branch(id, 0, 0)
    for (let way = ways.pop(); way !== undefined; way = ways.pop()) {
      let { link, i, dir, cost, length } = way
      if (!open(links[link]!.piece)) continue
      const seen = new Set([link])
      for (;;) {
        const pts = links[link]!.piece.pts
        if (i + dir < 0 || i + dir >= pts.length) {
          // A link's end: run on into the one other link ending there, if no other road meets it.
          const next = joint(pts[i]!.id, link)
          if (next === undefined || seen.has(next.link) || !open(links[next.link]!.piece)) break
          ;({ link, i } = next)
          dir = i === 0 ? 1 : -1
          seen.add(link)
          continue
        }
        const from = arcs[link]![i]!,
          to = arcs[link]![i + dir]!
        for (const l of links[link]!.limits?.() ?? [])
          if ((l.s - from) * (l.s - to) <= 0) {
            const r = cost + links[link]!.grade * Math.abs(l.s - from)
            if (l.kind === "max") hi = Math.min(hi, l.z + r)
            else lo = Math.max(lo, l.z - r)
          }
        cost += links[link]!.grade * Math.abs(to - from)
        length += Math.abs(to - from)
        i += dir
        const w = pts[i]!,
          z = w.id === undefined ? undefined : zOf(w.id)
        if (z === undefined) {
          if (w.id !== undefined && length <= KNOT && joint(w.id, link) === undefined)
            branch(w.id, cost, length, link)
          continue
        }
        const r = Math.max(cost, Math.abs(ground(x, y) - ground(w.x, w.y)))
        lo = Math.max(lo, z - r)
        hi = Math.min(hi, z + r)
        break
      }
    }
    if (lo === -Infinity && hi === Infinity) return undefined
    return [Math.min(lo, hi), Math.max(lo, hi)]
  }
}
