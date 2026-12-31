/**
 * The tunnels as sound travels through them: which bore a point lies in, a road's or the railway's,
 * and how far along it each mouth lies. A road tunnel's bore is its roads in line, joined end to end
 * (OSM splits a tunnel where its name or its limit changes); a rail tunnel's is the line's own
 * (`Line.tunnels`). Map lookups only: the director works out the ways through them
 * (director/ways.ts).
 *
 * @module audio/places/bores
 */
import { segDist2 } from "../../sim/collide.ts"
import { boreAt } from "../../sim/map/ground.ts"
import { MAP } from "../../sim/map/index.ts"
import { chordIn, isBored, ONE_LEVEL } from "../../sim/map/kinds.ts"
import { derived, type Place, placeAt } from "../../sim/map/tiles.ts"
import { LINES, pointAt } from "../../sim/rail/lines.ts"
import { exactAt } from "../ground.ts"

/** A bore's mouth: where its line comes out of the hill, its floor there (z, m a.s.l.) and the way out of it (ux, uy, a unit). */
export interface Mouth {
  /** Its own name among all the mouths. */
  readonly key: string
  readonly x: number
  readonly y: number
  readonly z: number
  readonly ux: number
  readonly uy: number
}

/** A way out of a bore: a mouth and how far along the bore it is, m. */
export interface Exit {
  readonly mouth: Mouth
  readonly depth: number
}

/** Where a point lies in a bore: the floor under it, m a.s.l., and the bore's mouths. */
export interface Buried {
  readonly floor: number
  readonly exits: ReadonlyArray<Exit>
}

/** A road in a tunnel: its line, its profile and how far along it each vertex is, m. */
interface Bored {
  readonly id: number
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly s: ReadonlyArray<number>
  /** The box of its line, m. */
  readonly box: readonly [number, number, number, number]
}

/** A bore's floor lies within this of its line, m: past the widest carriageway's half and its walls. */
const REACH = 20

const boredOf = derived(({ vectors }: Place): ReadonlyArray<Bored> => {
  const { ids, items } = vectors.roads
  return items.flatMap(({ pts, z }, n) => {
    const id = ids[n]!
    if (!isBored(MAP.roads[id]!)) return []
    const s = [0]
    for (let k = 1; k < z.length; k++)
      s.push(
        s[k - 1]! + Math.hypot(pts[2 * k]! - pts[2 * k - 2]!, pts[2 * k + 1]! - pts[2 * k - 1]!),
      )
    const xs = pts.filter((_, k) => k % 2 === 0),
      ys = pts.filter((_, k) => k % 2 === 1)
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const
    return [{ id, pts, z, s, box }]
  })
})

/** Bored road `road`'s mouth at its vertex `end` (its first or its last). */
const mouthAt = ({ pts, z }: Bored, end: number): Mouth => {
  const x = pts[2 * end]!,
    y = pts[2 * end + 1]!,
    k = chordIn(pts, z.length, end),
    dx = x - pts[2 * k]!,
    dy = y - pts[2 * k + 1]!,
    l = Math.hypot(dx, dy)
  return { key: `${x},${y}`, x, y, z: z[end]!, ux: dx / l, uy: dy / l }
}

/** Per road in a tunnel, the ways out past its first end and past its last, their depths counted from that end. */
const beyond = new Map<number, readonly [ReadonlyArray<Exit>, ReadonlyArray<Exit>]>()

/**
 * The ways out of the tunnel past `road`'s first end and its last: that end itself, unless other bored roads go on from it, then
 * theirs. Kept once every tile on the way is in memory; an end off them is taken for a mouth until then (over 1 km off, where no
 * sound of the bore comes out).
 */
const beyondOf = (road: Bored): readonly [ReadonlyArray<Exit>, ReadonlyArray<Exit>] => {
  const known = beyond.get(road.id)
  if (known !== undefined) return known
  let whole = true
  const past = (first: 0 | 1): ReadonlyArray<Exit> => {
    const exits: Array<Exit> = [],
      seen = new Set([road.id]),
      open = [{ road, end: first === 0 ? 0 : road.z.length - 1, depth: 0 }]
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      const mouth = mouthAt(at.road, at.end),
        exact = exactAt(mouth.x, mouth.y),
        { depth } = at
      whole &&= exact
      const around = exact ? boredOf(placeAt(mouth.x, mouth.y)) : [],
        joined = around.flatMap((next) => {
          if (seen.has(next.id)) return []
          const k = next.z.findIndex(
            (_, i) => next.pts[2 * i] === mouth.x && next.pts[2 * i + 1] === mouth.y,
          )
          return k < 0 ? [] : [{ next, k }]
        })
      if (joined.length === 0) exits.push({ mouth, depth })
      for (const { next, k } of joined) {
        seen.add(next.id)
        const last = next.z.length - 1
        if (k > 0) open.push({ road: next, end: 0, depth: depth + next.s[k]! })
        if (k < last)
          open.push({ road: next, end: last, depth: depth + next.s[last]! - next.s[k]! })
      }
    }
    return exits
  }
  const ways = [past(0), past(1)] as const
  if (whole) beyond.set(road.id, ways)
  return ways
}

/** The ways out of the tunnel from `s` m along `road`. */
const exitsFrom = (road: Bored, s: number): ReadonlyArray<Exit> => {
  const [first, last] = beyondOf(road),
    rest = road.s.at(-1)! - s
  return [
    ...first.map(({ mouth, depth }) => ({ mouth, depth: depth + s })),
    ...last.map(({ mouth, depth }) => ({ mouth, depth: depth + rest })),
  ]
}

