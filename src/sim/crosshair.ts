/**
 * Where a gun in hand points: what stands under the pointer as the camera draws it, or what a stick
 * leans toward, never farther than the gun's range. The host sends a point on the ground at the
 * player's own level (`Aim`); the picture looks down on the world at 30°, so what it shows there
 * may stand nearer and higher, a body or a slope, or farther and lower.
 *
 * @module crosshair
 */
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { crossesAny, wrapAngle } from "./body.ts"
import type { Breach } from "./breaches.ts"
import { segmentDistance, segT } from "./collide.ts"
import type { Aim } from "./controls.ts"
import { groundZ } from "./map/ground.ts"
import type { PoseValue } from "./schema.ts"
import { type Hittable, MUZZLE, overGround } from "./shots.ts"
import { inSight } from "./systems/senses.ts"
import { axesAt, ELEVATION } from "./view.ts"

/** Help on a stick, never with a pointer: the nearest person within this of the way it leans is aimed at, rad. */
const HELP = (4 * Math.PI) / 180
/** The crosshair never comes nearer the player than this, m: under their own feet there is no way to fire. */
const NEAREST = 1
/** Where on a body a bullet is aimed, as a share of its height. */
const MIDDLE = 0.6
/** How far up the screen a metre of height draws a point, as metres of ground. */
const RISE = 1 / Ops.tan(ELEVATION)
/** How high over or under the player's level the pointer finds the ground, m, and the step it looks by, m of height. */
const LEVELS = { reach: 30, step: 0.5 } as const

/** The ground shown in the player's place lies farther than this from them when a hill hides them, m. */
const HIDDEN = 2
/** The ground shown under the pointer hides a body that stands more than this behind it, past the body's own radius, m. */
const IN_FRONT = 1

/** Where the crosshair is: its place, how high a bullet passes there (m a.s.l.), the ground under it, and whether a person stands in it, in sight of who aims. */
export interface Crosshair {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly ground: number
  readonly person: boolean
}

/** The shortest way between two segments, m. */
const between = (a: readonly [Vec2.Vec2, Vec2.Vec2], b: readonly [Vec2.Vec2, Vec2.Vec2]) => {
  const line = ([p, q]: typeof a) => ({ ax: p.x, ay: p.y, bx: q.x, by: q.y })
  return crossesAny([line(b)], ...a)
    ? 0
    : Math.min(
        ...a.map((p) => segmentDistance(line(b), p.x, p.y)),
        ...b.map((p) => segmentDistance(line(a), p.x, p.y)),
      )
}

/**
 * Where the ground is that the picture shows at `at`, a point at the level `z`: along the line of sight
 * through it, from over the camera's side down to the first ground under it, on the level nearest the player's.
 */
const drawnAt = (at: Vec2.Vec2, z: number, up: Vec2.Vec2): Vec2.Vec2 => {
  const on = (h: number) => Vec2.subtract(at, Vec2.scale(up, h * RISE)),
    over = (h: number) => {
      const p = on(h)
      return z + h - groundZ(p.x, p.y, z, true)
    }
  let above: number = LEVELS.reach
  // A mountain nearer the camera yet: far past any range, only the way to it counts.
  if (over(above) <= 0) return on(above)
  for (let h = above - LEVELS.step; h >= -LEVELS.reach; h -= LEVELS.step) {
    if (over(h) > 0) {
      above = h
      continue
    }
    let below = h
    for (let k = 0; k < 6; k++) {
      const middle = (above + below) / 2
      if (over(middle) > 0) above = middle
      else below = middle
    }
    return on(below)
  }
  return at
}

/** Whether someone at `me`, standing at `z`, sees `at` and could send a bullet there: past walls, and over the ground and the deck they stand on. */
const inReach = (
  me: Vec2.Vec2,
  z: number,
  at: Crosshair,
  breaches: ReadonlyArray<Breach>,
): boolean => {
  const range = Vec2.distance(at, me),
    angle = Ops.atan2(at.y - me.y, at.x - me.x),
    climb = (at.z - z - MUZZLE) / Math.max(range, 1e-6)
  return (
    inSight(me, at, z, breaches) &&
    overGround({ x: me.x, y: me.y, z, angle, climb, range }).ends === undefined
  )
}

