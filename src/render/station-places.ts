/**
 * Where the stations' furniture stands, for the map build and the drawing alike: a platform's own
 * measures (its axis, its top over a point), one name board per platform people wait on, a canopy
 * along a station building's track side where a platform runs along it, and the platforms' lamp
 * poles, clear of both. The build bakes the poles' lanterns with the street lamps
 * (render/sky/lamp-places), so a change here rebuilds the maps and one to how a board or a canopy
 * looks (render/stations) does not. Nothing here is placed by hand: every spot comes from the
 * platforms, the station buildings and the track.
 *
 * @module render/station-places
 */
import { pointInRing, segDist2 } from "../sim/collide.ts"
import { MAP, type Platform } from "../sim/map/index.ts"
import { yOf } from "./ground.ts"
import { trackNear } from "./track-index.ts"

/** A map point. */
export type P2 = readonly [number, number]

/** The top of platform `p` over (x, y), render y: at the nearest point of its axis, as the sim's `platformTop` has it. */
export const topOf = (p: Platform, x: number, y: number): number => {
  let best = Number.MAX_VALUE,
    top = p.top[0]!
  for (let k = 0; k + 1 < p.top.length; k++) {
    const { d2, t } = segDist2(
      x,
      y,
      p.axis[2 * k]!,
      p.axis[2 * k + 1]!,
      p.axis[2 * k + 2]!,
      p.axis[2 * k + 3]!,
    )
    if (d2 < best) [best, top] = [d2, p.top[k]! + (p.top[k + 1]! - p.top[k]!) * t]
  }
  return yOf(top)
}

/** The unit direction of a platform's axis, first vertex to last. */
export const dirOf = (p: Platform): P2 => {
  const dx = p.axis.at(-2)! - p.axis[0]!,
    dy = p.axis.at(-1)! - p.axis[1]!,
    l = Math.hypot(dx, dy) || 1
  return [dx / l, dy / l]
}

/** The coordinate of `p` along unit direction `dir`, m. */
export const along = (p: P2, dir: P2): number => p[0] * dir[0] + p[1] * dir[1]

/** A flat ring as its points. */
export const ringPoints = (ring: ReadonlyArray<number>): Array<P2> =>
  Array.from({ length: ring.length / 2 }, (_, k) => [ring[2 * k]!, ring[2 * k + 1]!] as const)

/** A name board's length, per character and its bounds, and how far back from the track-side edge it stands, m. */
const BOARD = { char: 0.16, shortest: 2, longest: 6, back: [1.8, 1.2, 2.4] } as const
/** Where a board may move along its platform from the middle to fit, m. */
const SHIFTS = [0, -4, 4, -8, 8, -12, 12] as const
/** Pole lamps: apart along a platform, their poles in from the track-side edge, the bracket reaching toward the track, lanterns over the top, the room kept from a board and a canopy, and the step a pole past the platform's end takes back onto it, m. */
const LAMP = { every: 18, back: 1, arm: 0.6, up: 4, board: 1.5, canopy: 1.5, step: 0.25 } as const
/** Points tested inside a platform stand this far in from its rim, m. */
const MARGIN = 0.3
/**
 * A canopy along a station building's wall facing the track is `DEEP` m deep, or less to keep `CLEAR` m off the nearest track
 * centreline (a train's half width, 1.44 m, and a margin), and stands where a platform or walkway covers `COVERED` of the strip
 * `STRIP` m out from the wall: a wall with the platform running along it, not one with a forecourt or a garden between it and
 * the track.
 */
const DEEP = 4.5
const CLEAR = 1.95
const STRIP = [0.5, 1.5, 2.5] as const
const COVERED = 0.8
/** A station building stands within this many metres of its track. */
const TRACK_REACH = 100

/** A platform with its area's rings (outer, then holes), from the copy the map keeps (`MAP.derived.platforms`). */
type Placed = Platform & { readonly rings: ReadonlyArray<ReadonlyArray<number>> }

/** Whether (x, y) lies on platform `p`: inside its rim, outside its holes. */
const inside = (p: Placed, x: number, y: number): boolean => {
  const [outer, ...holes] = p.rings
  return pointInRing(x, y, outer!) && !holes.some((hole) => pointInRing(x, y, hole))
}

