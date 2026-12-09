// What the rail crosses keeps its place after the conflation. Moving a bridge sideways by d slides
// each crossing along it by d·cot θ: a river or road under a bridge must stay under that bridge, so
// the bridge's end slides along the track when it would not. Where the CTR maps the track's ballast
// on a bridge (AFE Sede 063) and OSM draws it at grade, the track is cut into a bridge there (else
// 12 m of track hung 12 m over the Fosso di Rubiana), and so it is over a road tunnel whose mouth
// lies under it (`underpasses`). Water crossing at-grade track (a culvert, as OSM draws its small
// streams) gets a vertex both share, so every crossing at grade is a shared vertex (rail.map-test.ts),
// and a stream OSM ends at the track, where its culvert under it begins, stops clear of the track.
import { inPolygon, splitIn, type Polygon } from "./ctr-rail.ts"
import { arcLengths, crossings, pointAt, pointInRing, type V } from "./geometry.ts"
import { insertOn } from "./rail-match.ts"
import { segIndex } from "./spatial-index.ts"

/** A line the rail may cross: water or a road, with its width. */
export interface Crossed {
  readonly what: string
  readonly w: number
  /**
   * How far (m) beyond its edge a bridge over it must reach: where the grid cells it keeps (a
   * river's protected bed, a road's core at grade) end, plus one cell, so no at-grade track
   * beyond the bridge stands over them.
   */
  readonly margin: number
  /** The line as OSM has it, and as it is now (culvert vertices are inserted into water lines). */
  readonly osm: ReadonlyArray<V>
  readonly pts: Array<V>
  /** Water at grade gets a culvert vertex; a road is crossed at grade only at a level crossing. */
  readonly water: boolean
}

/** A piece of a chain: its OSM line and its conflated line share the ids at its ends. */
export interface Span {
  readonly id: number
  readonly bridge: boolean
  readonly tunnel: boolean
  /** Ids at the piece's ends (undefined at a chain end). */
  readonly from?: string
  readonly to?: string
}

/** What `keepSpans`, `cutAtBridges` and `clearOfTrack` changed: bridge ends slid along the track, culvert vertices added, at-grade track cut into bridges, stream ends cut back. */
export interface SpanReport {
  readonly slid: Array<{ readonly bridge: number; readonly end: string; readonly by: number }>
  readonly culverts: Array<string>
  readonly cut: Array<{ readonly piece: number; readonly m: number }>
  /** Water lines' dead ends cut back off at-grade track (`clearOfTrack`), and by how much, m. */
  readonly ends: Array<{ readonly water: string; readonly m: number }>
}

/** A bridge end looks this far (m) along the track beyond it for a crossing that slipped off. */
const LOOK = 50
/** A stretch shorter than this (m) between two cuts at a CTR bridge's edge joins its neighbour. */
const MIN_RUN = 2

/** Half the length along the track that a line of width `w` crossing it at `sin` covers, m. */
const reach = (w: number, sin: number) => w / 2 / Math.max(0.05, sin)

/** Sine of the angle at which polylines a and b cross at arc length `sa` along a, `sb` along b. */
const sinAt = (a: ReadonlyArray<V>, b: ReadonlyArray<V>, sa: number, sb: number) => {
  const p = pointAt(a, arcLengths(a), sa),
    q = pointAt(b, arcLengths(b), sb)
  return Math.abs(p.tx * q.ty - p.ty * q.tx)
}

/** Index range [i, j] of a span's vertices in a chain line. */
const indices = (pts: ReadonlyArray<V>, span: Span): [number, number] => [
  span.from === undefined ? 0 : pts.findIndex((v) => v.id === span.from),
  span.to === undefined ? pts.length - 1 : pts.findIndex((v) => v.id === span.to),
]

/**
 * Keeps every crossing that was on a bridge of `osm` on that bridge of `line` (the same chain,
 * conflated) with the crossed line's `margin` (0 at least) clear beyond its edge: a bridge end
 * that falls short slides along the track (OSM ended the Aulella bridge 3.1 m inside the river). Water that the at-grade track crosses gets
 * a shared vertex, unless it runs under a CTR bridge (`bridged`), which `cutAtBridges` makes one.
 * Throws when the conflated at-grade track crosses water OSM's did not, or when a bridge end to
 * slide is shared with another line (`shared`) or ends its chain. An end on another track's bridge
 * (`carried`: a crossover's switch on the Pontremolese's two decks over the Aulella's bank road
 * north of Aulla) stays: that deck spans what lies past it.
 */
