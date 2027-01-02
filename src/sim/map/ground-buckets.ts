/**
 * The ground model's roads (`./ground-model.ts`): each road's segments with what its class, width and
 * kind make of them, in 16 m buckets, and the rules of where a road at grade's surface stops short of
 * its round ends (under a deck's end, behind a joint where it widens) and where it stops over another
 * (a tunnel's approach in front of its mouth). The model builds them from the
 * roads an adapter hands it, so every adapter blends the same segments in the same order.
 *
 * @module map/ground-buckets
 */
import { segD2, segDist2 } from "../collide.ts"
import { addToBuckets, bucketItems, type Buckets, emptyBuckets } from "./buckets.ts"
import {
  BORE_KERB,
  BORE_PAD,
  chordIn,
  footReach,
  HALO,
  isBored,
  ONE_LEVEL,
  ROAD_LIFT,
  ROAD_PAD,
  roadClassOf,
} from "./kinds.ts"

/** A road as the ground reads it: its index in the map's road list, its line (flat points, its profile per vertex) and what its class, width and kind make of it. */
export interface GroundRoad {
  readonly index: number
  readonly pts: ArrayLike<number>
  readonly z: ArrayLike<number>
  readonly cls: string
  readonly w: number
  /** Where people walk, m from the centreline (else `vergeOf`, `footReach`). */
  readonly verge?: number
  readonly bridge?: boolean
  readonly tunnel?: boolean
  /** A tunnel under a building (OSM's `tunnel=building_passage`): no bore (`isBored`). */
  readonly passage?: boolean
}

/**
 * Where a road at grade widens, going on in line from a narrower one with no third road there: the
 * joint (x, y), the wider road's way on from it (ux, uy), and how far round the joint, behind it, its
 * surface reaches, m (the narrower one's half and ROAD_PAD).
 */
interface Joint {
  readonly x: number
  readonly y: number
  readonly ux: number
  readonly uy: number
  readonly reach: number
}

/**
 * A tunnel's mouth or a deck's end (x, y) where a road at grade runs onto it, and that approach's
 * last straight in front of it (`straightTo`): its vertices from the mouth out (`line`, flat points)
 * with its profile at each (`levels`), its half-width to its surface's edge (its half and ROAD_PAD)
 * and its surface's lift over the profile.
 */
interface Hold {
  readonly x: number
  readonly y: number
  readonly half: number
  readonly line: ReadonlyArray<number>
  readonly levels: ReadonlyArray<number>
  readonly lift: number
}

/**
 * A vertex of a road at grade where a bridge's deck or a tunnel ends, or a road tunnel runs on
 * through: the vertex (x, y) and, where the road's line ends there, its way out past it (ux, uy);
 * (0, 0) where the line runs on.
 */
interface Stop {
  readonly x: number
  readonly y: number
  readonly ux: number
  readonly uy: number
}