/** Whether (x, y) and the four points `MARGIN` m round it lie on platform `p` (inside its rim, outside its holes). */
const onPlatform = (p: Placed, x: number, y: number): boolean =>
  [
    [0, 0],
    [MARGIN, 0],
    [-MARGIN, 0],
    [0, MARGIN],
    [0, -MARGIN],
  ].every(([dx, dy]) => inside(p, x + dx!, y + dy!))

/** A frame along a platform at `u` m along its axis direction: the axis point there, the track's direction and the unit across it toward the platform. */
const frameAt = (p: Placed, u: number) => {
  const dir = dirOf(p),
    n = p.axis.length / 2
  let k = 0
  while (k + 2 < n && along([p.axis[2 * k + 2]!, p.axis[2 * k + 3]!], dir) < u) k++
  const a: P2 = [p.axis[2 * k]!, p.axis[2 * k + 1]!],
    b: P2 = [p.axis[2 * k + 2]!, p.axis[2 * k + 3]!]
  const t = Math.max(0, Math.min(1, (u - along(a, dir)) / (along(b, dir) - along(a, dir) || 1)))
  const x = a[0] + (b[0] - a[0]) * t,
    y = a[1] + (b[1] - a[1]) * t,
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const tx = (b[0] - a[0]) / l,
    ty = (b[1] - a[1]) / l
  // The platform's side of its axis there: where it first lies out from it. Where the middle of its rim lies is not it: a
  // long platform on the outside of a bend has that across the axis.
  let side = 0
  for (let d = 0; side === 0 && d < EDGE_REACH; d += 0.05)
    for (const s of [1, -1]) if (side === 0 && inside(p, x - ty * s * d, y + tx * s * d)) side = s
  if (side === 0) side = 1
  return { x, y, tx, ty, ox: -ty * side, oy: tx * side }
}

/**
 * How far a platform may stand from its axis, the line whose rail head its top follows, m: across
 * a station's other tracks, as Santo Stefano di Magra's platform by its loop, 17–20 m from the line.
 */
const EDGE_REACH = 25

/** How far out from the axis point of `frame` the platform begins (its track-side edge), m; undefined when none lies within EDGE_REACH. */
const edgeOf = (p: Placed, frame: ReturnType<typeof frameAt>): number | undefined => {
  for (let d = 0; d < EDGE_REACH; d += 0.05)
    if (inside(p, frame.x + frame.ox * d, frame.y + frame.oy * d)) return d
  return undefined
}

/** How wide platform `p` is across `frame`, from its track-side edge `edge` out, m: where it ends or `EDGE_REACH`. */
const widthOf = (p: Placed, frame: ReturnType<typeof frameAt>, edge: number): number => {
  let d = edge
  while (d < EDGE_REACH && inside(p, frame.x + frame.ox * d, frame.y + frame.oy * d)) d += 0.05
  return d - edge
}

/** The range of a platform's rim along its axis direction, m. */
const spanOf = (p: Placed): readonly [number, number] => {
  const dir = dirOf(p),
    us = ringPoints(p.rings[0]!).map((q) => along(q, dir))
  return [Math.min(...us), Math.max(...us)]
}

/** A name board: its middle (map), its direction along the track, its length and the station's words. */
export interface Board {
  readonly x: number
  readonly y: number
  readonly tx: number
  readonly ty: number
  readonly length: number
  readonly words: ReadonlyArray<string>
}

/** The platforms people wait on (not the rail-level walkways), with their station's name. */
export const namedPlatforms = (): Array<Placed & { readonly name: string }> =>
  MAP.railway.platforms.flatMap((p, i) =>
    p.walkway === true || p.name === undefined
      ? []
      : [{ ...p, name: p.name, rings: MAP.derived.platforms[i]! }],
  )

