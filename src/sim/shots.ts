/**
 * A bullet's way (ADR 0019): it lands the step it is fired, along a straight line from the muzzle
 * toward the crosshair, its height running on from the one to the other, and ends at the first thing
 * that stops it or at the gun's range. Houses up to their walls' height, the ground, a bridge's parapet,
 * a tunnel's wall, tree trunks, trains, people and animals stop every bullet, garden walls and vehicles
 * all but a heavy gun's, which goes through two of them; hedges, fences and guard rails stop none. Pure functions of the map and the bodies round the shooter.
 *
 * @module shots
 */
import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { wallsAlong } from "./body.ts"
import type { Breach } from "./breaches.ts"
import { segmentDistance } from "./collide.ts"
import { atGrade, groundZ } from "./map/ground.ts"
import { type Segment, type Wall, WALL, wallsNear } from "./map/index.ts"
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
 * Where a bullet ended, m (z a.s.l.), and what stopped it there, none at its range: a body by its entity id `who` and how far on it
 * would leave it `through` the other side, a wall with the angle it `faces`, toward the shooter. `passed` are the garden walls
 * and vehicles it went through on the way, each as a ray that ended there.
 */
export interface Ray {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly met?: Met
  readonly who?: number
  readonly through?: number
  readonly faces?: number
  readonly passed?: ReadonlyArray<Omit<Ray, "passed">>
}

/** What flies straight from `MUZZLE` over (x, y, z): the way it goes (rad), how it climbs (m a metre), and how far. */
export interface Flying {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly angle: number
  readonly climb: number
  readonly range: number
}