/** A road's segment as the ground reads it (`groundBuckets`). */
export interface RoadSegment {
  readonly ax: number
  readonly ay: number
  readonly bx: number
  readonly by: number
  readonly za: number
  readonly zb: number
  /** How far either side of its centreline its surface reaches, m: ROAD_PAD past its carriageway. */
  readonly half: number
  /**
   * Off a road tunnel (`isBored`) none; on a road tunnel's segment, the tunnel's mouths its floor
   * stops at (`BoreMouth`), empty for most: each one the segment passes within twice its floor's
   * reach (`wheelReach`) of, on its level (within ONE_LEVEL), where the approach's ground lies past
   * the lines across the mouth. Its walls' and its floor's reach are worked out of it and `half`
   * (`wallsOf`, `wheelReach`) rather than kept in two fields more per segment, to save memory.
   */
  readonly bore: ReadonlyArray<BoreMouth> | undefined
  readonly lift: number
  /** Bridge or tunnel: the surface is the profile, never the terrain. */
  readonly lifted: boolean
  /** A bridge's deck. */
  readonly deck: boolean
  /** A bridge's or a tunnel's reach either side of its centreline to its walkers' verge (m), a road tunnel's out to its floor's reach at least (`wheelReach`): within it, someone on foot is on the deck or in the tunnel; 0 for a road at grade. */
  readonly foot: number
  /** Which ends of the segment are its road's own (`a` 1, `b` 2, both 3; else 0). */
  readonly tips: number
  /**
   * The vertices of a road at grade on a deck or in a tunnel (`Stop`) this segment's surface lies
   * within HALO of: past its line's end there it reaches no farther along under a deck or into a bore
   * (`underCut`), and elsewhere it leads onto that deck or into that tunnel (`leadsOff`); none for most.
   */
  readonly stops: ReadonlyArray<Stop>
  /** The joints of a road at grade where it widens within `half` of this segment (`behind`); none for most. */
  readonly joints: ReadonlyArray<Joint>
  /** The tunnels' approaches in front of their mouths this road at grade may stand over on another level (`approachUnder`); none for most. */
  readonly holds: ReadonlyArray<Hold>
}

/** Road segments in the ground model's buckets, made by `groundBuckets` only. */
export type RoadBuckets = Buckets<RoadSegment>

/** Bucket side, m: 125 buckets to a tile's side, so a bucket lies in one tile. */
export const BUCKET = 16

/** Two roads meeting end to end turn less than this (its cosine, 30°) at a joint in line: the joints and bridges checks' turn. */
const IN_LINE = Math.sqrt(3) / 2

/** An approach runs straight as far as its vertices lie this near its chord, m (`straightTo`). */
const STRAIGHT = 0.5

/** A vertex where roads end, at its y in its x's column: the ends there, and whether a road runs on through it. */
interface Vertex {
  readonly y: number
  readonly ends: Array<{ readonly road: GroundRoad; readonly k: number }>
  through: boolean
  /** A road tunnel (`isBored`) runs on through it: a junction in a tunnel, never its mouth. */
  bored: boolean
}

/**
 * A road tunnel's mouth to the ground, an end where no other road tunnel ends or runs on through
 * (`mouthAt`): the mouth (x, y), the way in to the vertex MOUTH_CHORD m or more off it in a straight
 * line (ux, uy, a unit, `chordIn`), which a portal standing at the mouth faces, and the way in along
 * its end segment (ex, ey, a unit), where its drawn bore ends square. A floor stops past both lines
 * across it (`pastMouth`), where the bore's walls end and the approach's ground lies. Past the end
 * segment's line alone, a car 0.24 m inside the portal past a 0.9 m end segment stood 2 m under the
 * floor (Cesena's path tunnel 305071288); past the chord's alone, where no portal stands, the hill
 * stood up to 4.2 m over the floor inside the drawn bore (Lunigiana's path tunnel 1311831121, 51°
 * off). Each segment's round end dropped at a mouth (the mouth's own, and the next one's within the
 * floor's reach of it) still reached past it along a short first segment's side, and left no floor
 * round a bend near both mouths of a 4 m path tunnel (Lunigiana's 1326730181).
 */
interface BoreMouth {
  readonly x: number
  readonly y: number
  readonly ux: number
  readonly uy: number
  readonly ex: number
  readonly ey: number
}

/** A road tunnel's segment far from its mouths: none to stop its floor at. */
const INSIDE: ReadonlyArray<BoreMouth> = []

/**
 * How far either side of segment `s`'s centreline its bore's walls stand, m, BORE_KERB past its
 * carriageway, where the renderer draws them; undefined off a road tunnel.
 */
export const wallsOf = (s: RoadSegment): number | undefined =>
  s.bore === undefined ? undefined : s.half - ROAD_PAD + BORE_KERB

/**
 * How far either side of segment `s`'s centreline a wheel stands on it, m: `half`, but a road
 * tunnel's floor reaches BORE_PAD past its bore's walls.
 */
