// What holds the bridges' decks up, which hung in the air before: each run of bridge pieces joined
// end to end gets an abutment at either outer end and piers in between, on a masonry one (the
// railway's, a local road's, a short footbridge's) with an arch over each span, spaced by how high
// the run stands. A pier stands where it fits: off the ways and the track under the deck, as far as
// their cars, walkers and trains reach, and off the houses, the platforms and any lower deck; moved
// along the deck to the nearest free place. Where none is free (a viaduct along a road, a yard's
// tracks side by side) one or two columns stand between them instead, or nothing where not even one
// fits. An arch leaves what passes under it its headroom. A concrete bridge over a gorge stands on
// one arch off its banks. Each support has walk and drive walls round its foot, and round an arch's
// end as far as it hangs lower than a person over the ground, at the ground's level, so nobody on
// the deck meets them.
import { inRings } from "../sim/collide.ts"
import { addToBuckets, bucketItems, emptyBuckets } from "../sim/map/buckets.ts"
import type { Ground } from "../sim/map/ground-model.ts"
import {
  BORE_KERB,
  DECK_SLAB,
  isBored,
  isDrivable,
  ON_DECK,
  ONE_LEVEL,
  vergeOf,
} from "../sim/map/kinds.ts"
import {
  ABUTMENT,
  archDrop,
  COLUMN,
  footprintOf,
  isConcrete,
  type Footprint,
  type Supports,
} from "../sim/map/supports.ts"
import { PERSON_HEIGHT, PERSON_RADIUS } from "../sim/tuning.ts"
import { REACH } from "./bore-walls.ts"
import { lowestTop, type Place, placeOn, type Run, runsOf } from "./bridge-runs.ts"
import { liftOf, type Line } from "./deck-space.ts"
import type { BuildingF, RoadF } from "./features.ts"
import { grownBox, nearBoxes, r1, ringBox } from "./geometry.ts"
import { segIndex } from "./spatial-index.ts"
import { pushPolyline } from "./wall-pieces.ts"
import type { Levelled } from "./walls.ts"

/** A run shorter than this has no supports, m: a culvert, its slab in its banks. */
const SHORTEST = 3
/** A support stands where the deck's underside is this high over the ground or more, m: lower, the slab lies on it. */
const LOWEST = 0.3
/** How long a run one span bridges at most, m, and how far apart the piers of a longer one stand: a share of how high it stands, within a least and a most. */
const SPANS = {
  concrete: { single: 22, share: 2, least: 15, most: 40 },
  arched: { single: 16, share: 0.9, least: 6, most: 14 },
  footbridge: { single: 16, share: 2, least: 8, most: 16 },
} as const
type Style = keyof typeof SPANS
/** How much longer than they should be the spans may be, as a share of one, before the run takes one more. */
const OVER_SPAN = 0.25
/** The houses' buckets' side, m. */
const BUCKET = 16
/** The share of its run a deck stands lower than, whose height sets the spans: a gorge at one end narrows none of the others. */
const TYPICAL = 0.8
/** How far apart a run's heights and what lies under its spans are read, m, and the steps a pier is moved by. */
const STEP = 0.5
/** Two supports' middles stand this share of the span apart at least, and this far, m. */
const APART = { share: 0.35, least: 3 } as const
/** How far past where its walkers and its cars go a way keeps the supports, m. */
const ROOM = 0.1
/** How far off a track's centreline the supports stand, m: a train's half width and a little to spare. */
const BESIDE_TRACK = 1.7
/** The headroom an arch leaves over what passes under it, m: a truck, a walker and a train. */
const HEADROOM = { drive: 3.8, walk: PERSON_HEIGHT + 0.5, rail: 4.6 } as const
/**
 * An arch rises to half its span at most, to this `share` of the most its deck's underside stands over
 * the ground under it, and, `low` of it reached, no nearer than `crown` m to that height; one flatter
 * than `flattest` m is none.
 */
const ARCH = { share: 0.8, crown: 1.5, low: 0.35, flattest: 0.6 } as const
/**
 * A concrete bridge over a gorge stands on one arch off its banks rather than on piers: one this long
 * at most, m, and this share of its length high or more, its arch rising between these shares of it.
 */
