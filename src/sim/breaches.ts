/**
 * Breaking through a fence or a hedge (issue #166): what a vehicle must bring to break one, what it
 * keeps, and the breach it leaves, which people, animals and vehicles pass and see through until it
 * mends. The breaches are saved (`Breaches`); the lanes, the parked spots and the spawns read the
 * map alone, whatever stands broken.
 *
 * @module breaches
 */
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { segT } from "./collide.ts"
import { type Segment, type Wall, WALL } from "./map/index.ts"

/** A gap in every fence and hedge within `r` m of (x, y). */
export interface Breach {
  readonly x: number
  readonly y: number
  readonly r: number
}

/** What breaks: a garden wall never does. */
export type Breakable = "fence" | "hedge"

/** The energy each takes to break, J: a Panda (1,015 kg) needs 20 km/h square on for a fence and 10 for a hedge. TUNED. */
const TOUGHNESS: Readonly<Record<Breakable, number>> = { fence: 16_000, hedge: 4_000 }
/** A breach reaches this far past the sides of the vehicle that made it, m. */
const PAST = 0.5
/** A breach mends once the player is farther from it than this, m, as an unmoved parked car goes (`PARKING.despawn`). */
export const MENDS_BEYOND = 400
/** The shortest stretch of a wall left standing beside a breach, m: a shorter stub holds nothing. */
const STUB = 0.1

/** What `wall` is, if it breaks. */
const breaksAs = ({ flags }: Wall): Breakable | undefined => {
  if ((flags & WALL.fence) !== 0) return "fence"
  return (flags & WALL.hedge) === 0 ? undefined : "hedge"
}

const WHOLE: ReadonlyArray<readonly [number, number]> = [[0, 1]]

/** The stretches of the segment from (ax, ay) to (bx, by) that `breaches` leave standing, as shares of it from its start, ascending. */
export const standing = (
  breaches: ReadonlyArray<Breach>,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): ReadonlyArray<readonly [number, number]> => {
  const dx = bx - ax,
    dy = by - ay,
    length = Ops.hypot(dx, dy)
  if (length === 0) return WHOLE
  let spans = WHOLE
  for (const { x, y, r } of breaches) {
    // The segment inside the breach's circle: `along` its line, `half` either side.
    const along = ((x - ax) * dx + (y - ay) * dy) / length,
      off = ((x - ax) * dy - (y - ay) * dx) / length,
      half2 = r * r - off * off
    if (half2 <= 0) continue
    const half = Math.sqrt(half2),
      from = (along - half) / length,
      to = (along + half) / length
    if (to <= 0 || from >= 1) continue
    spans = spans.flatMap(([a, b]) =>
      (
        [
          [a, Math.min(b, from)],
          [Math.max(a, to), b],
        ] as const
      ).filter(([p, q]) => (q - p) * length > STUB),
    )
  }
  return spans
}

/** `walls` with the breached part of every fence and hedge gone; `walls` itself when none is breached. */
export const unbroken = (
  walls: ReadonlyArray<Wall>,
  breaches: ReadonlyArray<Breach>,
): ReadonlyArray<Wall> => {
  if (breaches.length === 0) return walls
  return walls.flatMap((wall) => {
    if (breaksAs(wall) === undefined) return [wall]
    const { ax, ay, bx, by, level, flags } = wall,
      spans = standing(breaches, ax, ay, bx, by)
    if (spans === WHOLE) return [wall]
    return spans.map(([a, b]) => ({
      ax: ax + (bx - ax) * a,
      ay: ay + (by - ay) * a,
      bx: ax + (bx - ax) * b,
      by: ay + (by - ay) * b,
      level,
      flags,
    }))
  })
}

/** What a vehicle broke: the breach it leaves, what it hit and how fast, square to it, and the velocity it goes on with and what it lost, m/s. */
export interface Break {
  readonly breach: Breach
  readonly kind: Breakable
  readonly speed: number
  readonly lost: number
  readonly velocity: Vec2.Vec2
}

/** The point of `wall` nearest `at`. */
const nearestOn = ({ ax, ay, bx, by }: Segment, at: Vec2.Vec2): Vec2.Vec2 => {
  const t = segT(at.x, at.y, ax, ay, bx, by)
  return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t }
}

/**
 * What a body of mass `mass` kg, a row of `circles` of radius `r` about `at`, breaks among `walls` as
 * it moves by `delta` at `velocity`: undefined when it touches no fence and no hedge, or brings one it
 * touches less than its toughness, ½·m·v² with v its speed square to it, which then stops it as a wall
 * does. It goes on with what is left of that energy across the line and its whole speed along it. The
 * toughest thing it touches sets the price, once.
 */
export const breakThrough = (
  walls: ReadonlyArray<Wall>,
  at: Vec2.Vec2,
  circles: ReadonlyArray<Vec2.Vec2>,
  r: number,
  mass: number,
  velocity: Vec2.Vec2,
  delta: Vec2.Vec2,
): Break | undefined => {
  let hit:
    | {
        readonly kind: Breakable
        readonly point: Vec2.Vec2
        readonly normal: Vec2.Vec2
        readonly speed: number
      }
    | undefined
  for (const wall of walls) {
    const kind = breaksAs(wall)
    if (kind === undefined) continue
    for (const circle of circles) {
      const from = Vec2.add(at, circle),
        to = Vec2.add(from, delta),
        point = nearestOn(wall, to)
      if (Vec2.distanceSquared(point, to) >= r * r) continue
      // Square to the wall, or at its end from the end, from the circle's side.
      const normal = Vec2.normalizeOr(Vec2.subtract(nearestOn(wall, from), from), Vec2.zero),
        speed = velocity.x * normal.x + velocity.y * normal.y
      if (speed <= 0) continue
      const tougher = hit === undefined || TOUGHNESS[kind] > TOUGHNESS[hit.kind]
      if (tougher || (kind === hit!.kind && speed > hit!.speed))
        hit = { kind, point, normal, speed }
    }
  }
  if (hit === undefined) return undefined
  const { kind, point, normal, speed } = hit,
    left = speed * speed - (2 * TOUGHNESS[kind]) / mass
  if (left <= 0) return undefined
  const lost = speed - Math.sqrt(left)
  return {
    breach: { x: point.x, y: point.y, r: r + PAST },
    kind,
    speed,
    lost,
    velocity: { x: velocity.x - normal.x * lost, y: velocity.y - normal.y * lost },
  }
}