export const wheelReach = (s: RoadSegment): number => {
  const walls = wallsOf(s)
  return walls === undefined ? s.half : walls + BORE_PAD
}

/**
 * Whether (x, y) lies past the lines across one of road tunnel segment `s`'s mouths (`bore`), out of
 * its bore: behind both, square to the way in along the chord and along the end segment, and within
 * the floor's reach (`wheelReach`) either side of the chord, the lines' ends. There its floor stops.
 * Unbounded, the line of a 0.4 m last segment turning off the bore 3 m on (Cesena's path tunnel
 * 1564622924) took the floor of the bore's bend.
 */
export const pastMouth = (s: RoadSegment, x: number, y: number): boolean => {
  const reach = wheelReach(s)
  for (const m of s.bore ?? INSIDE) {
    const dx = x - m.x,
      dy = y - m.y
    if (
      dx * m.ux + dy * m.uy <= 0 &&
      dx * m.ex + dy * m.ey <= 0 &&
      Math.abs(dx * m.uy - dy * m.ux) <= reach
    )
      return true
  }
  return false
}

/** No joints: a segment's `joints` but near a widening. */
const NONE: ReadonlyArray<Joint> = []

/** No stops: a segment's `stops` but near its road's vertices on a deck or in a tunnel. */
const UNSTOPPED: ReadonlyArray<Stop> = []

/** No holds: a segment's `holds` but near a tunnel's mouth. */
const UNHELD: ReadonlyArray<Hold> = []

/**
 * Roads' segments in 16 m buckets by their carriageway's box, or a bridge's or tunnel's out to its
 * walkers' verges or a road tunnel's out to its floor's reach (`wheelReach`), by road then vertex: a bucket lists them in the order the ground blends them.
 * `roads` come in ascending `index`; it throws on any other order, which would change the blend's bits.
 */
