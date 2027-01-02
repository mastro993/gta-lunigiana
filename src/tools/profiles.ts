// Road and rail elevations for the map build: pieces chained through shared end nodes (bridges
// and tunnels included), smoothed, grade-fitted through junction and crossing pins, then written
// into the terrain grid (except under bridges and tunnels).
import { type RoadClass, UNDERPASS } from "../sim/map/kinds.ts"
import { grownChains } from "./chain-order.ts"
import { DECK, lifted, type Linear, type Link } from "./chains.ts"
import { forkBends, forksOf } from "./deck-forks.ts"
import { fitHumped, keepStrictest } from "./deck-humps.ts"
import type { DeckEnd } from "./deck-limits.ts"
import { along, arcLengths, pointAt, type V } from "./geometry.ts"
import { BLEND, type Claim, claimOf, type MouthEnd, mouthsAlong, sinking } from "./grid-claims.ts"
import { type Met, overlapPins, overlapsOf, stuckOverlaps } from "./junction-overlaps.ts"
import { type Graded, junctionReach } from "./junction-reach.ts"
import { deckKnots, laidOut, levelLifted, onKnots } from "./lifted-runs.ts"
import {
  keepSamples,
  lerp,
  RELAX,
  resample,
  smooth,
  type Pin,
  type Profile,
} from "./profile-fit.ts"

/** An elevation at a point of a chain (nearest sample); `min`/`max` only bind when the fit crosses them. */
export interface Bound {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly kind?: "min" | "max"
  /**
   * The piece of the chain it holds on, its nearest sample: where a chain crosses itself, the
   * nearest of all is as likely on the other level (the SR445's loop under its own bridge at
   * Gassano took the bridge's bound).
   */
  readonly on?: Linear
  /**
   * Inside a bridge or tunnel, carry the bound to each end along the deck's slope (the profile's
   * line between its ends before the fit) rather than pin both ends at `z`: the straight deck still
   * keeps it where it applies, and a climbing tunnel's far portal stays at its level (pinned flat,
   * a road over a 3% motorway tunnel 50 m from its low portal sank the high one 10.5 m underground).
   */
  readonly tilt?: true
  /**
   * Inside a bridge or tunnel, hold at its own sample, as `Spec.ramps` holds every bound: a bound
   * read off another straight deck all along this one (a twin track's, `rail-twins.ts`) holds its
   * ends and its line between them alike.
   */
  readonly here?: true
  /**
   * False where the bound holds its own sample alone (`Pin.pulls`): bounds side by side all along a
   * deck's edge pulled the road 491595994 past the A15's 1.7 m farther down than under it.
   */
  readonly pulls?: false
}

/**
 * The road passes after the rail's, in order: the classes each profiles, their rank (lower keeps a
 * grid cell where two cores meet), grade limit, smoothing half-window (m), and how far its fit may
 * raise its grade limit to stay near the ground (`relax`). Every road but the motorways and trunk
 * roads follows the ground's climb (`climbs`): it climbs its hillside as the survey reads it, up to
 * its relaxed grade (`Fit.climbs` in profile-fit.ts). Motorways and trunk roads come first and keep
 * their cells against every road and the rail (rank 0), with a gentle grade and the rail's long
 * smoothing, and never steeper, as on an embankment: the A15's Parma carriageway at Calcinara, at
 * grade over a dip the survey reads 13 m under its twin 12 m beside it, relaxed to 8.5% over 8 m and
 * 6.7% over 100 m into it and out. Primary and secondary share tertiary's pass and rank, so the
 * SR445 keeps the profile it had as a tertiary road. Paths and steps at grade are not profiled: they
 * follow the terrain (their bridges and tunnels are, after every road: PATH_PASS).
 */