export const keepSpans = (
  osm: ReadonlyArray<V>,
  line: Array<V>,
  spans: ReadonlyArray<Span>,
  crossed: ReadonlyArray<Crossed>,
  shared: (id: string) => boolean,
  carried: (id: string) => boolean,
  bridged: (x: number, y: number) => boolean,
  report: SpanReport,
): void => {
  for (const span of spans) {
    if (!span.bridge) continue
    const [i0, i1] = indices(osm, span)
    const bridge = osm.slice(i0, i1 + 1)
    // The conflated bridge with LOOK m of track either side, and the bridge's ends along it.
    const [j0, j1] = indices(line, span)
    const s = arcLengths(line)
    let k0 = j0,
      k1 = j1
    while (k0 > 0 && s[j0]! - s[k0]! < LOOK) k0--
    while (k1 < line.length - 1 && s[k1]! - s[j1]! < LOOK) k1++
    const near = line.slice(k0, k1 + 1),
      b0 = s[j0]! - s[k0]!,
      b1 = s[j1]! - s[k0]!
    let need0 = b0,
      need1 = b1
    for (const f of crossed)
      for (const c of crossings(bridge, f.osm)) {
        const now = crossings(near, f.pts).sort(
          (p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y),
        )[0]
        if (now === undefined) throw new Error(`bridge ${span.id} no longer crosses ${f.what}`)
        const sin = sinAt(near, f.pts, now.sa, now.sb)
        const e2 = reach(f.w, sin),
          m2 = reach(2 * f.margin, sin)
        need0 = Math.min(need0, now.sa - e2 - m2)
        need1 = Math.max(need1, now.sa + e2 + m2)
      }
    for (const [end, id, need, at, vertex] of [
      ["from", span.from, need0, b0, bridge[0]!],
      ["to", span.to, need1, b1, bridge.at(-1)!],
    ] as const) {
      if (Math.abs(need - at) < 1e-6) continue
      if (vertex.id !== undefined && carried(vertex.id)) continue
      if (id === undefined || shared(id))
        throw new Error(
          `bridge ${span.id}: its ${end} end must slide but is ${id ?? "a chain end"}`,
        )
      const p = pointAt(near, arcLengths(near), need)
      line.splice(
        line.findIndex((v) => v.id === id),
        1,
      )
      insertOn(line, { x: p.x, y: p.y, id })
      report.slid.push({ bridge: span.id, end, by: Math.abs(need - at) })
    }
  }
  // Culverts: water the at-grade track crosses shares a vertex with it.
  for (const span of spans) {
    if (span.bridge || span.tunnel) continue
    const [i0, i1] = indices(osm, span),
      [j0, j1] = indices(line, span)
    const was = osm.slice(i0, i1 + 1),
      now = line.slice(j0, j1 + 1)
    for (const f of crossed) {
      if (!f.water) continue
      const hits = crossings(now, f.pts).filter(
        (c) =>
          !bridged(c.x, c.y) &&
          !now.some((v) => v.id !== undefined && Math.hypot(v.x - c.x, v.y - c.y) < 1e-6),
      )
      if (hits.length === 0) continue
      if (crossings(was, f.osm).length === 0)
        throw new Error(
          `rail ${span.id} now crosses ${f.what} at grade at (${hits[0]!.x.toFixed(1)}, ${hits[0]!.y.toFixed(1)})`,
        )
      for (const c of hits) {
        const id = `culvert:${f.what.replaceAll(/\s/g, "")}:${report.culverts.length}`
        insertOn(line, { x: c.x, y: c.y, id })
        insertOn(f.pts, { x: c.x, y: c.y, id })
        report.culverts.push(id)
      }
    }
  }
}

/**
 * Cuts each at-grade span of a chain's `line` where it enters and leaves the CTR's bridge
 * `polygons`: each cut becomes a vertex `afe:<piece id>:<n>`, and `onBridge` tells which stretch
 * between cuts is a bridge. Stretches shorter than MIN_RUN join their neighbour. Throws when a
 * level crossing (a vertex a road `shared`) would stand on such a bridge; a culvert's vertex may
 * (the stream then runs under the bridge).
 */