/** A bullet as it leaves the muzzle, from the shooter's place and the ground they stand on. */
export interface Bullet extends Flying {
  /** Where it is aimed: a vehicle the crosshair is on never counts as cover. */
  readonly aim: Vec2.Vec2
  /** How many garden walls and vehicles it goes through (`GUN_CLASSES`). */
  readonly pierces: number
  /** How far it has already flown, m: what lies wholly behind that is passed (a rocket's stretch of this step). */
  readonly from?: number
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

/** How far `p` is from the line `s` lies on, m. */
const lineDistance = (s: Segment, p: Vec2.Vec2): number => {
  const ex = s.bx - s.ax,
    ey = s.by - s.ay
  return Math.abs(ex * (p.y - s.ay) - ey * (p.x - s.ax)) / Ops.hypot(ex, ey)
}

/** From where to where along the way from `p` by the unit vector `u` it lies within `r` m of the axis `s`, m; undefined when it never does, ahead. */
const throughBody = (
  p: Vec2.Vec2,
  u: Vec2.Vec2,
  s: Segment,
  r: number,
): readonly [number, number] | undefined => {
  const met: Array<number> = segmentDistance(s, p.x, p.y) <= r ? [0] : []
  for (const [cx, cy] of [
    [s.ax, s.ay],
    [s.bx, s.by],
  ] as const) {
    const wx = p.x - cx,
      wy = p.y - cy,
      b = wx * u.x + wy * u.y,
      disc = b * b - (wx * wx + wy * wy - r * r)
    if (disc >= 0) met.push(...[-b - Math.sqrt(disc), -b + Math.sqrt(disc)].filter((d) => d >= 0))
  }
  const ex = s.bx - s.ax,
    ey = s.by - s.ay,
    l = Ops.hypot(ex, ey)
  if (l > 0)
    for (const side of [-r / l, r / l]) {
      const [ox, oy] = [-ey * side, ex * side]
      const d = crossing(p, u, { ax: s.ax + ox, ay: s.ay + oy, bx: s.bx + ox, by: s.by + oy })
      if (d !== undefined) met.push(d)
    }
  return met.length === 0 ? undefined : [Math.min(...met), Math.max(...met)]
}

/**
 * Whether `wall`, met at (x, y) over ground at `ground` by a bullet at height `z`, stops it. A wall with a level stops what goes
 * by on it; of the rest a house, a trunk and a wall stop it up to their tops, a garden wall even the
 * bullet that would pass over it, on one level, as from above it would look like a hit.
 */
const stops = (wall: Wall, x: number, y: number, ground: number, z: number): boolean => {
  const over = z - MUZZLE
  if ((wall.flags & (WALL.fence | WALL.hedge)) !== 0) return false
  if (wall.level !== undefined) return Math.abs(over - wall.level) < ONE_LEVEL
  if ((wall.flags & WALL.low) !== 0) return Math.abs(over - ground) < ONE_LEVEL
  // Walkers pass it: a guard rail, or the edge of a slope, which the ground itself stops.
  if (wall.flags !== 0 && (wall.flags & WALL.walk) === 0) return false
  // A wall the list names nothing for: a house's, a trunk's (no flags) or a town's.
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

/** How high over the sea `bullet` is `d` m on its way, m. */
const heightOn = (bullet: Flying, d: number): number => bullet.z + MUZZLE + bullet.climb * d

/**
 * How far `bullet` flies over the ground, m, none when it reaches its range, and the ground each metre of its way: on the level
 * nearest the last one's, as a foot finds it, a deck's, a tunnel's floor, else the hill.
 */
export const overGround = (
  bullet: Flying,
): { readonly grounds: ReadonlyArray<number>; readonly ends?: number } => {
  const { range } = bullet,
    u = { x: Ops.cos(bullet.angle), y: Ops.sin(bullet.angle) },
    grounds = [bullet.z]
  for (let d = 1; d <= Math.ceil(range); d++) {
    const at = Math.min(d, range),
      before = grounds[d - 1]!,
      ground = groundZ(bullet.x + u.x * at, bullet.y + u.y * at, before, true)
    grounds.push(ground)
    const clear = heightOn(bullet, at) - ground
    if (clear > 0) continue
    const cleared = heightOn(bullet, d - 1) - before
    return { grounds, ends: d - 1 + ((at - d + 1) * cleared) / (cleared - clear) }
  }
  return { grounds }
}

/** Garden walls crossed nearer than this along the way are one: the joint of two of its pieces, m. */
const JOINT = 0.05

/**
 * The walls that stop `bullet` within `reach` m over `grounds`, nearest first, how far on each is and the angle it `faces`, and
 * whether it is a `garden` wall, which a heavy bullet goes through; a garden wall within `cover` m of the shooter stops none.
 */
const wallsOn = (
  bullet: Flying,
  reach: number,
  grounds: ReadonlyArray<number>,
  breaches: ReadonlyArray<Breach>,
  cover: number,
): ReadonlyArray<{ readonly d: number; readonly faces: number; readonly garden: boolean }> => {
  const u = { x: Ops.cos(bullet.angle), y: Ops.sin(bullet.angle) }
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
  // Who stands within `cover` m of a garden wall fires over all of it that runs on the same way: it is a chain of pieces.
  const covered =
    cover > 0 &&
    walls.some(({ wall }) => (wall.flags & WALL.low) !== 0) &&
    wallsNear("drive", bullet.x - cover, bullet.y - cover, bullet.x + cover, bullet.y + cover).some(
      (wall) => (wall.flags & WALL.low) !== 0 && segmentDistance(wall, bullet.x, bullet.y) <= cover,
    )
  const found: Array<{ d: number; faces: number; garden: boolean }> = []
  for (const { wall, d } of walls) {
    const garden = (wall.flags & WALL.low) !== 0
    if (covered && garden && lineDistance(wall, bullet) <= cover) continue
    const before = found.at(-1)
    if (garden && before?.garden === true && d - before.d < JOINT) continue
    if (
      !stops(
        wall,
        bullet.x + u.x * d,
        bullet.y + u.y * d,
        grounds[Math.floor(d)]!,
        heightOn(bullet, d),
      )
    )
      continue
    const facing = Ops.atan2(wall.bx - wall.ax, wall.ay - wall.by),
      toward = Ops.cos(facing) * u.x + Ops.sin(facing) * u.y < 0
    found.push({ d, faces: toward ? facing : facing + Math.PI, garden })
  }
  return found
}

/** A point of a house's, a garden's or a town's wall, m (z a.s.l.), the angle the wall `faces` there and its `top`, m a.s.l. */
export interface WallPoint extends Required<Pick<Ray, "x" | "y" | "z" | "faces">> {
  readonly top: number
}

/**
 * Where what flies off someone `way`, such as their blood, lands on a wall; undefined when it meets none, or one it would not show
 * on: a round trunk, or a parapet or a tunnel's side, whose drawn shape the map does not tell. A garden wall close by is no cover
 * here: it catches what flies at it.
 */
export const wallBehind = (way: Flying, breaches: ReadonlyArray<Breach>): WallPoint | undefined => {
  const { grounds, ends } = overGround(way),
    [wall] = wallsOn(way, ends ?? way.range, grounds, breaches, 0)
  if (wall === undefined) return undefined
  const x = way.x + Ops.cos(way.angle) * wall.d,
    y = way.y + Ops.sin(way.angle) * wall.d,
    struck = struckAt(x, y),
    top =
      struck.kind === "building"
        ? struck.building.z0 + struck.building.h
        : struck.kind === "barrier" &&
            (struck.barrier.kind === "wall" || struck.barrier.kind === "city_wall")
          ? atGrade(x, y) + (struck.barrier.height ?? ENCLOSURE_HEIGHTS.wall)
          : undefined
  return top === undefined ? undefined : { x, y, z: heightOn(way, wall.d), faces: wall.faces, top }
}

/** Where `bullet` ends among `bodies`, through the `breaches` in the map's fences. */
export const flight = (
  bullet: Bullet,
  bodies: ReadonlyArray<Hittable>,
  breaches: ReadonlyArray<Breach>,
): Ray => {
  const { range, climb, from = 0 } = bullet,
    u = { x: Ops.cos(bullet.angle), y: Ops.sin(bullet.angle) },
    heightAt = (d: number) => heightOn(bullet, d)
  const end = (d: number, met?: Omit<Ray, "x" | "y" | "z" | "passed">): Ray => ({
    x: bullet.x + u.x * d,
    y: bullet.y + u.y * d,
    z: heightAt(d),
    ...met,
  })

  const { grounds, ends } = overGround(bullet)
  const reach = ends ?? range
  /** What the bullet meets on its way, and how far on: garden walls and vehicles it may go through. */
  const met: Array<{
    readonly ray: Omit<Ray, "passed">
    readonly d: number
    readonly thin: boolean
  }> = wallsOn(bullet, reach, grounds, breaches, COVER)
    .filter(({ d }) => d >= from)
    .map(({ d, faces, garden }) => ({
      ray: end(d, { met: "wall", faces }),
      d,
      thin: garden,
    }))

  for (const body of bodies) {
    const through = throughBody(bullet, u, body.axis, body.r)
    if (through === undefined || through[1] < from) continue
    const top = body.z + body.height,
      [entry, out] = through,
      // One that has come to stand over a rocket's stretch is met where the stretch begins.
      into = Math.max(entry, from)
    if (Math.min(heightAt(into), heightAt(out)) > top) continue
    // Fired down at it, a bullet may come in over its top and go through that.
    const d = heightAt(into) > top ? (top - bullet.z - MUZZLE) / climb : into
    if (d >= reach || heightAt(d) - MUZZLE < body.z - ONE_LEVEL) continue
    const covers =
      body.kind === "vehicle" &&
      body.still &&
      segmentDistance(body.axis, bullet.x, bullet.y) - body.r <= COVER &&
      segmentDistance(body.axis, bullet.aim.x, bullet.aim.y) > body.r
    if (covers) continue
    met.push({
      ray: end(d, { met: body.kind, who: body.id, through: out - d }),
      d,
      thin: body.kind === "vehicle",
    })
  }
  const passed: Array<Omit<Ray, "passed">> = []
  const after = (ray: Ray): Ray => (passed.length === 0 ? ray : { ...ray, passed })
  for (const { ray, thin } of met.sort((a, b) => a.d - b.d)) {
    if (!thin || passed.length === bullet.pierces) return after(ray)
    passed.push(ray)
  }
  return after(ends === undefined ? end(range) : end(ends, { met: "ground" }))
}