export const ROAD_PASSES = [
  { classes: ["motorway", "trunk"], rank: 0, grade: 0.06, half: 100, relax: 1 },
  {
    classes: ["primary", "secondary", "tertiary"],
    rank: 1,
    grade: 0.1,
    half: 20,
    relax: RELAX,
    climbs: true,
  },
  {
    classes: ["unclassified", "residential"],
    rank: 3,
    grade: 0.15,
    half: 20,
    relax: RELAX,
    climbs: true,
  },
  { classes: ["service", "track"], rank: 4, grade: 0.2, half: 20, relax: RELAX, climbs: true },
] as const satisfies ReadonlyArray<{
  readonly classes: ReadonlyArray<Exclude<RoadClass, "path" | "steps">>
  readonly rank: number
  readonly grade: number
  readonly half: number
  readonly relax: number
  readonly climbs?: true
}>

/**
 * The paths' and steps' pass, after every road's: their bridges and tunnels alone, each chain of them
 * from the levels set at its ends (`ends` in build-terrain.ts: none where a path or steps at grade
 * leads on, its approach, which then meets it) over or under the ways it crosses
 * (road-levels.ts), fitted sample by sample (`ramps`) at the steepest road's grade limit (service
 * and track's), raised as theirs where the fit strays from the ground, and straight between two pins
 * it cannot meet within it (a stair). Unsmoothed: before the fit a deck is the line between its ends.
 * Their decks write no cell; the paths and steps at grade leading from them (path-approaches.ts)
 * write theirs at its rank, under every other claim.
 */
export const PATH_PASS = { classes: ["path", "steps"], rank: 6, grade: 0.2, half: 0 } as const

/**
 * Ground falling away from a rail tunnel's mouth along the line more steeply than this (per metre)
 * is the hill's face over its cutting (`Spec.faces`): the steepest grade limit of any pass, the
 * service and track roads' and the paths' 20%.
 */
const FACE = Math.max(PATH_PASS.grade, ...ROAD_PASSES.map((p) => p.grade))

/**
 * The rail's pass, before every road's: its rank (it keeps its cells against all but the main
 * roads), grade limit and smoothing half-window (m), and its tunnels' mouths at the foot of the
 * hill's face (`Spec.faces`).
 */
export const RAIL_PASS = { rank: 2, grade: 0.025, half: 100, faces: true } as const

/** Rank of the tracks only the CTR has: written after every road, into the cells no road took. */
export const EXTRA_RANK = 5

/** The ranks the road passes write: a grid cell one of them owns is a road's core. */
export const ROAD_RANKS: ReadonlySet<number> = new Set(ROAD_PASSES.map((p) => p.rank))

/** How far a way over a road's bore stands over its floor, m: the clear height of an untagged one and a deck (`road-levels.ts`). */
const COVER = UNDERPASS + DECK

/** Whether a road of `cls` keeps the grid cells under its core against the rail (its rank is lower). */
export const beatsRail = (cls: string): boolean =>
  ROAD_PASSES.some(
    (p) => p.rank < RAIL_PASS.rank && (p.classes as ReadonlyArray<string>).includes(cls),
  )

/**
 * The carriageway width each piece is cored at, rank (lower wins at junctions), grade limit,
 * smoothing half-window (m), the elevation tolerance (m) of the bend samples kept in the output,
 * and whether each junction the fit sets keeps within reach of the junctions already set that a
 * road not yet fitted leads it to (`junctionReach`): the roads'. Consecutive bridge (or tunnel)
 * pieces make one deck, straight from end to end, the rail's as the roads', but where it keeps to a
 * twin track (`deckKnots` in lifted-runs.ts). The rail keeps its own
 * grade at a level crossing: the road meets it there. With `mouths` (the roads'), a tunnel's approaches hold the grid round each of its
 * mouths at their level against every other claim: the first MOUTH m out of it, in their core, and
 * the corners behind the mouth of the cells their carriageway runs in ahead of its face
 * (`mouthsAlong`), before anything else is written. A road over the tunnel or beside the mouth took that cell at its
 * own level otherwise: Via della Stazione, a tertiary road over Pieve San Lorenzo's underpass 4.5 m
 * from its south mouth, buried that mouth 5.8 m. The rail's portals open in their hills, and its
 * bridges over an underpass's mouth (`underpasses` in rail-spans.ts) write nothing there. With
 * `start`, the chain runs on from a level already set at its first vertex, which has no id: a line's
 * terminal, its run-out walking on beyond the play area (rail-runouts.ts). Its first sample takes
 * that level, pinned, and its first vertex is no cut, so a bore or a deck from there keeps the level
 * to where the box cuts it. With `writes`, its claims write only the nodes where it holds (a
 * run-out's: those beyond the play area, which keeps what its own lines wrote). With `ramps` (the
 * paths' and steps' decks), its bridges and tunnels are fitted sample by sample, as a road at grade
 * is, from their ends' levels (`ends`, pinned at the chain's ends that have an id and a level), rather than
 * straight from end to end: a footbridge rises over what it crosses and an underpass dips under it
 * between their ends, and a bound in either holds at its own sample. With `inside` (the rail's,
 * and the paths' at a lift or a door), a chain's end inside a bore or on a deck runs its deck level
 * from the chains before it.
 */