export const cutAtBridges = (
  line: Array<V>,
  spans: ReadonlyArray<Span>,
  polygons: ReadonlyArray<Polygon>,
  shared: (id: string) => boolean,
  report: SpanReport,
): void => {
  for (const span of spans) {
    if (span.bridge || span.tunnel) continue
    const [j0, j1] = indices(line, span)
    const runs: Array<{ inside: boolean; pts: Array<V> }> = []
    for (const run of splitIn(line.slice(j0, j1 + 1), polygons)) {
      const last = runs.at(-1)
      if (last !== undefined && (last.inside === run.inside || length(run.pts) < MIN_RUN))
        last.pts.push(...run.pts.slice(1))
      else runs.push({ inside: run.inside, pts: [...run.pts] })
    }
    if (runs.length > 1 && length(runs[0]!.pts) < MIN_RUN) {
      runs[1]!.pts.unshift(...runs[0]!.pts.slice(0, -1))
      runs.shift()
    }
    for (let k = runs.length - 1; k > 0; k--)
      if (runs[k]!.inside === runs[k - 1]!.inside) {
        runs[k - 1]!.pts.push(...runs[k]!.pts.slice(1))
        runs.splice(k, 1)
      }
    if (!runs.some((r) => r.inside)) continue
    for (const run of runs)
      if (run.inside) {
        const v = run.pts.find((u) => u.id !== undefined && shared(u.id))
        if (v !== undefined)
          throw new Error(`rail ${span.id}: ${v.id} would stand on the CTR bridge there`)
        report.cut.push({ piece: span.id, m: length(run.pts) })
      }
    runs.slice(0, -1).forEach((run, n) => {
      const end = run.pts.at(-1)!
      insertOn(line, { x: end.x, y: end.y, id: `afe:${span.id}:${n}` })
    })
  }
}

/**
 * Where track crosses over a road tunnel near one of the tunnel's mouths, a square about the crossing reaching `half` m across
 * the road's centreline either way (and twice that along it, past the track's way through at down to 27° off square), for
 * `cutAtBridges` to make the track a bridge over it: at grade, the track's own cells and its bed would bury that mouth. Main's
 * OSM track lay over the middle of the residential underpass at s 6324.6 and buried both its mouths; on the CTR's, 1.8 m
 * further south, a car drove in at the north mouth, met the bank over the south one and was thrown 80 m up. A crossing counts
 * within `reach` m (`half` unless given) of an end along the tunnel, and only of an end that is a mouth (`mouths`, both
 * unless given).
 */
export const underpasses = (
  lines: ReadonlyArray<ReadonlyArray<V>>,
  tunnels: ReadonlyArray<{
    readonly pts: ReadonlyArray<V>
    readonly half: number
    readonly reach?: number
    readonly mouths?: readonly [boolean, boolean]
  }>,
): Array<Polygon> =>
  tunnels.flatMap(({ reach, mouths = [true, true], ...tunnel }) =>
    squaresWhere(lines, [tunnel], (c, s, half) => {
      const r = reach ?? half
      return (mouths[0] && c.sb <= r) || (mouths[1] && c.sb >= s.at(-1)! - r)
    }),
  )

/**
 * Where track crosses a line inside one of the CTR's bridges (`bridged`), a square about the crossing reaching `half` m across
 * the line's centreline either way, for `cutAtBridges` to take the bridge out past the cells under it the at-grade track
 * cannot take (a wide stream's protected bed, a main road's core, and a cell's diagonal), as `keepSpans` slides OSM's bridges'
 * ends; where the line runs on beside the track, any bridge (`over`: the CTR's, or the track's over a road's tunnel) reaches on
 * with it (`runningOn`). OSM's culvert under the CTR's 6.7 m bridge over the Canale di Campiglia by Gassano crosses the track 1.3 m from its
 * east end; the stream's protected bed, 3 m either side, left the track there 1.2 m over the ground.
 */
export const spanned = (
  lines: ReadonlyArray<ReadonlyArray<V>>,
  crossed: ReadonlyArray<{ readonly pts: ReadonlyArray<V>; readonly half: number }>,
  bridged: (x: number, y: number) => boolean,
  over: (x: number, y: number) => boolean = bridged,
): Array<Polygon> => [
  ...squaresWhere(lines, crossed, (c) => bridged(c.x, c.y)),
  ...runningOn(lines, crossed, bridged, over),
]

