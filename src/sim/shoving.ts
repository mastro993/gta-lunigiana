/**
 * How touching bodies push each other apart without passing through the walls on their level: the
 * working copies `Contacts` (systems/contacts.ts) makes of the vehicles, the people and the animals.
 *
 * @module shoving
 */
import { Vec2 } from "@typeonce/ritmo-math"

import { moveCar, walkBy, wallsAlong } from "./body.ts"
import { type Breach, type Break, breakThrough, type Made, passing } from "./breaches.ts"
import type { Pitched } from "./one-level.ts"
import type { VehicleModel } from "./vehicles.ts"

/** The deepest overlap between two circle sets: penetration, unit normal from `b` to `a`, and the contact point (px, py) on `b`'s surface. */
export const deepest = (
  as: ReadonlyArray<Vec2.Vec2>,
  ra: number,
  bs: ReadonlyArray<Vec2.Vec2>,
  rb: number,
) => {
  let depth = 0,
    nx = 0,
    ny = 0,
    px = 0,
    py = 0
  for (const a of as)
    for (const b of bs) {
      const dx = a.x - b.x,
        dy = a.y - b.y
      const d = Math.sqrt(dx * dx + dy * dy)
      const pen = ra + rb - d
      if (pen <= depth) continue
      depth = pen
      nx = d > 1e-9 ? dx / d : 1
      ny = d > 1e-9 ? dy / d : 0
      px = b.x + nx * rb
      py = b.y + ny * rb
    }
  return { depth, nx, ny, px, py }
}

/** A body's working copy for this step (written back once, if `moved`). */
interface Mover {
  x: number
  y: number
  vx: number
  vy: number
  moved: boolean
}
/** A vehicle: its circles' radius, on its pitched level (the ground under its middle the drive walls it meets are read from). */
export interface Car extends Mover, Omit<Pitched, "x" | "y"> {
  readonly model: VehicleModel
  /** Tonnes, as Impact carries it. */
  readonly mass: number
  readonly r: number
}
/** A person or an animal: one circle. */
export interface Body extends Mover {
  /** On the ground: knocked down or dead. */
  down: boolean
  readonly hit: "person" | "animal"
  readonly r: number
  /** Tonnes. */
  readonly mass: number
  /** The impact speed (m/s) that kills it half the time; undefined: no vehicle kills it (the player). */
  readonly half: number | undefined
  /** Meets a car like another vehicle (a cow): shoved by mass share, knocked down only by a hit twice KNOCK_SPEED. */
  readonly heavy: boolean
  /** Its party (the leader's entity id, or its own): a parent and child, or a dog on its lead, walk touching. */
  readonly party: number
  /** The ground it stands on, m a.s.l.: its `Footing`, which the walk walls it meets and what it touches read. */
  readonly ground: number
}

/** Moves `body` `by` metres along (nx, ny), as far as `move` lets it go; returns how far it got. */
const shove = (
  body: Mover,
  nx: number,
  ny: number,
  by: number,
  move: (delta: Vec2.Vec2) => Vec2.Vec2,
): number => {
  const position = move({ x: nx * by, y: ny * by })
  const got = (position.x - body.x) * nx + (position.y - body.y) * ny
  body.x = position.x
  body.y = position.y
  body.moved = true
  return got
}

/** Shoves a car without passing through (or deeper into) the drive walls on its level. */
export const shoveCar = (
  car: Car,
  nx: number,
  ny: number,
  by: number,
  breaches: ReadonlyArray<Breach>,
): number =>
  shove(
    car,
    nx,
    ny,
    by,
    (delta) =>
      moveCar(
        car.model,
        car,
        car.angle,
        delta,
        wallsAlong("drive", car.x, car.y, delta.x, delta.y, car.reach + 0.5, car.ground, breaches),
      )?.position ?? car,
  )
/** Shoves a person or an animal without passing through the walk walls on its level. */
export const shoveBody = (
  body: Body,
  nx: number,
  ny: number,
  by: number,
  breaches: ReadonlyArray<Breach>,
): number =>
  shove(body, nx, ny, by, (delta) => walkBy(body, delta, body.r, body.ground, breaches).position)
/** A standing body stops walking into what pushed it along (nx, ny), so a walker can tell it is blocked. */
export const stopInto = (body: Body, nx: number, ny: number) => {
  const into = body.vx * nx + body.vy * ny
  if (body.down || into >= 0) return
  body.vx -= into * nx
  body.vy -= into * ny
}

/** What `car` breaks behind `body`, which it pushes `by` metres along (nx, ny) against a wall: a fence or a hedge, at the car's speed and its width (`breakThrough`). */
export const breakBehind = (
  body: Body,
  car: Car,
  nx: number,
  ny: number,
  by: number,
  breaches: ReadonlyArray<Made>,
  step: number,
): Break | undefined => {
  const delta = { x: nx * by, y: ny * by }
  return breakThrough(
    wallsAlong("drive", body.x, body.y, delta.x, delta.y, car.r + 0.5, body.ground, breaches),
    body,
    [Vec2.zero],
    car.r,
    car.mass * 1000,
    { x: car.vx, y: car.vy },
    delta,
    passing(breaches, step),
  )
}