interface Spec<T extends Linear> {
  /**
   * The carriageway's width, m: one for every piece (the rail's 4 m), or each piece's own (a road's
   * `w`). A piece is cored at its own, never a wider piece's elsewhere on the chain: cored at its
   * chain's widest, Fosdinovo's 8.4 m tertiary joined onto the Strada comunale per Campo Cecina's
   * chain widened its core as far as x −592, 3.9 km east of the joint.
   */
  readonly w: number | ((piece: T) => number)
  readonly rank: number
  readonly grade: number
  readonly half: number
  /** How far the fit may raise `grade` to stay near the ground (`fitProfile`): RELAX when unset. */
  readonly relax?: number
  /** Whether the fit follows the ground's climb where it is steeper than `grade` (`Fit.climbs`): the roads' but the motorways'. */
  readonly climbs?: true
  readonly tol?: number
  readonly mouths?: true
  readonly reach?: true
  readonly start?: number
  readonly writes?: (x: number, y: number) => boolean
  readonly ramps?: true
  /** The level a chain's end `v` (of `piece`) is pinned at; undefined leaves it to the fit. */
  readonly ends?: (v: V, piece: T) => number | undefined
  /** Whether node `id` lies inside a bore or on a deck (`insideNodes`): a chain's end there is no portal or abutment. */
  readonly inside?: (id: string) => boolean
  /**
   * Whether a tunnel's mouth takes the ground at the foot of the hill's face (`FACE`), the rail's:
   * ground falling 20% a metre along a line whose grade limit is 2.5% can only be a face over its
   * cutting, but along a road's it may be the valley's side under a bench its OSM line misses. The
   * SR445's east mouth by Groppoli, its line's ground falling on past the foot, sank 7.7 m into a V,
   * its approach falling 14.8% into it; no gully's guard (`levelLifted`) holds that.
   */
  readonly faces?: true
  /**
   * Whether the chain meets the roads at grade fitted before it with `meets` on one surface: from a
   * junction with one, it keeps that road's level for as long as it lies on that road's carriageway
   * (its junction overlap, junction-overlaps.ts); and a bridge of it forking off one fitted before
   * it with `meets` keeps that one's level as far as it lies on its surface (deck-forks.ts). The
   * road passes set it.
   */
  readonly meets?: true
}

/** A curve's vertex this near (m) to a sample written could round to the sample's own 0.1 m point (a cell's diagonal is 0.14 m). */
const GRID_GAP = 0.15

/** A piece as written to the map: its OSM vertices plus the profile samples where the elevation bends between them. */
interface Dense {
  readonly pts: ReadonlyArray<V>
  readonly z: ReadonlyArray<number>
}

/**
 * The points `kept` of a piece as written, at arc lengths `at`, and between them the vertices of its curve (`V.curve` in its
 * line `r`, at arc lengths `s`), each on the straight grade between the two kept either side, which `z`, by vertex, takes too.
 * One as near a kept sample as the map's grid can merge is left out: the sample lies on the curve itself.
 */
