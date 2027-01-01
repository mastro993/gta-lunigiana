/**
 * Breaking through a fence or a hedge (issue #166): what a vehicle must bring to break one, what it
 * keeps, and the breach it leaves, which people, animals and vehicles pass and see through until it
 * mends. A blast leaves one too, with the trees it felled in it (`felling.ts`). The breaches are saved (`Breaches`); the lanes, the parked spots and the spawns read the
 * map alone, whatever stands broken.
 *
 * @module breaches
 */
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { segmentDistance, segT } from "./collide.ts"
import { type Segment, TRUNK, type Wall, WALL } from "./map/index.ts"

/** A tree a blast felled, as `treesIn` gives it: its trunk no longer stands in anyone's way. */
export interface Felled {
  readonly x: number
  readonly y: number
  readonly size: number
  readonly id: number
}

/** A gap in every fence and hedge within `r` m of (x, y) (none at 0, where a blast took only trees), and the trees down in it. */
export interface Breach {
  readonly x: number
  readonly y: number
  readonly r: number
  readonly trees?: ReadonlyArray<Felled>
}

/** A breach as it is saved (`Breaches`), with the step it was made at. */
export interface Made extends Breach {
  readonly since: number
}

/** A vehicle is through its breach this long after it made it, steps (3 s): one that comes back has first to stop and turn. */
const PASS = 180

/** Of `breaches`, those a vehicle may still be going through at `step`, on the pass that made them. */
export const passing = (breaches: ReadonlyArray<Made>, step: number): ReadonlyArray<Breach> =>
  breaches.filter(({ since }) => step - since < PASS)

/** What breaks: a garden wall never does. */
export type Breakable = "fence" | "hedge"

/** The energy each takes to break, J: a Panda (1,015 kg) needs 20 km/h square on for a fence and 10 for a hedge. TUNED. */
const TOUGHNESS: Readonly<Record<Breakable, number>> = { fence: 16_000, hedge: 4_000 }
/** A breach reaches this far past the sides of the vehicle that made it, m, and never farther than this from its middle, however aslant it went through. */
const PAST = 0.5
const WIDEST = 4
/** A breach mends once the player is farther from it than this, m, as an unmoved parked car goes (`PARKING.despawn`). */
export const MENDS_BEYOND = 400
/** The shortest stretch of a wall left standing beside a breach, m: a shorter stub holds nothing. */
const STUB = 0.1
/** A point this near a breach's rim is its cut end, m: past the stub it takes with it, and where a long side turned by the break meets the line. */
const RIM = 0.5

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

/** Whether `wall` is an edge of the trunk of `tree`: a trunk's edges say nothing and lie half a `TRUNK` from its middle. */
const edgeOf = ({ ax, ay, bx, by, flags }: Wall, { x, y }: Felled): boolean =>
  flags === 0 && Math.abs((ax + bx) / 2 - x) < TRUNK && Math.abs((ay + by) / 2 - y) < TRUNK

/** Whether a fence or a hedge of `walls` comes within `r` m of (x, y). */
export const breakableNear = (
  walls: ReadonlyArray<Wall>,
  x: number,
  y: number,
  r: number,
): boolean => walls.some((w) => breaksAs(w) !== undefined && segmentDistance(w, x, y) < r)

/** `walls` with the breached part of every fence and hedge gone, and the trunks of the felled trees; `walls` itself when none is breached. */
export const unbroken = (
  walls: ReadonlyArray<Wall>,
  breaches: ReadonlyArray<Breach>,
): ReadonlyArray<Wall> => {
  if (breaches.length === 0) return walls
  return walls.flatMap((wall) => {
    if (breaksAs(wall) === undefined)
      return breaches.some(({ trees }) => trees?.some((tree) => edgeOf(wall, tree)) === true)
        ? []
        : [wall]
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

/** What a vehicle broke: the breach it leaves, what it hit and how fast, square to it, and the velocity it goes on with and what it lost, m/s. One that `widens` a breach it is still going through cost it nothing, and is no hit of its own. */
export interface Break {
  readonly breach: Breach
  readonly widens: boolean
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
 * it moves by `delta` at `velocity`: a fence or a hedge it brings more than its toughness, ½·m·v² with v
 * its speed square to it; undefined when it touches none, and one it brings less stops it as a wall
 * does. It goes on with what is left of that energy across the line and its whole speed along it. The
 * toughest thing it breaks sets the price, once: the breach is as long as its way through is aslant, and
 * where it meets the cut end of one it is still going through (`passed`, the breaches of its pass:
 * `passing`), it takes that end with it (`widens`), as long as it is fast enough to break it afresh.
 */
export const breakThrough = (
  walls: ReadonlyArray<Wall>,
  at: Vec2.Vec2,
  circles: ReadonlyArray<Vec2.Vec2>,
  r: number,
  mass: number,
  velocity: Vec2.Vec2,
  delta: Vec2.Vec2,
  passed: ReadonlyArray<Breach> = [],
): Break | undefined => {
  // The breaches it stands in: a stretch it meets at the rim of one is that one's cut end.
  const within = passed.filter((b) =>
    circles.some((c) => Vec2.distance(Vec2.add(at, c), b) < b.r + r),
  )
  let widened: Break | undefined
  let hit:
    | {
        readonly kind: Breakable
        readonly from: Vec2.Vec2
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
      const rim = within.some((b) => Vec2.distance(point, b) < b.r + RIM),
        brought = rim ? Vec2.lengthSquared(velocity) : speed * speed
      // One it cannot break stops it (`moveCar`), and saves nothing behind it.
      if (brought <= (2 * TOUGHNESS[kind]) / mass) continue
      if (rim) {
        widened = {
          // From the rim it met, on ahead.
          breach: {
            ...Vec2.add(point, Vec2.scale(Vec2.normalizeOr(velocity, Vec2.zero), r)),
            r: r + PAST,
          },
          widens: true,
          kind,
          speed,
          lost: 0,
          velocity,
        }
        continue
      }
      const tougher = hit === undefined || TOUGHNESS[kind] > TOUGHNESS[hit.kind]
      if (tougher || (kind === hit!.kind && speed > hit!.speed))
        hit = { kind, from, point, normal, speed }
    }
  }
  if (hit === undefined) return widened
  const { kind, from, point, normal, speed } = hit,
    across = Math.sqrt(speed * speed - (2 * TOUGHNESS[kind]) / mass),
    lost = speed - across,
    on = { x: velocity.x - normal.x * lost, y: velocity.y - normal.y * lost },
    // Its sides sweep r of the line square to it, and as much more as it goes on aslant.
    aslant = Vec2.length(on) / across,
    reach = Math.min(WIDEST, r * aslant + PAST),
    // Its middle: where the body goes on through the line, as far from where it touches as the breach yet covers that.
    way = Vec2.dot(Vec2.subtract(point, from), normal) / across,
    middle = Vec2.subtract(Vec2.add(from, Vec2.scale(on, way)), point),
    off = Vec2.length(middle),
    shift = off > reach - PAST ? (reach - PAST) / off : 1
  return {
    breach: { ...Vec2.add(point, Vec2.scale(middle, shift)), r: reach },
    widens: false,
    kind,
    speed,
    lost,
    velocity: on,
  }
}