/** How far along a line the bridge over a crossing reaches on at most, in units of the crossed line's `half`. */
const RUN_ON = 4
/** Where `runningOn` measures how far the track stands off the line, m along the track. */
const RUN_STEP = 0.1
/** A strip `runningOn` adds is this wide, m, and reaches this far back into the square it continues, m. */
const STRIP = 1,
  OVERLAP = 0.5

/**
 * Where the line a CTR bridge spans runs on beside the track after it crosses (the Fosso dell'Ardoglia crosses the Pontremolese's
 * bridge at 58° at (−21008, 23950) and then runs 1.8 m south of the track), a strip along the track from where the crossing's
 * square (`squaresWhere`) ends to where the track stands `half` m off the whole line: the square reached 6.9 m on, and the
 * track beyond it stood 1.0 m over the protected bed's cell. The strip stops at RUN_ON times `half`, and only continues
 * a square it outruns by 0.25 m or more.
 */
const runningOn = (
  lines: ReadonlyArray<ReadonlyArray<V>>,
  crossed: ReadonlyArray<{ readonly pts: ReadonlyArray<V>; readonly half: number }>,
  squared: (x: number, y: number) => boolean,
  over: (x: number, y: number) => boolean,
): Array<Polygon> =>
  crossed.flatMap(({ pts, half }) => {
    const near = segIndex<null>()
    near.addLine(pts, half, null)
    const s = arcLengths(pts)
    return lines.flatMap((line) => {
      const ls = arcLengths(line)
      return crossings(line, pts).flatMap((c) => {
        if (!over(c.x, c.y)) return []
        const { tx, ty } = pointAt(pts, s, c.sb)
        const square = [
          [-2 * half, -half],
          [2 * half, -half],
          [2 * half, half],
          [-2 * half, half],
        ].flatMap(([a, b]) => [c.x + tx * a! - ty * b!, c.y + ty * a! + tx * b!])
        const strips: Array<Polygon> = []
        for (const way of [1, -1]) {
          // Past the crossing's square where it has one (a CTR bridge's), else from the crossing: the bridge over it is another's.
          let inSquare = squared(c.x, c.y),
            out = 0,
            d = 0
          for (
            ;
            d < RUN_ON * half && c.sa + way * d >= 0 && c.sa + way * d <= ls.at(-1)!;
            d += RUN_STEP
          ) {
            const p = pointAt(line, ls, c.sa + way * d)
            if (inSquare && !pointInRing(p.x, p.y, square)) [inSquare, out] = [false, d]
            if (!near.covers(p.x, p.y)) break
          }
          // d: where the track clears the line; out: where it left the square.
          if (inSquare || d < out + 0.25) continue
          // The strip: the track's points from a little inside the square to where it clears the line, STRIP wide.
          const left: Array<[number, number]> = [],
            right: Array<[number, number]> = []
          const stops = [out - OVERLAP]
          while (stops.at(-1)! + 2 < d) stops.push(stops.at(-1)! + 2)
          stops.push(d)
          for (const at of stops) {
            const p = pointAt(line, ls, c.sa + way * Math.max(0, at))
            left.push([p.x - (p.ty * STRIP) / 2, p.y + (p.tx * STRIP) / 2])
            right.push([p.x + (p.ty * STRIP) / 2, p.y - (p.tx * STRIP) / 2])
          }
          strips.push([[...left, ...right.toReversed()].flat()])
        }
        return strips
      })
    })
  })

/** A square about each crossing of `lines` with each of `crossed` that `keep` says, reaching `half` across it (twice that along it). */
const squaresWhere = (
  lines: ReadonlyArray<ReadonlyArray<V>>,
  crossed: ReadonlyArray<{ readonly pts: ReadonlyArray<V>; readonly half: number }>,
  keep: (
    c: ReturnType<typeof crossings>[number],
    s: ReadonlyArray<number>,
    half: number,
  ) => boolean,
): Array<Polygon> =>
  crossed.flatMap(({ pts, half }) => {
    const s = arcLengths(pts)
    return lines.flatMap((line) =>
      crossings(line, pts).flatMap((c) => {
        if (!keep(c, s, half)) return []
        const { tx, ty } = pointAt(pts, s, c.sb)
        const corner = (a: number, b: number) => [c.x + tx * a - ty * b, c.y + ty * a + tx * b]
        return [
          [
            [
              ...corner(-2 * half, -half),
              ...corner(2 * half, -half),
              ...corner(2 * half, half),
              ...corner(-2 * half, half),
            ],
          ],
        ]
      }),
    )
  })