const GORGE = { longest: 50, high: 0.3, flattest: 0.125, steepest: 1 / 3 } as const
/** A wall stands at least this far under its deck's top within REACH of it, m: past ONE_LEVEL from anyone the deck holds, a bus whose middle is down the ramp too. */
const UNDER_TOP = ONE_LEVEL + ON_DECK
/** The longest wall piece round a support, m: each takes its level from the ground at its middle. */
const PIECE = 2.5

/** A way passes under a deck whose top is this far over it or more, m: less than a level, as Pontremoli's road bridge 85995759 lies 1.95 m under the railway's 85995805, whose pier stood in it; more than a ramp falls beside its deck's end. */
const UNDER = 1

/** A tunnel under this much ground or more runs clear of the supports standing on it, m; under less (an underpass mapped as a tunnel) it keeps them off as an open way does. */
const COVER = 6

/** A way that passes under decks: its levels at a segment's ends, the headroom an arch leaves it, m, and whether it is a tunnel. */
interface Under {
  readonly za: number
  readonly zb: number
  readonly clear: number
  readonly bored: boolean
}

/** A support of a run, `s` m along it, and its columns' places, m left of the line (`offs`). */
type Support =
  | { readonly kind: "abutment" | "pier"; readonly s: number }
  | { readonly kind: "columns"; readonly s: number; readonly offs: ReadonlyArray<number> }

/** An arch of a run: from, to and rise, m. */
type Arch = readonly [from: number, to: number, rise: number]

/** What lies under the decks of `ways`: the ways themselves and the track `rails`, the `buildings` and the platforms. */
const underDecks = (
  ground: Pick<Ground, "terrainZ" | "platformTop">,
  ways: ReadonlyArray<RoadF>,
  lines: ReadonlyArray<Line>,
  rails: ReadonlyArray<Line>,
  buildings: ReadonlyArray<Pick<BuildingF, "outer" | "holes">>,
) => {
  const reaches = nearBoxes(
      ways.flatMap((r, i) =>
        r.bridge === true ? [grownBox(ringBox(lines[i]!.pts), r.w / 2 + 3)] : [],
      ),
    ),
    under = segIndex<Under>()
  /** Adds `line`, each segment as far as it keeps the supports off (`half`), its surface `lift` over its profile. */
  const passing = ({ pts, z }: Line, half: number, lift: number, clear: number, bored: boolean) => {
    for (let k = 0; k + 1 < z.length; k++) {
      const ax = pts[2 * k]!,
        ay = pts[2 * k + 1]!,
        bx = pts[2 * k + 2]!,
        by = pts[2 * k + 3]!,
        box = [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)] as const
      if (reaches(...grownBox(box, half)))
        under.add(ax, ay, bx, by, half, { za: z[k]! + lift, zb: z[k + 1]! + lift, clear, bored })
    }
  }
  ways.forEach((r, i) =>
    passing(
      lines[i]!,
      Math.max(r.w / 2 + (isBored(r) ? BORE_KERB : 0.5), vergeOf(r.cls, r.w) + PERSON_RADIUS) +
        ROOM,
      liftOf(r),
      isDrivable(r.cls) ? HEADROOM.drive : HEADROOM.walk,
      isBored(r),
    ),
  )
  for (const rail of rails) passing(rail, BESIDE_TRACK, 0, HEADROOM.rail, false)
  const houses = emptyBuckets<ReadonlyArray<ReadonlyArray<number>>>(BUCKET)
  for (const { outer, holes } of buildings) {
    const box = ringBox(outer)
    if (reaches(...box)) addToBuckets(houses, [outer, ...(holes ?? [])], ...box)
  }
  /** Calls `visit` with each way or track by (x, y) `UNDER` or more under a deck's `top`: its level there, and its headroom. */
  const below = (x: number, y: number, top: number, visit: (z: number, clear: number) => void) =>
    under.within(x, y, ({ data: { za, zb, clear, bored } }, _, t) => {
      const z = za + (zb - za) * t
      if (top - z >= UNDER && !(bored && ground.terrainZ(x, y) - z >= COVER)) visit(z, clear)
    })
  /** Whether a support may stand at (x, y) under a deck's `top`. */
  const isFree = (x: number, y: number, top: number): boolean => {
    let free = ground.platformTop(x, y) === undefined
    if (free) below(x, y, top, () => void (free = false))
    return (
      free &&
      !bucketItems(houses, Math.floor(x / BUCKET), Math.floor(y / BUCKET)).some((rings) =>
        inRings(rings, x, y),
      )
    )
  }
  return { below, isFree }
}