export const groundBuckets = (roads: ReadonlyArray<GroundRoad>): RoadBuckets => {
  const out = emptyBuckets<RoadSegment>(BUCKET)
  // The road ends at each vertex where a road ends or a road tunnel bends, by x then y (a string key a vertex took a tile's buckets 2.3 times
  // as long to build), and whether a road runs on through it: where exactly two end and none runs
  // through, the two are joined end to end. Where a bridge's deck ends, a road at grade ending there
  // stops under the deck (`cut`).
  const vertices = new Map<number, Array<Vertex>>()
  const vertexAt = (pts: ArrayLike<number>, k: number): Vertex | undefined =>
    vertices.get(pts[2 * k]!)?.find((c) => c.y === pts[2 * k + 1]!)
  for (const road of roads) {
    const n = road.z.length - 1
    // A road tunnel's every vertex: a road at grade may meet it at one both run on through.
    for (let k = 0; k <= n; k += isBored(road) ? 1 : n) {
      const x = road.pts[2 * k]!,
        y = road.pts[2 * k + 1]!,
        column = vertices.get(x) ?? vertices.set(x, []).get(x)!
      let here = column.find((c) => c.y === y)
      if (here === undefined) column.push((here = { y, ends: [], through: false, bored: false }))
      if (k === 0 || k === n) here.ends.push({ road, k })
    }
  }
  // The vertices above that roads at grade run on through, by road.
  const inner = new Map<GroundRoad, Array<number>>()
  for (const road of roads)
    for (let k = 1; k + 1 < road.z.length; k++) {
      const here = vertexAt(road.pts, k)
      if (here === undefined) continue
      here.through = true
      here.bored ||= isBored(road)
      if (road.bridge === true || road.tunnel === true) continue
      const on = inner.get(road)
      if (on === undefined) inner.set(road, [k])
      else on.push(k)
    }
  /** Road `road`'s way on from its end at vertex `k` (its first or its last), unnormalised. */
  const away = ({ pts, z }: GroundRoad, k: number): readonly [number, number] => {
    const next = k === 0 ? 1 : z.length - 2
    return [pts[2 * next]! - pts[2 * k]!, pts[2 * next + 1]! - pts[2 * k + 1]!]
  }
  /**
   * The joint at road at grade `road`'s end `k` (its first vertex or its last), `half` m to its
   * carriageway's edge, where it widens: where one other road at grade, narrower, ends there,
   * going on in line (a turn under 30°), and no road runs on through it. The OSM line of a road that
   * widens (a toll plaza's lanes) changes width at a vertex, its carriageway past it, never behind
   * it beside the narrower one; at a turn its round end fills the corner's outside.
   */
  const jointAt = (road: GroundRoad, k: number, half: number): Joint | undefined => {
    const { ends, through } = vertexAt(road.pts, k)!
    if (ends.length !== 2 || through) return undefined
    const other = ends[ends[0]!.road === road && ends[0]!.k === k ? 1 : 0]!
    const reach = other.road.w / 2 + ROAD_PAD
    if (other.road.bridge === true || other.road.tunnel === true || reach >= half) return undefined
    const [ux, uy] = away(road, k),
      [vx, vy] = away(other.road, other.k)
    if (-(ux * vx + uy * vy) < IN_LINE * Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy)))
      return undefined
    return { x: road.pts[2 * k]!, y: road.pts[2 * k + 1]!, ux, uy, reach }
  }
  /**
   * Whether road tunnel `road`'s end `k` is its mouth to the ground: no other road tunnel ends there
   * or runs on through it, nor its own other end (a loop). A building passage going on from it has
   * no bore: its own way goes on, no wider than its carriageway, and the bore's floor stops square
   * there as at a mouth, as its walls do; its round end reached 2.5 m on into the hill beside the
   * passage (Cesena's path tunnel 1564622924), where nothing is drawn.
   */
  const mouthAt = (road: GroundRoad, k: number) => {
    const here = vertexAt(road.pts, k)!
    return !here.bored && !here.ends.some((e) => (e.road !== road || e.k !== k) && isBored(e.road))
  }
  /** Road tunnel `road`'s end `k` (0 or its last vertex) as a mouth (`BoreMouth`), if it is one, its level `z`. */
  const boreMouth = (road: GroundRoad, k: number) => {
    if (!mouthAt(road, k)) return undefined
    const { pts } = road,
      x = pts[2 * k]!,
      y = pts[2 * k + 1]!,
      /** The unit way in from the mouth to vertex `j`, if it lies off the mouth. */
      wayTo = (j: number) => {
        const dx = pts[2 * j]! - x,
          dy = pts[2 * j + 1]! - y,
          len = Math.sqrt(dx * dx + dy * dy)
        return len === 0 ? undefined : ([dx / len, dy / len] as const)
      },
      chord = wayTo(chordIn(pts, road.z.length, k)),
      step = k === 0 ? 1 : -1
    // Along its end segment: the first vertex in off the mouth (a zero-length one passed over).
    let end: readonly [number, number] | undefined
    for (let j = k + step; end === undefined && j >= 0 && j < road.z.length; j += step)
      end = wayTo(j)
    if (chord === undefined || end === undefined) return undefined
    const mouth: BoreMouth = { x, y, ux: chord[0], uy: chord[1], ex: end[0], ey: end[1] }
    return { mouth, z: road.z[k]! }
  }
  /** Road at grade `road`'s vertex `k`, where roads end, as a `Stop`, if a bridge's deck or a tunnel ends there, or a road tunnel (`isBored`) runs on through it. */
  const stopAt = (road: GroundRoad, k: number): Stop | undefined => {
    const { bored, ends } = vertexAt(road.pts, k)!
    if (!bored && !ends.some((e) => e.road.bridge === true || e.road.tunnel === true))
      return undefined
    const [ux, uy] = k === 0 || k === road.z.length - 1 ? away(road, k) : [0, 0]
    return { x: road.pts[2 * k]!, y: road.pts[2 * k + 1]!, ux: -ux, uy: -uy }
  }
  /**
   * The vertex an approach runs straight to from its end `k`, for its `Hold`: the farthest within HALO with every vertex between
   * within STRAIGHT of the chord; the next one at least. A curve's are a metre or two apart.
   */
  const straightTo = (road: GroundRoad, k: number): number => {
    const { pts } = road,
      step = k === 0 ? 1 : -1,
      x = pts[2 * k]!,
      y = pts[2 * k + 1]!
    let to = k + step
    for (;;) {
      const next = to + step
      if (next < 0 || next >= road.z.length) return to
      const px = pts[2 * next]!,
        py = pts[2 * next + 1]!
      if ((px - x) * (px - x) + (py - y) * (py - y) > HALO * HALO) return to
      for (let j = k + step; j !== next; j += step)
        if (segD2(pts[2 * j]!, pts[2 * j + 1]!, x, y, px, py) > STRAIGHT * STRAIGHT) return to
      to = next
    }
  }
  // Where a road at grade ends at a tunnel's or a deck's end: the approach's last straight, in front
  // of it (`approachUnder`), in buckets by the box it covers.
  const holds = emptyBuckets<Hold>(BUCKET)
  for (const road of roads) {
    if (road.bridge === true || road.tunnel === true) continue
    const n = road.z.length - 1
    for (const k of [0, n]) {
      if (
        !vertexAt(road.pts, k)!.ends.some((e) => e.road.tunnel === true || e.road.bridge === true)
      )
        continue
      const x = road.pts[2 * k]!,
        y = road.pts[2 * k + 1]!,
        next = straightTo(road, k),
        half = road.w / 2 + ROAD_PAD,
        line = [x, y],
        levels = [road.z[k]!]
      let [x0, y0, x1, y1] = [x, y, x, y]
      for (let j = k, step = Math.sign(next - k); j !== next;) {
        j += step
        const px = road.pts[2 * j]!,
          py = road.pts[2 * j + 1]!
        line.push(px, py)
        levels.push(road.z[j]!)
        x0 = Math.min(x0, px)
        y0 = Math.min(y0, py)
        x1 = Math.max(x1, px)
        y1 = Math.max(y1, py)
      }
      const hold = { x, y, half, line, levels, lift: ROAD_LIFT[roadClassOf(road)] }
      addToBuckets(holds, hold, x0 - half, y0 - half, x1 + half, y1 + half)
    }
  }
  /** Whether road `road` has a vertex at one of the flat points `line`. */
  const meets = ({ pts }: GroundRoad, line: ReadonlyArray<number>) => {
    for (let k = 0; k + 1 < pts.length; k += 2)
      for (let j = 0; j < line.length; j += 2)
        if (pts[k] === line[j] && pts[k + 1] === line[j + 1]) return true
    return false
  }
  /**
   * The holds whose approach road at grade `road`'s segment with box (x0, y0, x1, y1) may reach
   * over, where it meets the approach at no vertex of its last straight: a road crossing over the
   * bore at grade, or along the cutting's top (`approachUnder`).
   */
  const holdsOver = (road: GroundRoad, x0: number, y0: number, x1: number, y1: number) => {
    if (holds.lists.size === 0) return UNHELD
    let out: Array<Hold> | undefined
    for (let bx = Math.floor(x0 / BUCKET); bx <= Math.floor(x1 / BUCKET); bx++)
      for (let by = Math.floor(y0 / BUCKET); by <= Math.floor(y1 / BUCKET); by++)
        for (const h of bucketItems(holds, bx, by))
          if (out?.includes(h) !== true && !meets(road, h.line)) (out ??= []).push(h)
    return out ?? UNHELD
  }
  let last = -1
  for (const road of roads) {
    if (road.index <= last) throw new Error(`ground: road ${road.index} after ${last}`)
    last = road.index
    const { pts, z } = road
    const lifted = road.bridge === true || road.tunnel === true
    const lift = ROAD_LIFT[roadClassOf(road)],
      verge = footReach(roadClassOf(road), road.w, road.verge),
      half = road.w / 2 + ROAD_PAD,
      bored = isBored(road),
      // A road tunnel's floor's reach, `wheelReach`.
      floorReach = road.w / 2 + BORE_KERB + BORE_PAD
    const n = z.length - 1
    const mouths = bored
      ? [boreMouth(road, 0), boreMouth(road, n)].filter((m) => m !== undefined)
      : []
    // The lists of mouths its segments stop at, one per set, shared along the road.
    const lists = new Map<number, ReadonlyArray<BoreMouth>>([[0, INSIDE]])
    /** The mouths segment (ax, ay)–(bx, by), its profile `za`–`zb`, passes within twice the floor's reach of on its level. */
    const mouthsBy = (ax: number, ay: number, bx: number, by: number, za: number, zb: number) => {
      let set = 0
      mouths.forEach(({ mouth, z: level }, m) => {
        const { d2, t } = segDist2(mouth.x, mouth.y, ax, ay, bx, by)
        if (d2 < 4 * floorReach * floorReach && Math.abs(za + (zb - za) * t - level) < ONE_LEVEL)
          set |= 1 << m
      })
      if (!lists.has(set))
        lists.set(
          set,
          mouths.filter((_, m) => (set & (1 << m)) !== 0).map((m) => m.mouth),
        )
      return lists.get(set)!
    }
    const first = lifted ? undefined : jointAt(road, 0, half),
      end = lifted ? undefined : jointAt(road, n, half),
      onto = lifted
        ? UNSTOPPED
        : [0, ...(inner.get(road) ?? []), n]
            .map((k) => stopAt(road, k))
            .filter((stop) => stop !== undefined)
    for (let k = 0; k < n; k++) {
      const ax = pts[2 * k]!,
        ay = pts[2 * k + 1]!,
        bx = pts[2 * k + 2]!,
        by = pts[2 * k + 3]!
      // A joint within `half` of the segment: its round ends, or its band, may reach past it. A stop within HALO of its surface.
      const within =
        (reach: number) =>
        <T extends { readonly x: number; readonly y: number }>(j: T | undefined): j is T =>
          j !== undefined && segD2(j.x, j.y, ax, ay, bx, by) < reach * reach
      const joints =
          first === undefined && end === undefined ? NONE : [first, end].filter(within(half)),
        stops = onto.length === 0 ? UNSTOPPED : onto.filter(within(HALO + half))
      const s: RoadSegment = {
        ax,
        ay,
        bx,
        by,
        za: z[k]!,
        zb: z[k + 1]!,
        half,
        bore: bored ? mouthsBy(ax, ay, bx, by, z[k]!, z[k + 1]!) : undefined,
        lift,
        lifted,
        deck: road.bridge === true,
        foot: lifted ? (bored ? Math.max(verge, floorReach) : verge) : 0,
        tips: (k === 0 ? 1 : 0) | (k + 1 === n ? 2 : 0),
        stops: stops.length === 0 ? UNSTOPPED : stops,
        joints: joints.length === 0 ? NONE : joints,
        holds: lifted
          ? UNHELD
          : holdsOver(
              road,
              Math.min(ax, bx) - half,
              Math.min(ay, by) - half,
              Math.max(ax, bx) + half,
              Math.max(ay, by) + half,
            ),
      }
      const reach = Math.max(wheelReach(s), s.foot)
      addToBuckets(
        out,
        s,
        Math.min(s.ax, s.bx) - reach,
        Math.min(s.ay, s.by) - reach,
        Math.max(s.ax, s.bx) + reach,
        Math.max(s.ay, s.by) + reach,
      )
    }
  }
  return out
}