const withCurve = (
  r: ReadonlyArray<V>,
  z: Array<number>,
  s: ReadonlyArray<number>,
  kept: ReadonlyArray<{ readonly v: V; readonly z: number }>,
  at: ReadonlyArray<number>,
): Array<{ readonly v: V; readonly z: number }> => {
  const out: Array<{ readonly v: V; readonly z: number }> = [kept[0]!]
  for (let j = 0, k = 0; k + 1 < kept.length; k++) {
    for (; j < r.length && s[j]! <= at[k + 1]!; j++) {
      const v = r[j]!
      if (v.curve !== true) continue
      z[j] = lerp(kept[k]!.z, kept[k + 1]!.z, (s[j]! - at[k]!) / (at[k + 1]! - at[k]!))
      if (s[j]! - at[k]! > GRID_GAP && at[k + 1]! - s[j]! > GRID_GAP) out.push({ v, z: z[j]! })
    }
    out.push(kept[k + 1]!)
  }
  return out
}

/** Elevations set at shared nodes, and the ids in the order they were first set (what `grown` reads). */
class NodeZ extends Map<string, number> {
  readonly order: Array<string> = []
  override set(id: string, z: number): this {
    if (!this.has(id)) this.order.push(id)
    return super.set(id, z)
  }
}

/**
 * Profiles chains against `ground` (the uncarved terrain) and records the claims they make on the
 * grid, in order (`replayClaims` writes them). Elevations set at shared nodes (`nodeZ`) pin every
 * later chain through them; `zOf` holds per-vertex z and `denseOf` the output polyline. `links` are
 * the roads a chain's junctions keep within reach of (`Spec.reach`); `bridgeEnds` the node ids where a
 * bridge's deck ends, past which a chain ending there runs on under it (`deckEnd` in `flatten`);
 * `tunnelEnds` those where a road tunnel's bore opens (an end of a road's tunnel piece no other one
 * goes on from), where a chain ending there at grade, with `Spec.mouths`, holds its mouth; and
 * `footways` the vertices of the paths and steps at grade within a distance of a point, whose cells
 * a mouth's hold behind it leaves (`mouthClaim`).
 */