/** Where the supports of a run stand, and its arches: `at` its places, `heightAt` its deck's underside over the terrain, m, by how far along it. */
const layOut = (
  { length, outer }: Run,
  style: Style,
  at: (s: number) => Place,
  heightAt: (s: number) => number,
  { below, isFree }: ReturnType<typeof underDecks>,
): { readonly held: ReadonlyArray<Support>; readonly arches: ReadonlyArray<Arch> } => {
  const spans = SPANS[style]
  /** Whether a support at `s`, `off` m left of the line, of half sizes `across` and `along` stands clear. */
  const fits = (s: number, { across, along }: Footprint, off = 0): boolean => {
    const { x, y, ux, uy, top } = at(s),
      n = Math.ceil((2 * across) / STEP),
      m = Math.ceil((2 * along) / STEP)
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const a = off - across + (2 * across * i) / n,
          l = -along + (2 * along * j) / m
        if (!isFree(x + ux * l - uy * a, y + uy * l + ux * a, top)) return false
      }
    return true
  }
  const stands = (kind: "abutment" | "pier", s: number) =>
    heightAt(s) >= LOWEST && fits(s, footOf({ kind, s }, style, at, heightAt))
  /** The columns that fit at `s`, m left of the line: the one nearest either edge of the slab, or one where the two would nearly touch. */
  const columnsAt = (s: number): ReadonlyArray<number> => {
    if (heightAt(s) < LOWEST) return []
    const edge = at(s).w / 2 + DECK_SLAB.margin - COLUMN,
      n = Math.ceil((2 * edge) / COLUMN),
      free = Array.from({ length: n + 1 }, (_, k) => r1(-edge + (2 * edge * k) / n)).filter((off) =>
        fits(s, { across: COLUMN, along: COLUMN }, off),
      ),
      right = free[0],
      left = free.at(-1)
    if (right === undefined || left === undefined) return []
    return left - right < 4 * COLUMN ? [free[free.length >> 1]!] : [right, left]
  }
  const ends = [ABUTMENT, length - ABUTMENT] as const
  /** The supports with the run in `n` spans: its ends, then its piers between them, each moved to the nearest place it fits. */
  const inSpans = (n: number): Array<Support> => {
    const span = length / n,
      least = Math.max(APART.least, APART.share * span),
      held: Array<Support> = []
    const end = (e: 0 | 1) => {
      const kind = outer[e] ? "abutment" : "pier"
      if (stands(kind, ends[e])) held.push({ kind, s: ends[e] })
    }
    end(0)
    for (let k = 1; k < n; k++) {
      /** The place nearest the span's end that `takes` a support, far enough from those beside it. */
      const nearest = (takes: (s: number) => boolean) => {
        for (let move = 0; move <= span / 2; move += STEP)
          for (const s of [r1(k * span + move), r1(k * span - move)])
            if (s - (held.at(-1)?.s ?? 0) >= least && length - s >= least && takes(s)) return s
        return undefined
      }
      const pier = nearest((s) => stands("pier", s)),
        columns = pier === undefined ? nearest((s) => columnsAt(s).length > 0) : undefined
      if (pier !== undefined) held.push({ kind: "pier", s: pier })
      else if (columns !== undefined)
        held.push({ kind: "columns", s: columns, offs: columnsAt(columns) })
    }
    end(1)
    return held
  }
  /** The arches between `held`, off the deck's very end where no support stands there, rising `steepest` of their span at most. */
  const archesOn = (held: ReadonlyArray<Support>, steepest: number): Array<Arch> => {
    const faces = held.map((support) => {
      const { along } = footOf(support, style, at, heightAt)
      return [support.s - along, support.s + along] as const
    })
    const edges = [
      ...(held[0]?.s === ends[0] ? [] : [[0, 0] as const]),
      ...faces,
      ...(held.at(-1)?.s === ends[1] ? [] : [[length, length] as const]),
    ]
    return edges.slice(1).flatMap(([to], k): Array<Arch> => {
      const from = edges[k]![1]
      if (to - from < 2 * ARCH.flattest) return []
      const places = Array.from({ length: Math.ceil((to - from) / STEP) + 1 }, (_, q) =>
          Math.min(to, from + q * STEP),
        ),
        high = Math.max(...places.map(heightAt))
      let rise = Math.min(
        steepest * (to - from),
        ARCH.share * high,
        Math.max(high - ARCH.crown, ARCH.low * high),
      )
      for (const s of places) {
        const { x, y, ux, uy, top, w } = at(s),
          drop = archDrop(from, to, 1, s)
        if (drop > 0)
          for (const off of [-w / 2, 0, w / 2])
            below(x - uy * off, y + ux * off, top, (z, clear) => {
              rise = Math.min(rise, Math.max(0, top - DECK_SLAB.depth - z - clear) / drop)
            })
      }
      return rise >= ARCH.flattest ? [[from, to, Math.floor(rise * 10) / 10]] : []
    })
  }

  const heights = Array.from({ length: Math.ceil(length / 2) + 1 }, (_, k) =>
    heightAt(Math.min(length, 2 * k)),
  ).sort((a, b) => a - b)
  if (
    style === "concrete" &&
    length > SPANS.arched.single &&
    length <= GORGE.longest &&
    heights.at(-1)! >= GORGE.high * length
  ) {
    const held = inSpans(1),
      arches = archesOn(held, GORGE.steepest)
    if (arches.some(([, , rise]) => rise >= GORGE.flattest * length)) return { held, arches }
  }
  const typical = Math.max(0, heights[Math.floor(TYPICAL * (heights.length - 1))]!),
    apart = Math.min(spans.most, Math.max(spans.least, spans.share * typical)),
    held = inSpans(length <= spans.single ? 1 : Math.max(1, Math.ceil(length / apart - OVER_SPAN)))
  return { held, arches: style === "arched" ? archesOn(held, 1 / 2) : [] }
}