/**
 * Whether (x, y) lies behind a joint where road at grade `s` widens (`Joint`), farther from it than
 * the narrower road reaches: there its surface stops. Its round end reached 12.3 m back round the
 * joint of the A15's toll plaza 520616095 (lanes=6, 24 m) with the two-lane 287552094 (10 m), over the
 * ramp of the service road 100468086 climbing beside it to its bridge over the plaza at (−18205,
 * −1690): the ground blended the ramp with the plaza 2.4 m under it, and a car on the ramp drove
 * under its own bridge. Behind the joint line, not round its first segment's end alone: a segment
 * shorter than the two halves' difference left the next one's round end reaching behind it.
 */
export const behind = (s: RoadSegment, x: number, y: number): boolean => {
  for (const j of s.joints) {
    const dx = x - j.x,
      dy = y - j.y
    if (dx * j.ux + dy * j.uy < 0 && dx * dx + dy * dy > j.reach * j.reach) return true
  }
  return false
}

/**
 * The profile of the approach to a tunnel's mouth or a deck's end, abeam its last straight (`Hold`),
 * that road at grade `s` reaches over at (x, y) meeting it at no vertex of that straight, m a.s.l.,
 * and its surface's lift; else undefined. Such a road runs on another level than the approach (on a
 * cutting's bank, over a bore, beside a ramp onto a deck), and the ground model keeps whichever of
 * the two lies nearer a caller's level, as it keeps a deck (`groundZ`). The unclassified 81987566
 * runs along the top of the SS62's cutting 7 m over it and crosses over its 5.2 m bore 697287834 3 m
 * past its mouth at (−19673, 24212): its carriageway reached over the 10.4 m approach's last 15 m,
 * the ground there blended the two, and a driver's level beside the bore crept from 235.8 to 239.6
 * m, onto the road over it. Held only as far as the grid's hold round the mouth (`MOUTH`, 5.66 m, in
 * src/tools/grid-claims.ts), it stepped down 1.6 m there. By Pontremoli's station the oneways
 * 215519481 and 542097006 climb beside the SS62 (12 m wide, 2 m lower) onto Via Ai Cappuccini's
 * bridge 285979342, whose west end lies inside its carriageway: the blend kept a car's wheels 0.89 m
 * under the deck's top as they came onto it. Only within HALO of the deck's end or the mouth: a
 * tile holds the bridge or the tunnel there, so the game's tiles read the rule as the whole map does
 * (the A12's twin carriageways' 64 m and 80 m last segments onto their decks at (−17560, −2030)
 * reach into the tile north of y −2000, which holds one deck's end and not the other's).
 */