/** A platform's name board: as near its middle as fits, `BOARD.back` m back from the track-side edge, along the track. */
export const boardOf = (p: Placed & { readonly name: string }): Board | undefined => {
  const words = p.name.split(/[\s-]+/).filter((w) => w.length > 0)
  const length = Math.min(BOARD.longest, Math.max(BOARD.shortest, 0.6 + BOARD.char * p.name.length))
  const [u0, u1] = spanOf(p)
  for (const shift of SHIFTS) {
    const frame = frameAt(p, (u0 + u1) / 2 + shift),
      edge = edgeOf(p, frame)
    if (edge === undefined) continue
    // Back from the edge, but no more than the middle of a platform narrower than twice that.
    const half = widthOf(p, frame, edge) / 2
    for (const back of new Set(BOARD.back.map((b) => Math.min(b, half)))) {
      const x = frame.x + frame.ox * (edge + back),
        y = frame.y + frame.oy * (edge + back)
      const ends = [-1, 1].map(
        (s) => [x + frame.tx * (length / 2) * s, y + frame.ty * (length / 2) * s] as const,
      )
      if (onPlatform(p, x, y) && ends.every(([ex, ey]) => onPlatform(p, ex, ey)))
        return { x, y, tx: frame.tx, ty: frame.ty, length, words }
    }
  }
  return undefined
}

/** The wall of the station's building facing the track (its outer edge whose outward side looks at the nearest track centreline, the nearest such), with that track's distance, m. */
const trackWall = (outer: ReadonlyArray<number>) => {
  let best:
    | { ax: number; ay: number; bx: number; by: number; ox: number; oy: number; d: number }
    | undefined
  for (let k = 0; k < outer.length; k += 2) {
    const ax = outer[k]!,
      ay = outer[k + 1]!,
      bx = outer[(k + 2) % outer.length]!,
      by = outer[(k + 3) % outer.length]!
    const l = Math.hypot(bx - ax, by - ay),
      ox = (by - ay) / l,
      oy = -(bx - ax) / l
    const mx = (ax + bx) / 2,
      my = (ay + by) / 2
    let d = Number.MAX_VALUE,
      facing = 0
    for (const track of trackNear(mx, my, TRACK_REACH)) {
      const { d2, t } = segDist2(mx, my, track.ax, track.ay, track.bx, track.by)
      if (d2 >= d * d) continue
      d = Math.sqrt(d2)
      const rx = track.ax + (track.bx - track.ax) * t,
        ry = track.ay + (track.by - track.ay) * t
      facing = ((rx - mx) * ox + (ry - my) * oy) / (d || 1)
    }
    if (facing > 0.7 && (best === undefined || d < best.d)) best = { ax, ay, bx, by, ox, oy, d }
  }
  return best
}

/**
 * The share of the strip `STRIP` m out from the wall a → b (outward normal o) inside the rim of a platform or walkway: a
 * platform wrapping round its building has it as a hole, the eaves' footprint, a little wider than the walls.
 */
const platformAlong = (ax: number, ay: number, bx: number, by: number, ox: number, oy: number) => {
  let on = 0,
    n = 0
  for (let t = 0.05; t < 1; t += 0.1)
    for (const d of STRIP) {
      const x = ax + (bx - ax) * t + ox * d,
        y = ay + (by - ay) * t + oy * d
      n++
      if (MAP.derived.platforms.some((rings) => pointInRing(x, y, rings[0]!))) on++
    }
  return on / n
}

/**
 * A canopy's place: the middle of the wall it stands along (x, y), the unit directions along that wall and out from it, its
 * length along the wall and its depth, m, and its footprint (map ring, for keeping lamps out).
 */
export interface Canopy {
  readonly x: number
  readonly y: number
  readonly tx: number
  readonly ty: number
  readonly ox: number
  readonly oy: number
  readonly wide: number
  readonly deep: number
  readonly ring: ReadonlyArray<number>
}

/**
 * The canopy along each station's building (the first station-style building of its name, which the map keeps a copy of:
 * `MAP.derived.stations`), where a platform runs along its track wall.
 */
const canopiesOf = (): Array<Canopy> =>
  MAP.railway.stations.flatMap((_, s): Array<Canopy> => {
    const building = MAP.derived.stations[s] ?? null
    const wall = building === null ? undefined : trackWall(building.outer)
    if (wall === undefined) return []
    const { ax, ay, bx, by, ox, oy } = wall
    if (platformAlong(ax, ay, bx, by, ox, oy) < COVERED) return []
    const l = Math.hypot(bx - ax, by - ay),
      tx = (bx - ax) / l,
      ty = (by - ay) / l,
      wide = l - 0.6
    const deep = Math.min(DEEP, wall.d - CLEAR),
      x = (ax + bx) / 2,
      y = (ay + by) / 2
    if (deep < 1) return []
    const corner = (s: number, d: number) => [
      x + tx * (wide / 2) * s + ox * d,
      y + ty * (wide / 2) * s + oy * d,
    ]
    const ring = [...corner(-1, 0), ...corner(1, 0), ...corner(1, deep), ...corner(-1, deep)]
    return [{ x, y, tx, ty, ox, oy, wide, deep, ring }]
  })