/** The half sizes of `support` on a run of `style`. */
const footOf = (
  support: Pick<Support, "kind" | "s">,
  style: Style,
  at: (s: number) => Place,
  heightAt: (s: number) => number,
): Footprint =>
  support.kind === "columns"
    ? { across: COLUMN, along: COLUMN }
    : footprintOf(
        support.kind === "abutment" ? "abutment" : style === "arched" ? "masonry" : "shaft",
        at(support.s).w,
        Math.max(0, heightAt(support.s)),
      )

/**
 * The supports of every bridge of `ways` (the roads, then the rail bridges' decks; their shipped
 * `lines`) on `ground`, the game's over them, off the track `rails`, the `buildings` and the
 * platforms: each way's (`Supports`, by its index, none for most), and the walls round their feet.
 */
export const supportsOf = (
  ground: Pick<Ground, "terrainZ" | "atGrade" | "platformTop">,
  ways: ReadonlyArray<RoadF>,
  lines: ReadonlyArray<Line>,
  rails: ReadonlyArray<Line>,
  buildings: ReadonlyArray<Pick<BuildingF, "outer" | "holes">>,
): { readonly supports: ReadonlyMap<number, Supports>; readonly walls: Levelled } => {
  const under = underDecks(ground, ways, lines, rails, buildings),
    lowest = lowestTop(ways, lines),
    supports = new Map<number, Supports>(),
    walls: Array<number> = [],
    levels: Array<number> = []
  /** Whether a wall of `level` under a deck's `top` stands in a way's path on its level: an underpass mapped as a tunnel, the ground over it near enough an arch's end to be walled. */
  const stopsWay = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    top: number,
    level: number,
  ): boolean => {
    let stops = false
    for (const t of [0, 0.5, 1])
      under.below(ax + (bx - ax) * t, ay + (by - ay) * t, top, (z) => {
        stops ||= Math.abs(level - z) < ONE_LEVEL
      })
    return stops
  }
  for (const run of runsOf(ways, lines)) {
    if (run.length < SHORTEST) continue
    const classes = run.pieces.map(({ way }) => ways[way]!.cls),
      style: Style = classes.some(isConcrete)
        ? "concrete"
        : run.length > SPANS.arched.single && classes.every((c) => c === "path" || c === "steps")
          ? "footbridge"
          : "arched",
      at = (s: number) => placeOn(run, ways, lines, s),
      heightAt = (s: number) => {
        const { x, y, top } = at(s)
        return top - DECK_SLAB.depth - ground.terrainZ(x, y)
      },
      { held, arches } = layOut(run, style, at, heightAt, under)

    // Each piece's own, from its own first vertex.
    for (const { way, back, from, length } of run.pieces) {
      const local = (s: number) => Math.round((back ? length - (s - from) : s - from) * 100) / 100,
        own = held.filter(({ s }) => s >= from && s < from + length),
        standing = (kind: Support["kind"]) =>
          own.flatMap((support) => (support.kind === kind ? [local(support.s)] : [])),
        piers = standing("pier"),
        abutments = standing("abutment"),
        columns = own.flatMap((support) =>
          support.kind === "columns"
            ? support.offs.flatMap((off) => [local(support.s), back ? -off : off])
            : [],
        ),
        spans = arches.flatMap(([a, b, rise]) =>
          b <= from || a >= from + length
            ? []
            : [...(back ? [local(b), local(a)] : [local(a), local(b)]), rise],
        )
      if (own.length + spans.length > 0)
        supports.set(way, {
          ...(piers.length > 0 ? { piers } : {}),
          ...(abutments.length > 0 ? { abutments } : {}),
          ...(spans.length > 0 ? { arches: spans } : {}),
          ...(columns.length > 0 ? { columns } : {}),
          ...(piers.length > 0 && style !== "arched" ? { shafts: true } : {}),
        })
    }

    // The blocks nobody walks through, each from … to along the run, `off` m left of it and `across` m
    // either way: the supports, and the arches' ends as far as a person's head meets them.
    const blocks = held.flatMap((support) => {
      const { across, along } = footOf(support, style, at, heightAt),
        block = { from: support.s - along, to: support.s + along, across }
      return (support.kind === "columns" ? support.offs : [0]).map((off) => ({ ...block, off }))
    })
    for (const [from, to, rise] of arches)
      for (const [end, way] of [
        [from, 1],
        [to, -1],
      ] as const) {
        let reach = 0
        while (
          reach < (to - from) / 2 &&
          heightAt(end + way * reach) - archDrop(from, to, rise, end + way * reach) < PERSON_HEIGHT
        )
          reach += STEP / 2
        if (reach === 0) continue
        const block = blocks.find((b) => b.off === 0 && (way === 1 ? b.to : b.from) === end)
        if (block === undefined || block.across < at(end).w / 2)
          blocks.push({
            from: Math.min(end, end + way * reach),
            to: Math.max(end, end + way * reach),
            across: at(end).w / 2 + DECK_SLAB.margin,
            off: 0,
          })
        else if (way === 1) block.to += reach
        else block.from -= reach
      }
    for (const { from, to, across, off } of blocks) {
      const n = Math.max(1, Math.ceil((to - from) / PIECE)),
        side = (off: number) =>
          Array.from({ length: n + 1 }, (_, q) => {
            const s = from + ((to - from) * q) / n,
              { x, y, ux, uy } = at(s)
            return [r1(x - uy * off), r1(y + ux * off)] as const
          }),
        pieces: Array<number> = []
      pushPolyline(
        pieces,
        [...side(off - across), ...side(off + across).reverse()].flat(),
        true,
        PIECE,
      )
      const top = Math.min(at(from).top, at(to).top),
        low = lowest(run, from - REACH, to + REACH)
      for (let w = 0; w < pieces.length; w += 4) {
        const [ax, ay, bx, by] = pieces.slice(w, w + 4) as [number, number, number, number],
          level = r1(ground.atGrade((ax + bx) / 2, (ay + by) / 2))
        if (low - level < UNDER_TOP || stopsWay(ax, ay, bx, by, top, level)) continue
        walls.push(ax, ay, bx, by)
        levels.push(level)
      }
    }
  }
  return { supports, walls: { walls, levels } }
}