export const approachUnder = (
  s: RoadSegment,
  x: number,
  y: number,
): { readonly z: number; readonly lift: number } | undefined => {
  for (const h of s.holds) {
    const dx = x - h.x,
      dy = y - h.y
    if (dx * dx + dy * dy > HALO * HALO) continue
    const z = levelBy(h, x, y)
    if (z !== undefined) return { z, lift: h.lift }
  }
  return undefined
}

/**
 * The profile of approach `h` at its point nearest (x, y), m a.s.l., where that lies within its half-width, neither past its far end nor
 * behind its mouth, both along its first step and as it runs as a whole; else undefined. Behind its first step alone, the corner of Via
 * del Pioppo's underpass (871705173), where the lane to it turns, lay on the A15 over it. Read between its two ends alone, the path 1080632727, which crests 3.5 m over them beside the A12, lay under the
 * motorway's level there, and whoever walked it dropped onto the motorway.
 */
const levelBy = ({ line, levels, half }: Hold, x: number, y: number): number | undefined => {
  const last = levels.length - 2,
    behindIt =
      (x - line[0]!) * (line[2 * last + 2]! - line[0]!) +
        (y - line[1]!) * (line[2 * last + 3]! - line[1]!) <
      0
  let d2 = half * half,
    z: number | undefined
  for (let j = 0; j <= last; j++) {
    const ax = line[2 * j]!,
      ay = line[2 * j + 1]!,
      ex = line[2 * j + 2]! - ax,
      ey = line[2 * j + 3]! - ay,
      len2 = ex * ex + ey * ey
    if (len2 === 0) continue
    const u = ((x - ax) * ex + (y - ay) * ey) / len2
    if ((j === 0 && u < 0 && behindIt) || (j === last && u > 1)) return undefined
    const t = Math.min(1, Math.max(0, u)),
      ox = x - ax - ex * t,
      oy = y - ay - ey * t
    if (ox * ox + oy * oy > d2) continue
    d2 = ox * ox + oy * oy
    z = levels[j]! + (levels[j + 1]! - levels[j]!) * t
  }
  return z
}