let canopyList: ReadonlyArray<Canopy> | undefined
/** Every canopy of the map, found once. */
export const canopies = (): ReadonlyArray<Canopy> => (canopyList ??= canopiesOf())

/**
 * Where platform `p`'s lamp poles stand: every `LAMP.every` m along it, in from its track-side edge, on the platform, clear
 * of its name board and out from under the canopies. A pole that would stand past the platform's end (the rim of a platform
 * a stair or a road cut short, or one that bends away from its axis) stands at its last place on it.
 */
export const lampsOf = (
  p: Placed & { readonly name: string },
): Array<{
  readonly x: number
  readonly y: number
  readonly h: number
  readonly nx: number
  readonly ny: number
}> => {
  const board = boardOf(p),
    [u0, u1] = spanOf(p),
    middle = (u0 + u1) / 2
  const count = Math.max(1, Math.floor((u1 - u0 - 6) / LAMP.every) + 1)
  /** The pole's place at `u` along the axis, or the nearest toward the middle that stands on the platform. */
  const spotOn = (u: number) => {
    const step = u > middle ? -LAMP.step : LAMP.step
    for (let at = u; at === u || (at - middle) * (u - middle) > 0; at += step) {
      const frame = frameAt(p, at),
        edge = edgeOf(p, frame)
      if (edge === undefined) continue
      // `LAMP.back` in, but on a narrow platform as far in as `MARGIN` from its far side. The lantern hangs `LAMP.arm` toward
      // the track on its bracket (render/sky/lamp-places' `ARM`): where that leaves it less than 0.1 m inside the edge, which stands
      // 1.55 m from the track, it would be in a train's width and margin (1.59 m), and the platform is too narrow for a pole.
      const back = Math.min(LAMP.back, widthOf(p, frame, edge) - MARGIN)
      if (back < LAMP.arm + 0.1) continue
      const x = frame.x + frame.ox * (edge + back),
        y = frame.y + frame.oy * (edge + back)
      if (onPlatform(p, x, y)) return { at, frame, x, y }
    }
    return undefined
  }
  const spots = Array.from(
    { length: count },
    (_, i) => middle + (i - (count - 1) / 2) * LAMP.every,
  ).flatMap((u) => {
    const spot = spotOn(u)
    return spot === undefined ? [] : [{ ...spot, moved: spot.at !== u }]
  })
  const kept = spots.filter((spot) => !spot.moved)
  for (const spot of spots)
    if (spot.moved && kept.every((o) => Math.abs(o.at - spot.at) >= LAMP.every / 2)) kept.push(spot)
  return spots
    .filter((spot) => kept.includes(spot))
    .flatMap(({ frame, x, y }) => {
      const nearBoard =
        board !== undefined && Math.hypot(x - board.x, y - board.y) < board.length / 2 + LAMP.board
      const covered = canopies().some(({ ring }) => {
        if (pointInRing(x, y, ring)) return true
        for (let k = 0; k < ring.length; k += 2) {
          const { d2 } = segDist2(
            x,
            y,
            ring[k]!,
            ring[k + 1]!,
            ring[(k + 2) % ring.length]!,
            ring[(k + 3) % ring.length]!,
          )
          if (d2 < LAMP.canopy ** 2) return true
        }
        return false
      })
      if (nearBoard || covered) return []
      return [{ x, y, h: topOf(p, x, y) + LAMP.up, nx: -frame.ox, ny: -frame.oy }]
    })
}

/**
 * Where each platform's lamp poles stand (`lampsOf`); the lantern `LAMP.up` m over the top, its bracket reaching toward the
 * track. render/sky/lamp-places hangs the lanterns and render/sky/lamps draws the poles.
 */
export const platformLamps = (): ReturnType<typeof lampsOf> => namedPlatforms().flatMap(lampsOf)