/**
 * Where the gun of someone at `me`, standing at `z`, points with a `range` among `bodies` (without their own): whichever is drawn
 * under the pointer, nearest the camera, a body or the ground, or what is at their level while a hill hides them; or on a stick the
 * first person in line, else full range the way it leans, or the way they face with it at rest.
 */
export const crosshairAt = (
  me: PoseValue,
  z: number,
  aim: Aim,
  range: number,
  bodies: ReadonlyArray<Hittable>,
  breaches: ReadonlyArray<Breach>,
): Crosshair => {
  const on = (body: Hittable, { x, y }: Vec2.Vec2): Crosshair => ({
    x,
    y,
    z: body.z + body.height * MIDDLE,
    ground: body.z,
    person: body.kind === "person",
  })
  /** Level with the ground there, a muzzle's height over it. */
  const over = ({ x, y }: Vec2.Vec2): Crosshair => {
    const ground = groundZ(x, y, z, true)
    return { x, y, z: ground + MUZZLE, ground, person: false }
  }
  const along = (angle: number, d: number) => ({
    x: me.x + Ops.cos(angle) * d,
    y: me.y + Ops.sin(angle) * d,
  })

  if (aim.by === "stick") {
    const angle = aim.x === 0 && aim.y === 0 ? me.angle : Ops.atan2(aim.y, aim.x)
    let nearest = range,
      target: Crosshair | undefined
    for (const body of bodies) {
      if (body.kind !== "person") continue
      const at = { x: body.axis.ax, y: body.axis.ay },
        d = Vec2.distance(at, me)
      if (
        d <= nearest &&
        Math.abs(wrapAngle(Ops.atan2(at.y - me.y, at.x - me.x) - angle)) <= HELP &&
        inReach(me, z, on(body, at), breaches)
      )
        [nearest, target] = [d, on(body, at)]
    }
    return target ?? over(along(angle, range))
  }

  const { up } = axesAt(aim.yaw),
    pointer = { x: me.x + aim.x, y: me.y + aim.y },
    // With a hill between the camera and the player the see-through cut, or the earth section in a tunnel, shows the ground round them, which is at their level.
    hidden = Vec2.distance(drawnAt(me, z, up), me) > HIDDEN,
    shown = hidden ? pointer : drawnAt(pointer, z, up)
  let under: Crosshair | undefined
  for (const body of bodies) {
    const { ax, ay, bx, by } = body.axis,
      line = (h: number) => Vec2.subtract(pointer, Vec2.scale(up, (body.z + h - z) * RISE)),
      drawn = [line(0), line(body.height)] as const
    if (
      between(drawn, [
        { x: ax, y: ay },
        { x: bx, y: by },
      ]) > body.r
    )
      continue
    // On a long body, its axis's point nearest what the pointer is on.
    const middle = line(body.height / 2),
      t = segT(middle.x, middle.y, ax, ay, bx, by),
      at = { x: ax + (bx - ax) * t, y: ay + (by - ay) * t }
    if (Vec2.distance(at, me) > range) continue
    // A rise of the ground, or the deck the player stands on, is drawn over it.
    if (!hidden && Vec2.dot(Vec2.subtract(at, shown), up) > body.r + IN_FRONT) continue
    // The one nearest the camera hides the others: the least up the screen.
    if (under === undefined || Vec2.dot(at, up) < Vec2.dot(under, up)) under = on(body, at)
  }
  // Red tells of a person a bullet can reach: behind a house it would give them away.
  if (under !== undefined)
    return { ...under, person: under.person && inReach(me, z, under, breaches) }
  const d = Vec2.distance(shown, me)
  return d >= NEAREST && d <= range
    ? over(shown)
    : over(
        along(
          d < 1e-6 ? me.angle : Ops.atan2(shown.y - me.y, shown.x - me.x),
          Math.max(NEAREST, Math.min(range, d)),
        ),
      )
}