/**
 * Whether (x, y) lies on lifted segment `s`, at most `reach` m off it: abeam it, or round a vertex its road bends at, never past the
 * road's own end. Abeam alone, the outside of a bend lay between two segments, on neither.
 */
const along = (s: RoadSegment, x: number, y: number, reach: number): boolean => {
  const ex = s.bx - s.ax,
    ey = s.by - s.ay,
    u = (x - s.ax) * ex + (y - s.ay) * ey
  if ((s.tips & 1) !== 0 && u < 0) return false
  if ((s.tips & 2) !== 0 && u > ex * ex + ey * ey) return false
  return segD2(x, y, s.ax, s.ay, s.bx, s.by) <= reach * reach
}

/**
 * Whether road at grade `s` leads onto a deck or into a tunnel at (x, y): within HALO of its vertex
 * there (`stops`), where every tile reading it holds that deck or tunnel, and not past its line's end.
 * Past it the road's round end, over the terrain (`roadZ`), led whoever had gone in up the hill over
 * them: a car in Cesena's building passage 646065319, 4.6 m.
 */
export const leadsOff = (s: RoadSegment, x: number, y: number): boolean =>
  s.stops.some((e) => {
    const dx = x - e.x,
      dy = y - e.y
    return dx * e.ux + dy * e.uy <= 0 && dx * dx + dy * dy <= HALO * HALO
  })

