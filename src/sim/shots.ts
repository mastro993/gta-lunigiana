/**
 * A bullet's way (ADR 0019): it lands the step it is fired, along a straight line from the muzzle
 * toward the crosshair, its height running on from the one to the other, and ends at the first thing
 * that stops it or at the gun's range. Houses up to their walls' height, the ground, a bridge's parapet,
 * a tunnel's wall, tree trunks and trains stop every bullet, garden walls and vehicles a pistol's;
 * hedges, fences and guard rails stop none. Pure functions of the map and the bodies round the shooter.
 *
 * @module shots
 */
import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { wallsAlong } from "./body.ts"
import type { Breach } from "./breaches.ts"
import { segmentDistance } from "./collide.ts"
import { groundZ } from "./map/ground.ts"
import { type Segment, type Wall, WALL } from "./map/index.ts"
import { ENCLOSURE_HEIGHTS, heightOf, ONE_LEVEL } from "./map/kinds.ts"
import { struckAt } from "./map/struck.ts"

/** How high over the shooter's feet a gun's muzzle is, m. */
export const MUZZLE = 1.4
/** Someone within this of a garden wall or a standing vehicle fires over it, m. */
const COVER = 1

/** What a bullet may hit: whose, its axis and the radius round it (a person's a point), the ground it stands on, its height (m) and whether it stands still. */
export interface Hittable {
  readonly id: number
  readonly kind: "person" | "animal" | "vehicle" | "train"
  readonly axis: Segment
  readonly r: number
  readonly z: number
  readonly height: number
  readonly still: boolean
}

/** What a bullet met: a wall (of a house, a garden, a parapet, a tunnel) or a trunk, the ground, or a body. */
type Met = "wall" | "ground" | Hittable["kind"]

/**
 * Where a bullet ended, m (z a.s.l.), and what stopped it there, none at its range: a body by its entity id `who`, a wall with
 * the angle it `faces`, toward the shooter.
 */
export interface Ray {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly met?: Met
  readonly who?: number
  readonly faces?: number
}

/** A bullet as it leaves the muzzle: the shooter's place and the ground they stand on, the way it goes (rad), how it climbs (m a metre), and how far. */
export interface Bullet {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly angle: number
  readonly climb: number
  readonly range: number
  /** Where it is aimed: a vehicle the crosshair is on never counts as cover. */
  readonly aim: Vec2.Vec2
}

/** How far along the way from `p` by the unit vector `u` it crosses `s`, m; undefined when it does not, ahead. */
const crossing = (p: Vec2.Vec2, u: Vec2.Vec2, s: Segment): number | undefined => {
  const ex = s.bx - s.ax,
    ey = s.by - s.ay,
    det = u.x * ey - u.y * ex
  if (Math.abs(det) < 1e-9) return undefined
  const wx = s.ax - p.x,
    wy = s.ay - p.y,
    along = (wx * ey - wy * ex) / det,
    share = (wx * u.y - wy * u.x) / det
  return along >= 0 && share >= 0 && share <= 1 ? along : undefined
}

/** How far along the way from `p` by the unit vector `u` it comes within `r` m of the axis `s`, m; undefined when it never does, ahead. */
const meetsBody = (p: Vec2.Vec2, u: Vec2.Vec2, s: Segment, r: number): number | undefined => {
  if (segmentDistance(s, p.x, p.y) <= r) return 0
  let first = Infinity
  for (const [cx, cy] of [
    [s.ax, s.ay],
    [s.bx, s.by],
  ] as const) {
    const wx = p.x - cx,
      wy = p.y - cy,
      b = wx * u.x + wy * u.y,
      disc = b * b - (wx * wx + wy * wy - r * r)
    if (disc >= 0 && -b - Math.sqrt(disc) >= 0) first = Math.min(first, -b - Math.sqrt(disc))
  }
  const ex = s.bx - s.ax,
    ey = s.by - s.ay,
    l = Ops.hypot(ex, ey)
  if (l > 0)
    for (const side of [-r / l, r / l]) {
      const [ox, oy] = [-ey * side, ex * side]
      const edge = { ax: s.ax + ox, ay: s.ay + oy, bx: s.bx + ox, by: s.by + oy }
      first = Math.min(first, crossing(p, u, edge) ?? Infinity)
    }
  return first === Infinity ? undefined : first
}

