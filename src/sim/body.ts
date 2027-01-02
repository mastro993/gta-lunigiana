/**
 * Collision bodies shared by the movement and contact systems: a person is one
 * circle, a vehicle a row of circles along its axis (radius width/2, centres
 * evenly spaced between ±(length/2 − width/2), at most one radius apart).
 *
 * @module body
 */
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { type Breach, unbroken } from "./breaches.ts"
import { moveCircles, segmentDistance } from "./collide.ts"
import { atGrade } from "./map/ground.ts"
import { inPlay, type Segment, type Wall, type WallKind, wallsNear } from "./map/index.ts"
import { onOneLevel } from "./one-level.ts"
import { indoors } from "./population/farms.ts"
import type { PoseValue } from "./schema.ts"
import { PERSON_RADIUS } from "./tuning.ts"
import { VEHICLES, type VehicleModel } from "./vehicles.ts"

/** Radius of a vehicle's body circles, m. */
export const carRadius = (model: VehicleModel): number => VEHICLES[model].width / 2

/**
 * World-frame offsets of a vehicle's body circles from its centre, for heading `angle`: at least
 * three, spaced at most one radius apart, so the waists between them stay shallow (≤ 0.14 r).
 */
export const carCircles = (model: VehicleModel, angle: number): ReadonlyArray<Vec2.Vec2> => {
  const { length, width } = VEHICLES[model]
  const k = length / 2 - width / 2
  const n = Math.max(3, Math.ceil((2 * k) / (width / 2)) + 1)
  const fx = Ops.cos(angle),
    fy = Ops.sin(angle)
  return Array.from({ length: n }, (_, i) => {
    const along = k * ((2 * i) / (n - 1) - 1)
    return { x: fx * along, y: fy * along }
  })
}

/** How far (x, y) is from the body of `model` at `pose`, m, 0 inside it: the hull its circles sweep along its axis. */
export const offBody = (model: VehicleModel, pose: PoseValue, x: number, y: number): number => {
  const r = carRadius(model),
    k = VEHICLES[model].length / 2 - r,
    fx = Ops.cos(pose.angle) * k,
    fy = Ops.sin(pose.angle) * k
  const axis = { ax: pose.x - fx, ay: pose.y - fy, bx: pose.x + fx, by: pose.y + fy }
  return Math.max(0, segmentDistance(axis, x, y) - r)
}

/** Half the length of a blast's body: a wreck's of `model`, none for a blast from a point (a rocket's). */
export const halfLength = (model: VehicleModel | undefined): number =>
  model === undefined ? 0 : VEHICLES[model].length / 2

/** How far (x, y) is from a blast at `at`, m: from the body of the wreck of `model`, or from the point itself. */
export const offBlast = (
  model: VehicleModel | undefined,
  at: PoseValue,
  x: number,
  y: number,
): number => (model === undefined ? Ops.hypot(x - at.x, y - at.y) : offBody(model, at, x, y))

/** Whether a body whose ground stands at `z` (m a.s.l.) meets `wall`: any wall without a level, one with a level on one level with it (`onOneLevel`). */
export const meets = (wall: Wall, z: number): boolean =>
  wall.level === undefined || onOneLevel(z, wall.level)

/** Scratch for the walls a body meets on its level, one per kind (reused by the next call of the same kind, as `wallsNear`'s). */
const onItsLevel: Readonly<Record<WallKind, Array<Wall>>> = {
  walk: [],
  land: [],
  drive: [],
  traffic: [],
}

/** Those of `walls` a body whose ground stands at `z` meets (`meets`). */
const metAt = (kind: WallKind, walls: ReadonlyArray<Wall>, z: number): ReadonlyArray<Wall> => {
  const out = onItsLevel[kind]
  out.length = 0
  for (const wall of walls) if (meets(wall, z)) out.push(wall)
  return out
}

/** No breach: the map as it was built. */
const UNBROKEN: ReadonlyArray<Breach> = []

/**
 * Wall segments that may touch a body of half-extent `pad` moving from (x, y) by (dx, dy): those it
 * meets (`meets`) when its ground stands at `z` (m a.s.l.: a car's wheels, `wheelsAt`), every
 * one when `z` is left out, less what `breaches` took of the fences and hedges. Reused by the next
 * call of the same kind.
 */