export const makeProfiler = (
  ground: (x: number, y: number) => number,
  links: ReadonlyArray<Graded> = [],
  bridgeEnds: ReadonlySet<string> = new Set(),
  tunnelEnds: ReadonlySet<string> = new Set(),
  footways?: (x: number, y: number, r: number) => ReadonlyArray<V>,
) => {
  const nodeZ = new NodeZ()
  const zOf = new Map<Linear, Array<number>>()
  const denseOf = new Map<Linear, Dense>()
  /**
   * The ends of the roads' bridges and tunnels, by the piece each ends, with what the last fit's
   * bounds asked there: kept through `restore`, for the fit after it (deck-limits.ts).
   */
  const deckEndsOf = new Map<Linear, ReadonlyArray<DeckEnd>>()
  /** The roads at grade fitted with `meets` through each node, by id: the ones a later chain's junction overlaps lie on. */
  const metAt = new Map<string, Array<Met>>()
  /** The bridges fitted with `meets` through each node, by id: the ones a later chain's bridge forks off. */
  const decksAt = new Map<string, Array<Met>>()
  /** The claims in the order they are written: the tunnels' mouths first, then the rest as made. */
  const claims: Array<Claim> = []
  const junctions = junctionReach(links, ground)
  let mouthClaims = 0
  /** Claims the grid along profile `p` of a line `w` m wide at `rank`, but for segments from samples where `skip`. */
  const claim = (p: Profile, w: number, rank: number, skip: (k: number) => boolean) => {
    claims.push(claimOf(p, () => w, rank, BLEND, skip))
  }
  /** Records a tunnel mouth's claim (`mouthClaim`): after the mouths before it, ahead of every other claim. */
  const mouth = (c: Claim) => {
    claims.splice(mouthClaims++, 0, c)
  }
  const profile = <T extends Linear>(
    chain: ReadonlyArray<Link<T>>,
    spec: Spec<T>,
    bounds: ReadonlyArray<Bound> = [],
  ): void => {
    /** Piece i's carriageway width (`Spec.w`). */
    const widthOf = (i: number) => (typeof spec.w === "number" ? spec.w : spec.w(chain[i]!.item))
    const runs = chain.map(({ item, rev }) => (rev ? [...item.pts].reverse() : [...item.pts]))
    const pts = runs.flatMap((r, i) => (i === 0 ? r : r.slice(1)))
    const first: Array<number> = []
    for (let i = 0, v = 0; i < runs.length; v += runs[i]!.length - 1, i++) first.push(v)
    /** The piece the chain's segment `j` lies on. */
    const itemOf = (j: number) => chain[first.findLastIndex((f) => f <= j)]!.item
    // The chain's junction overlaps and its bridges' forks, each ending at a sample of its own.
    const overlaps =
      spec.meets === true
        ? overlapsOf(
            pts,
            (j) => !lifted(itemOf(j)),
            (id) => metAt.get(id) ?? [],
          )
        : []
    const forks =
      spec.meets === true
        ? forksOf(
            pts,
            (j) => itemOf(j).bridge === true,
            (id) => decksAt.get(id) ?? [],
            (s) => pointAt(pts, arcLengths(pts), s),
          )
        : []
    const p = resample(
      pts,
      4,
      ground,
      [...overlaps, ...forks].map((o) => o.end),
    )
    const ground0 = Float64Array.from(p.z)
    if (spec.start !== undefined) p.z[0] = spec.start
    const laid = laidOut(
      p,
      runs,
      first,
      (i) => lifted(chain[i]!.item),
      (i) => chain[i]!.item.tunnel === true,
    )
    const { pieceOfSample, isLifted, isTunnel, deckOf, deckEnds } = laid
    // With `ends`, the chain's ends that have an id and a level there take it, pinned, before its
    // decks are drawn between them.
    const endPins: Array<Pin> = []
    if (spec.ends !== undefined)
      for (const [v, k, i] of [
        [pts[0]!, 0, 0],
        [pts.at(-1)!, p.z.length - 1, runs.length - 1],
      ] as const) {
        const z = v.id === undefined ? undefined : spec.ends(v, chain[i]!.item)
        if (z === undefined) continue
        p.z[k] = z
        endPins.push({ k, z })
      }
    // Before the fit, the bridges and tunnels take their ends' levels and run straight between them.
    levelLifted(
      laid,
      {
        ...(spec.faces === true ? { face: FACE } : {}),
        half: spec.half,
        start: spec.start !== undefined,
        ...(spec.inside === undefined ? {} : { inside: spec.inside }),
      },
      nodeZ,
    )
    smooth(p, spec.half)
    const pins: Array<Pin> = [
      ...endPins,
      ...(spec.start === undefined ? [] : [{ k: 0, z: spec.start }]),
    ]
    pts.forEach((v, i) => {
      const z = v.id === undefined ? undefined : nodeZ.get(v.id)
      if (z !== undefined) pins.push({ k: p.vertexSample[i]!, z })
    })
    // Each junction overlap keeps the level of the road it lies on, its last sample kept in the
    // line as written.
    let held = overlapPins(p, overlaps, pins)
    pins.push(...held.flatMap((h) => h.pins))
    // Bounds of a kind on one sample (a deck's end, under several crossings) keep the strictest: the
    // fit enforces one bound per sample.
    const strictest = new Map<string, Pin>()
    // A junction this fit sets keeps within reach of those set before, along the roads fitted after
    // it, at its own vertex.
    if (spec.reach === true) {
      const members = new Set<Linear>(chain.map((m) => m.item))
      const open = (l: Linear) => !zOf.has(l) && !members.has(l)
      pts.forEach((v, i) => {
        const r =
          v.id === undefined || nodeZ.has(v.id)
            ? undefined
            : junctions(v.id, (n) => nodeZ.get(n), open)
        if (r === undefined) return
        keepStrictest(strictest, p.vertexSample[i]!, r[0], "min")
        keepStrictest(strictest, p.vertexSample[i]!, r[1], "max")
      })
    }
    // The bounds hold where the fit leaves them room, and where it does not, the decks they cross hump
    // (`fitHumped`).
    const unfitted = Float64Array.from(p.z)
    const fit = (using: ReadonlyArray<Pin>) =>
      fitHumped({
        laid,
        items: chain.map((m) => m.item),
        spec,
        pins: using,
        strictest,
        bounds,
        ground0,
      })
    let placed = fit(pins)
    // An overlap that breaks a bound the fit holds, or that the fit left past the grade limit
    // anywhere it holds, gives way, and the chain is fitted again without it; a refit can hump a
    // deck differently and break another overlap's bound, so each fit is checked again
    // (`stuckOverlaps`) until none is stuck.
    let using = pins
    for (;;) {
      const stuck = stuckOverlaps(p, held, spec.grade * (spec.relax ?? RELAX), placed.pins)
      if (stuck.length === 0) break
      const gone = new Set(stuck.flatMap((h) => h.pins))
      held = held.filter((h) => !stuck.includes(h))
      using = using.filter((q) => !gone.has(q))
      p.z.set(unfitted)
      placed = fit(using)
    }
    const heres = [
      ...placed.heres,
      ...forkBends(laid, forks, spec.grade * (spec.relax ?? RELAX), (i0, i1) =>
        bounds.filter((b) => chain.slice(i0, i1 + 1).some(({ item }) => (b.on ?? item) === item)),
      ),
    ]
    // What each deck's bounds asked of its ends, for the roads' junctions round them.
    for (let i = 0; spec.reach === true && i < runs.length; i++) {
      if (!isLifted(i)) continue
      const [i0, i1] = deckOf(i),
        pieces = new Set<Linear>(chain.slice(i0, i1 + 1).map((m) => m.item)),
        [v0, v1] = deckEnds([i0, i1])
      i = i1
      for (const at of new Set([i0, i1])) deckEndsOf.set(chain[at]!.item, [])
      for (const [at, v, last] of [
        [i0, v0, false],
        [i1, v1, true],
      ] as const) {
        const { item, rev } = chain[at]!,
          s = last === rev ? 0 : arcLengths(item.pts).at(-1)!
        const asks = placed.asks.filter((a) => a.k === p.vertexSample[v]).map((a) => ({ ...a, s }))
        deckEndsOf.set(item, [...deckEndsOf.get(item)!, { v: pts[v]!, pieces, asks }])
      }
    }
    // A deck ships straight between its ends, but bent where that line breaks a `here` bound inside
    // it (`deckKnots`), or where it leaves the deck it forks off.
    const knots = deckKnots(laid, heres, spec.tol ?? 0)
    // With `ramps`, a bridge's deck spans between its humps: each sample of it as high as the lower
    // of the highest before it and the highest after it on the deck, a fill that keeps the fit's
    // grades, so a footbridge over two ways bridges between them rather than dipping to the ground.
    // Fitted sample by sample, the coast's 153 m cycle footbridge 522153380 fell from 7.7 m over a
    // driveway to 1.8 m and climbed back to 6.1 m over a footway, at 25–30%. A bore dips under what
    // it passes, and a deck held under a way over it (a `max` bound inside it) keeps its dip there.
    if (spec.ramps === true)
      for (let i = 0; i < runs.length; i++) {
        if (!isLifted(i)) continue
        const [i0, i1] = deckOf(i)
        i = i1
        const [k0, k1] = deckEnds([i0, i1]).map((v) => p.vertexSample[v]!) as [number, number]
        if (isTunnel(i0) || placed.pins.some((q) => q.kind === "max" && q.k > k0 && q.k < k1))
          continue
        const after = Float64Array.from({ length: k1 - k0 + 1 }, (_, o) => p.z[k0 + o]!)
        for (let o = after.length - 2; o >= 0; o--) after[o] = Math.max(after[o]!, after[o + 1]!)
        for (let k = k0 + 1, before = p.z[k0]!; k < k1; k++) {
          before = Math.max(before, p.z[k]!)
          p.z[k] = Math.max(p.z[k]!, Math.min(before, after[k - k0]!))
        }
      }
    // A sample's segment belongs to the piece whose first vertex precedes it; the last sample closes the last piece.
    // Its core reaches half a cell past its own piece's carriageway edge, so the terrain under the
    // carriageway is (nearly) level across it.
    const pieceOf = Int32Array.from({ length: Math.max(0, p.z.length - 1) }, (_, k) =>
      pieceOfSample(k),
    )
    const last = p.z.length - 1,
      atGrade = (k: number) => !isLifted(pieceOf[k]!)
    // Where the line at grade meets a bridge's deck: between a segment at grade and one on the deck,
    // or at the chain's end where a deck of another chain ends (a junction at its end, a road of
    // another pass carrying on over it).
    const deckEnd = (k: number) => {
      const before = k > 0 ? pieceOf[k - 1] : undefined,
        after = k < last ? pieceOf[k] : undefined
      if (before !== undefined && after !== undefined)
        return isLifted(before) !== isLifted(after) && !isTunnel(isLifted(before) ? before : after)
      const piece = before ?? after,
        id = (k === 0 ? pts[0] : pts.at(-1))!.id
      return piece !== undefined && !isLifted(piece) && id !== undefined && bridgeEnds.has(id)
    }
    // A tunnel's mouths, with `mouths`, written first (`mouthsAlong`), each at its approach's width:
    // the piece out of it, none past the chain's ends (an end the outline cut is no mouth); and a
    // mouth of another chain's bore where this one ends at grade.
    const ends: Array<MouthEnd> = []
    if (spec.mouths === true) {
      for (let i = 0; i < runs.length; i++) {
        if (!isTunnel(i)) continue
        const [i0, i1] = deckOf(i)
        i = i1
        const [v0, v1] = deckEnds([i0, i1]),
          bore = [p.vertexSample[v0]!, p.vertexSample[v1]!] as const
        for (const [v, step, out] of [
          [v0, -1, i0 - 1],
          [v1, 1, i1 + 1],
        ] as const)
          if (pts[v]!.id !== undefined && out >= 0 && out < runs.length)
            ends.push({ k: p.vertexSample[v]!, step, w: widthOf(out), bore })
      }
      for (const [k, step, i] of [
        [0, 1, 0],
        [last, -1, runs.length - 1],
      ] as const) {
        const id = (k === 0 ? pts[0] : pts.at(-1))!.id
        if (id !== undefined && tunnelEnds.has(id) && !isLifted(i))
          ends.push({ k, step, w: widthOf(i) })
      }
      for (const m of mouthsAlong(p, ends, atGrade, footways)) mouth(m)
    }
    // A chain all on decks and in bores writes no cell, and makes no claim. Its approach to a mouth,
    // as far out as it climbs a bore's cover in at the pass's steepest, sinks beside what stands over
    // the bore (`sinking`).
    if (pieceOf.some((i) => !isLifted(i)))
      claims.push(
        sinking(
          claimOf(
            p,
            (k) => widthOf(pieceOf[k]!),
            spec.rank,
            BLEND,
            (k) => isLifted(pieceOf[k]!),
            spec.writes,
            deckEnd,
          ),
          ends,
          COVER / (spec.grade * (spec.relax ?? RELAX)),
          atGrade,
        ),
      )
    const arcs = arcLengths(pts)
    runs.forEach((r, i) => {
      const z = r.map((v, j) => (v.curve === true ? NaN : p.z[p.vertexSample[first[i]! + j]!]!)),
        straight = isLifted(i) && spec.ramps !== true,
        bent = straight ? knots.get(deckOf(i)[0]) : undefined
      if (straight) {
        const [v0, v1] = deckEnds(deckOf(i)),
          s = arcLengths(pts.slice(v0, v1 + 1)),
          z0 = p.z[p.vertexSample[v0]!]!,
          z1 = p.z[p.vertexSample[v1]!]!
        for (let j = 0; j < z.length; j++) {
          const v = first[i]! + j
          if (v > v0 && v < v1 && r[j]!.curve !== true)
            z[j] =
              bent === undefined
                ? z0 + ((z1 - z0) * s[v - v0]!) / s.at(-1)!
                : onKnots(p, bent, p.vertexSample[v]!)
        }
      }
      r.forEach((v, j) => {
        if (v.id !== undefined && !nodeZ.has(v.id)) nodeZ.set(v.id, z[j]!)
      })
      const vertexAt = new Map(
          r.flatMap((v, j) =>
            v.curve === true ? [] : [[p.vertexSample[first[i]! + j]!, j] as const],
          ),
        ),
        vks = [...vertexAt.keys()]
      // A straight deck ships its vertices, a bent one its knots too, the rest their bends.
      const bends = (bent ?? []).filter((q) => q.k > vks[0]! && q.k < vks.at(-1)!)
      const ends = held.map((h) => h.end).filter((k) => k > vks[0]! && k < vks.at(-1)!)
      // The maximums a road passes under. A carriageway's twin bounds it from under as well (`TWINS`), with room to spare.
      const floors = new Set(placed.pins.flatMap((b) => (b.kind === "min" ? [b.k] : []))),
        clearances = spec.meets === true ? placed.pins.filter((b) => !floors.has(b.k)) : []
      const ks = straight
        ? [...new Set([...vks, ...bends.map((q) => q.k)])].sort((a, b) => a - b)
        : keepSamples(
            p,
            [...new Set([...vks, ...ends])].sort((a, b) => a - b),
            spec.tol,
            clearances,
          )
      const knotAt = new Map(bends.map((q) => [q.k, q.z]))
      const kept = ks.map((k) =>
        vertexAt.has(k)
          ? { v: r[vertexAt.get(k)!]!, z: z[vertexAt.get(k)!]! }
          : { v: { x: p.x[k]!, y: p.y[k]! }, z: knotAt.get(k) ?? p.z[k]! },
      )
      const dense = withCurve(
        r,
        z,
        arcs.slice(first[i], first[i]! + r.length),
        kept,
        ks.map((k) => p.s[k]!),
      )
      if (chain[i]!.rev) dense.reverse()
      const written = { pts: dense.map((d) => d.v), z: dense.map((d) => d.z) }
      denseOf.set(chain[i]!.item, written)
      zOf.set(chain[i]!.item, chain[i]!.rev ? z.reverse() : z)
      const met = isLifted(i) ? (isTunnel(i) ? undefined : decksAt) : metAt
      if (spec.meets === true && met !== undefined)
        for (const v of r)
          if (v.id !== undefined)
            met.set(v.id, [...(met.get(v.id) ?? []), { ...written, w: widthOf(i) }])
    })
  }
  /** Chains in profiling order, each from the elevations the earlier ones set (`grownChains`). */
  const grown = <T extends Linear>(chains: ReadonlyArray<ReadonlyArray<Link<T>>>) =>
    grownChains(chains, nodeZ)
  /**
   * A fitted line's level at arc length `s` along it, m: on its profile as written (`denseOf`, the
   * bends between its vertices kept), else between its vertices. Read on the chord between them,
   * the A12's 420870862, three vertices over 1.4 km, stood 17.6 m over the track's tunnel 205932308
   * where its fit dips to 11.3 m, and the tunnel's bound left it 0.9 m under the motorway.
   */
  const zAt = (l: Linear, s: number): number => {
    const d = denseOf.get(l)
    return d === undefined
      ? along(arcLengths(l.pts), zOf.get(l)!, s)
      : along(arcLengths(d.pts), d.z, s)
  }
  const save = () => ({
    nodeZ: new Map(nodeZ),
    zOf: new Map(zOf),
    denseOf: new Map(denseOf),
    metAt: new Map(metAt),
    decksAt: new Map(decksAt),
    claims: [...claims],
    mouthClaims,
  })
  const restore = (saved: ReturnType<typeof save>) => {
    nodeZ.clear()
    nodeZ.order.length = 0
    for (const [id, z] of saved.nodeZ) nodeZ.set(id, z)
    zOf.clear()
    for (const [l, z] of saved.zOf) zOf.set(l, z)
    denseOf.clear()
    for (const [l, d] of saved.denseOf) denseOf.set(l, d)
    metAt.clear()
    for (const [id, m] of saved.metAt) metAt.set(id, m)
    decksAt.clear()
    for (const [id, m] of saved.decksAt) decksAt.set(id, m)
    claims.length = 0
    for (const c of saved.claims) claims.push(c)
    mouthClaims = saved.mouthClaims
  }
  return {
    profile,
    claim,
    mouth,
    claims,
    grown,
    nodeZ,
    zOf,
    denseOf,
    deckEndsOf,
    zAt,
    save,
    restore,
  }
}