/** How far below a point `boreAt` looks for its bore's floor, m: between a horn's 0.5 m over the floor and ears' and mouths' 1.6 m. */
const LIFT = 1

/**
 * Where a point lies in a road tunnel's bore (`boreAt`, LIFT under it), or undefined in none, and undefined off the tiles in
 * memory (`exactAt`): a bell or a strike km off is in no bore.
 */
export const buriedAt = (at: {
  readonly x: number
  readonly y: number
  readonly z: number
}): Buried | undefined => {
  if (!exactAt(at.x, at.y)) return undefined
  const roads = boredOf(placeAt(at.x, at.y)).filter(
    ({ box: [x0, y0, x1, y1] }) =>
      at.x > x0 - REACH && at.x < x1 + REACH && at.y > y0 - REACH && at.y < y1 + REACH,
  )
  const bore = roads.length === 0 ? undefined : boreAt(at.x, at.y, at.z - LIFT)
  if (bore === undefined) return undefined
  let nearest = Infinity,
    here: { readonly road: Bored; readonly s: number } | undefined
  for (const road of roads)
    for (let k = 0; k + 1 < road.z.length; k++) {
      const { d2, t } = segDist2(
        bore.x,
        bore.y,
        road.pts[2 * k]!,
        road.pts[2 * k + 1]!,
        road.pts[2 * k + 2]!,
        road.pts[2 * k + 3]!,
      )
      if (d2 >= nearest) continue
      const z = road.z[k]! + (road.z[k + 1]! - road.z[k]!) * t
      if (Math.abs(z - bore.floor) >= ONE_LEVEL) continue
      nearest = d2
      here = { road, s: road.s[k]! + (road.s[k + 1]! - road.s[k]!) * t }
    }
  return here === undefined ? undefined : { floor: bore.floor, exits: exitsFrom(here.road, here.s) }
}

/** Where s on rail line `line` lies in a tunnel, its floor the rail head; undefined out of one. */
export const buriedOnLine = (line: number, s: number): Buried | undefined => {
  const track = LINES[line],
    tunnel = track?.tunnels.find((t) => s >= t.from && s <= t.to)
  if (track === undefined || tunnel === undefined) return undefined
  return {
    floor: pointAt(track, s).z,
    exits: ([-1, 1] as const).map((way) => {
      const at = way === -1 ? tunnel.from : tunnel.to,
        { x, y, z, angle } = pointAt(track, at)
      return {
        mouth: {
          key: `rail:${line}:${at}`,
          x,
          y,
          z,
          ux: way * Math.cos(angle),
          uy: way * Math.sin(angle),
        },
        depth: Math.abs(s - at),
      }
    }),
  }
}

/** A length of a car, m from its middle toward its train's front, in a tunnel or not. */
interface Piece {
  readonly from: number
  readonly to: number
  readonly tunnel: boolean
}

/** A car `length` m long, its middle at s on rail line `line`, its front the way `facing` goes, cut where it crosses a mouth. */
export const cutAtMouths = (
  line: number,
  s: number,
  length: number,
  facing: number,
): ReadonlyArray<Piece> => {
  const tunnels = LINES[line]?.tunnels ?? [],
    half = length / 2
  const cuts = tunnels
    .flatMap(({ from, to }) => [(from - s) * facing, (to - s) * facing])
    .filter((at) => Math.abs(at) < half)
    .sort((a, b) => a - b)
  return [...cuts, half].map((to, k) => {
    const from = k === 0 ? -half : cuts[k - 1]!,
      middle = s + (facing * (from + to)) / 2
    return { from, to, tunnel: tunnels.some((t) => middle >= t.from && middle <= t.to) }
  })
}

/** Every rail tunnel's two mouths, with the ways out of it from there. */
const railMouths = LINES.flatMap(({ index, tunnels }) =>
  tunnels.flatMap(({ from, to }) =>
    [from, to].map((s, end) => {
      const { exits } = buriedOnLine(index, s)!
      return { mouth: exits[end]!.mouth, exits }
    }),
  ),
)

/** A mouth near a point, and the ways out of its bore from there: itself, 0 m along it, and the others. */
export interface NearMouth {
  readonly mouth: Mouth
  readonly exits: ReadonlyArray<Exit>
}

/** The mouths of the tunnels within `reach` m of (x, y), the roads' on the tiles in memory. */
export const mouthsNear = (x: number, y: number, reach: number): ReadonlyArray<NearMouth> => {
  const far = reach * reach,
    near = (at: { readonly x: number; readonly y: number }) =>
      (at.x - x) ** 2 + (at.y - y) ** 2 <= far
  const found: Array<NearMouth> = []
  for (const rail of railMouths) if (near(rail.mouth)) found.push(rail)
  for (const built of MAP.derived.mouths) {
    if (!near(built) || !exactAt(built.x, built.y)) continue
    const road = boredOf(placeAt(built.x, built.y)).find(({ id }) => id === built.road)
    if (road === undefined) continue
    // The end the portal stands at, or a little into the tunnel from.
    const last = road.z.length - 1,
      off = (end: number) =>
        Math.hypot(road.pts[2 * end]! - built.x, road.pts[2 * end + 1]! - built.y),
      end = off(0) <= off(last) ? 0 : last
    found.push({ mouth: mouthAt(road, end), exits: exitsFrom(road, road.s[end]!) })
  }
  return found
}