export const wallsAlong = (
  kind: WallKind,
  x: number,
  y: number,
  dx: number,
  dy: number,
  pad: number,
  z?: number,
  breaches: ReadonlyArray<Breach> = UNBROKEN,
): ReadonlyArray<Wall> => {
  const near = unbroken(
    wallsNear(
      kind,
      Math.min(x, x + dx) - pad,
      Math.min(y, y + dy) - pad,
      Math.max(x, x + dx) + pad,
      Math.max(y, y + dy) + pad,
    ),
    breaches,
  )
  return z === undefined ? near : metAt(kind, near, z)
}

/** Whether a circle of radius `r` at (x, y) overlaps no segment (by more than `slack`). */
export const clearOf = (
  segs: ReadonlyArray<Segment>,
  x: number,
  y: number,
  r: number,
  slack = 0,
): boolean => segs.every((s) => segmentDistance(s, x, y) >= r - slack)

/** Whether a person can stand at `at`: clear of the walk walls they meet standing at `z` (m a.s.l.; every one when left out). */
export const standClear = (at: Vec2.Vec2, z?: number, breaches?: ReadonlyArray<Breach>): boolean =>
  clearOf(
    wallsAlong("walk", at.x, at.y, 0, 0, PERSON_RADIUS + 0.5, z, breaches),
    at.x,
    at.y,
    PERSON_RADIUS,
  )

/** How deep (m) circles of radius `r` at `at` + each of `offsets` reach into `segs`; 0 when clear. */
const depthIn = (
  segs: ReadonlyArray<Segment>,
  at: Vec2.Vec2,
  offsets: ReadonlyArray<Vec2.Vec2>,
  r: number,
): number => {
  let depth = 0
  for (const o of offsets)
    for (const s of segs) depth = Math.max(depth, r - segmentDistance(s, at.x + o.x, at.y + o.y))
  return depth
}

/** Whether the straight path `p` -> `q` crosses one of `segs` (a body centre passing through a wall). */
export const crossesAny = (segs: ReadonlyArray<Segment>, p: Vec2.Vec2, q: Vec2.Vec2): boolean =>
  segs.some((s) => {
    const wall = (x: number, y: number) => (s.bx - s.ax) * (y - s.ay) - (s.by - s.ay) * (x - s.ax)
    const path = (x: number, y: number) => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x)
    return wall(p.x, p.y) * wall(q.x, q.y) < 0 && path(s.ax, s.ay) * path(s.bx, s.by) < 0
  })

/** Whether nothing that stops a person at `a`, standing at `z` (m a.s.l.; every wall when left out), stands on the way to `b`. */
export const wayClear = (
  a: Vec2.Vec2,
  b: Vec2.Vec2,
  z?: number,
  breaches?: ReadonlyArray<Breach>,
): boolean => !crossesAny(wallsAlong("walk", a.x, a.y, b.x - a.x, b.y - a.y, 0, z, breaches), a, b)

/**
 * A vehicle may end a move this deep in a wall (m), scrape a little deeper
 * per step up to CAR_DEEPEST (through a tight bend), or stay as deep as it
 * already was; a push-out may carry it at most CAR_PUSH beyond its move (m).
 */
const CAR_SLACK = 0.05
const CAR_SCRAPE = 0.01
const CAR_DEEPEST = 0.1
const CAR_PUSH = 0.25

/**
 * Moves a vehicle at `pose` by `delta`, turned to `heading`, sliding along
 * `segs` (moveCircles); undefined when that is unsound: deeper in a wall than
 * allowed, pushed out too far (a squeeze), or a body circle through a wall.
 */
export const moveCar = (
  model: VehicleModel,
  pose: PoseValue,
  heading: number,
  delta: Vec2.Vec2,
  segs: ReadonlyArray<Segment>,
) => {
  const r = carRadius(model)
  const from = carCircles(model, pose.angle)
  const circles = carCircles(model, heading)
  const { position, blocked } = moveCircles(pose, circles, delta, r, segs)
  const was = depthIn(segs, pose, from, r)
  const sound =
    Vec2.distance(position, pose) <= Vec2.length(delta) + CAR_PUSH &&
    depthIn(segs, position, circles, r) <=
      Math.max(CAR_SLACK, Math.min(was + CAR_SCRAPE, CAR_DEEPEST), was) &&
    circles.every((o, i) => !crossesAny(segs, Vec2.add(pose, from[i]!), Vec2.add(position, o)))
  return sound ? { position, blocked } : undefined
}