/**
 * Whether `wall`, met at (x, y) over ground at `ground` by a bullet at height `z`, stops it. A wall with a level stops what goes
 * by on it; of the rest a house, a trunk and a wall stop it up to their tops, a garden wall even the
 * bullet that would pass over it, on one level, as from above it would look like a hit.
 */
const stops = (wall: Wall, x: number, y: number, ground: number, z: number): boolean => {
  const over = z - MUZZLE
  if (wall.level !== undefined) return Math.abs(over - wall.level) < ONE_LEVEL
  if ((wall.flags & (WALL.fence | WALL.hedge)) !== 0) return false
  if ((wall.flags & WALL.low) !== 0) return Math.abs(over - ground) < ONE_LEVEL
  // A wall the list names nothing for: a house's, a trunk's, a town's, or the edge of a slope, which the ground itself stops.
  const struck = struckAt(x, y)
  switch (struck.kind) {
    case "building":
      return z < struck.building.z0 + struck.building.h
    case "tree":
      return z < ground + heightOf(struck.size)
    case "barrier":
      return (
        (struck.barrier.kind === "wall" || struck.barrier.kind === "city_wall") &&
        z < ground + Math.max(struck.barrier.height ?? ENCLOSURE_HEIGHTS.wall, ONE_LEVEL)
      )
    case "bank":
      return false
  }
}

/** Where `bullet` ends among `bodies`, through the `breaches` in the map's fences. */
export const flight = (
  bullet: Bullet,
  bodies: ReadonlyArray<Hittable>,
  breaches: ReadonlyArray<Breach>,
): Ray => {
  const { range, climb } = bullet,
    u = { x: Ops.cos(bullet.angle), y: Ops.sin(bullet.angle) },
    heightAt = (d: number) => bullet.z + MUZZLE + climb * d
  const end = (d: number, met?: Omit<Ray, "x" | "y" | "z">): Ray => ({
    x: bullet.x + u.x * d,
    y: bullet.y + u.y * d,
    z: heightAt(d),
    ...met,
  })

  // The ground a metre at a time, each on the level nearest the last, as a foot finds it: a deck's, a tunnel's floor, else the hill.
  const grounds = [bullet.z]
  let reach = range,
    ray = end(range)
  for (let d = 1; d <= Math.ceil(range); d++) {
    const at = Math.min(d, range),
      before = grounds[d - 1]!,
      ground = groundZ(bullet.x + u.x * at, bullet.y + u.y * at, before, true)
    grounds.push(ground)
    const clear = heightAt(at) - ground
    if (clear > 0) continue
    const cleared = heightAt(d - 1) - before
    reach = d - 1 + ((at - d + 1) * cleared) / (cleared - clear)
    ray = end(reach, { met: "ground" })
    break
  }

  const walls = wallsAlong(
    "drive",
    bullet.x,
    bullet.y,
    u.x * reach,
    u.y * reach,
    0,
    undefined,
    breaches,
  )
    .flatMap((wall) => {
      const d = crossing(bullet, u, wall)
      // A copy: `struckAt` asks for the walls again, which reuses these.
      return d === undefined || d >= reach ? [] : [{ wall: { ...wall }, d }]
    })
    .sort((a, b) => a.d - b.d)
  for (const { wall, d } of walls) {
    const low = (wall.flags & WALL.low) !== 0
    if (low && segmentDistance(wall, bullet.x, bullet.y) <= COVER) continue
    if (!stops(wall, bullet.x + u.x * d, bullet.y + u.y * d, grounds[Math.floor(d)]!, heightAt(d)))
      continue
    reach = d
    const facing = Ops.atan2(wall.bx - wall.ax, wall.ay - wall.by),
      toward = Ops.cos(facing) * u.x + Ops.sin(facing) * u.y < 0
    ray = end(d, { met: "wall", faces: toward ? facing : facing + Math.PI })
    break
  }

  for (const body of bodies) {
    const d = meetsBody(bullet, u, body.axis, body.r)
    if (d === undefined || d >= reach) continue
    const z = heightAt(d)
    if (z > body.z + body.height || z - MUZZLE < body.z - ONE_LEVEL) continue
    const covers =
      body.kind === "vehicle" &&
      body.still &&
      segmentDistance(body.axis, bullet.x, bullet.y) - body.r <= COVER &&
      segmentDistance(body.axis, bullet.aim.x, bullet.aim.y) > body.r
    if (covers) continue
    reach = d
    ray = end(d, { met: body.kind, who: body.id })
  }
  return ray
}