/** Whether the stretch `pts` of a cut piece is on a CTR bridge: its middle lies in one of `polygons`. */
export const onBridge = (pts: ReadonlyArray<V>, polygons: ReadonlyArray<Polygon>): boolean => {
  const s = arcLengths(pts)
  const mid = pointAt(pts, s, s.at(-1)! / 2)
  return polygons.some((poly) => inPolygon(mid.x, mid.y, poly))
}

const length = (pts: ReadonlyArray<V>) => arcLengths(pts).at(-1)!

/** Half the at-grade track's bed, m: the rail pass cores it 4 m wide (build-terrain.ts). */
const BED_HALF = 2
/** How far (m) a water line's dead end steps back along it per try. */
const STEP_BACK = 0.5
/** A dead end cut back more than this many times its reach runs along the track: no culvert's end. */
const ALONG = 2

/**
 * Cuts back each water line's dead end (a vertex no other water line has) within its reach of
 * at-grade `track` to the first point along it out of that reach: w/2 and its `margin` (a wide
 * stream's protected bed and a cell's diagonal, as a bridge over it reaches: `spanned`), or a narrow
 * one's w/2 past BED_HALF, off the bed. Such an end is where OSM's culvert under the track begins,
 * which the build drops (`extractWater`): the Canale Manarola, ended 4.5 m either side of the
 * Pontremolese at (−14178, 11509), held the ground under the line 4.54 m down in its bed, and the
 * Canale del Piccardo, ended 0.45 m off it at (−13423, 9190), stood 0.22 m deep on the rail bed in
 * the 30 years' highest flood. The end's id goes with it: no other line joins there. Throws where
 * the cut runs on past ALONG times the reach: that stream runs along the track, a data error. A stub within reach all along
 * is dropped (its points emptied), and the line it joined is cut back in its turn: OSM ends the Canale del Pratello at
 * Filattiera with a 0.6 m way 4.5 m off the track, joined to the stream, which stood 1.2 m under the rail head.
 */
export const clearOfTrack = (
  water: ReadonlyArray<Crossed>,
  track: ReadonlyArray<ReadonlyArray<V>>,
  report: SpanReport,
): void => {
  const reachOf = (f: Crossed) => f.w / 2 + (f.margin > 0 ? f.margin : BED_HALF)
  const near = segIndex<null>()
  const most = Math.max(0, ...water.map(reachOf))
  for (const t of track) near.addLine(t, most, null)
  const clear = (p: { readonly x: number; readonly y: number }, reach: number) => {
    let d2 = Number.MAX_VALUE
    near.within(p.x, p.y, (_, e2) => (d2 = Math.min(d2, e2)))
    return d2 >= reach * reach
  }
  // A line cut to nothing leaves its joint a dead end of the line it joined: again, until none is dropped.
  for (let dropped = true; dropped;) {
    dropped = false
    const lines = new Map<string, number>()
    for (const { pts } of water)
      for (const id of new Set(pts.flatMap((v) => (v.id === undefined ? [] : [v.id]))))
        lines.set(id, (lines.get(id) ?? 0) + 1)
    for (const f of water) {
      const reach = reachOf(f),
        { pts } = f
      for (const last of [false, true]) {
        if (pts.length === 0) break
        const end = last ? pts.at(-1)! : pts[0]!
        if ((end.id !== undefined && lines.get(end.id)! > 1) || clear(end, reach)) continue
        const line = last ? [...pts].reverse() : [...pts],
          s = arcLengths(line)
        let at = STEP_BACK
        while (at < s.at(-1)! && !clear(pointAt(line, s, at), reach)) at += STEP_BACK
        if (at > ALONG * reach)
          throw new Error(`${f.what}: its end runs ${at.toFixed(1)} m along at-grade track`)
        if (at >= s.at(-1)!) {
          // A stub within reach all along: nothing of it is left clear, so it goes.
          pts.length = 0
          dropped = true
          continue
        }
        const p = pointAt(line, s, at)
        const kept = [{ x: p.x, y: p.y }, ...line.slice(s.findIndex((d) => d > at))]
        pts.splice(0, pts.length, ...(last ? kept.reverse() : kept))
        report.ends.push({ water: f.what, m: at })
      }
    }
  }
}