/**
 * Whether a vehicle of `model` at `pose`, its wheels at `z` (m a.s.l.), overlaps no wall traffic
 * keeps to on its level, the water's edge included (by more than `slack`). It asks the map alone,
 * whatever stands broken, and not through `wallsAlong`: the map build bakes the parked spots by it,
 * and would make them again for a change to what breaks a fence.
 */
export const carClear = (model: VehicleModel, pose: PoseValue, z: number, slack = 0): boolean => {
  const { x, y } = pose,
    reach = VEHICLES[model].length / 2 + 1,
    near = wallsNear("traffic", x - reach, y - reach, x + reach, y + reach)
  const walls = metAt("traffic", near, z)
  return depthIn(walls, pose, carCircles(model, pose.angle), carRadius(model)) <= slack
}

const CENTRE: ReadonlyArray<Vec2.Vec2> = [Vec2.zero]

/** How far (m) `clearSpot` looks from its goal: past the walls of the largest house round it. */
const CLEAR_WITHIN = 60

/**
 * The spot nearest `at` (to the metre) in the play area, which `SetPlayer` keeps to, where the
 * player fits clear of every structure on the ground there (`atGrade`, where `SetPlayer` sets
 * them): on foot (`model` undefined) standing clear of walk walls and out of every building; in a
 * vehicle of `model` facing `at.angle`, its body clear of the walls traffic keeps to and each of its
 * circles' centres out of every building. `at` itself when it fits; undefined when nothing within
 * `CLEAR_WITHIN` m does. It reads the map within `CLEAR_WITHIN` m and a body's length of `at`: the
 * dev teleport (`main.ts`) asks it.
 */
export const clearSpot = (
  at: PoseValue,
  model: VehicleModel | undefined,
): Vec2.Vec2 | undefined => {
  const circles = model === undefined ? CENTRE : carCircles(model, at.angle)
  const fits = (p: Vec2.Vec2) =>
    inPlay(p.x, p.y) &&
    (model === undefined
      ? standClear(p, atGrade(p.x, p.y))
      : carClear(model, { ...p, angle: at.angle }, atGrade(p.x, p.y))) &&
    circles.every((o) => !indoors(p.x + o.x, p.y + o.y))
  if (fits(at)) return { x: at.x, y: at.y }
  // Rings a metre apart, each sampled about every metre round, from the east anticlockwise.
  for (let r = 1; r <= CLEAR_WITHIN; r++) {
    const n = Math.ceil(2 * Math.PI * r)
    for (let k = 0; k < n; k++) {
      const a = (2 * Math.PI * k) / n,
        p = { x: at.x + r * Ops.cos(a), y: at.y + r * Ops.sin(a) }
      if (fits(p)) return p
    }
  }
  return undefined
}

/**
 * Moves a body's circle of radius `r` (a person's by default) from `at` by `delta`, sliding along the
 * walk walls it meets standing at `z` (m a.s.l.; every one when left out) and never through them, but
 * through the `breaches`.
 */
export const walkBy = (
  at: Vec2.Vec2,
  delta: Vec2.Vec2,
  r = PERSON_RADIUS,
  z?: number,
  breaches?: ReadonlyArray<Breach>,
) =>
  moveCircles(
    at,
    CENTRE,
    delta,
    r,
    wallsAlong("walk", at.x, at.y, delta.x, delta.y, r + 0.5, z, breaches),
  )

/** Speed along the heading `angle` (negative when reversing). */
export const forwardSpeed = (
  motion: { readonly vx: number; readonly vy: number },
  angle: number,
): number => motion.vx * Ops.cos(angle) + motion.vy * Ops.sin(angle)

/** `angle` wrapped into [−π, π). */
export const wrapAngle = (angle: number): number => {
  const turns = Math.round(angle / (2 * Math.PI))
  return angle - turns * 2 * Math.PI
}