/**
 * Whether (x, y) lies past an end of road at grade `s`'s road on a bridge's deck or in a road
 * tunnel (`stops`) within `half` of `s`, under a deck's carriageway or inside a bore's walls among `segments` (`along`
 * one of its segments): there its surface stops, and the deck or the floor holds. Its round end
 * reached half its width under the deck and lifted the ground at the terrain's level there to the
 * deck's: the A15's at Aulla up to 8 m over the tracks passing under its decks' ends, which ran into
 * it. Into a bore it reached half its width past the mouth at the hill's level (`roadZ`, never
 * under the terrain), and held a car's wheel thrown up there on a hill under the bore's top (issue
 * #265). Every segment within its reach of the end stops there, not the last alone: a curve's are a metre or two long, and the
 * one before the last reached 3 m under 46 of Lunigiana's decks. Beside the deck or the bore it stays, the outside of a joint's bend
 * (the track 173044034 turns 78° onto its bridge 697036175).
 */
export const underCut = (
  s: RoadSegment,
  x: number,
  y: number,
  segments: ReadonlyArray<RoadSegment>,
): boolean => {
  const past = (e: Stop) =>
    (x - e.x) * e.ux + (y - e.y) * e.uy > 0 &&
    segD2(e.x, e.y, s.ax, s.ay, s.bx, s.by) < s.half * s.half
  if (!s.stops.some(past)) return false
  return segments.some((d) => {
    const walls = wallsOf(d)
    return d.deck ? along(d, x, y, d.half) : walls !== undefined && along(d, x, y, walls)
  })
}
