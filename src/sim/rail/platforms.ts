/**
 * Where a station's passengers wait and where they go (./passengers.ts moves them): how many wait for a line's train at an hour, a
 * spot behind the yellow line on a platform people wait on (never a rail-level walkway), the doors of a train standing there, and
 * the way off the platform to the street, worked out the first time a station is asked and kept, as no map file holds it.
 *
 * @module rail/platforms
 */
import { Ops, type Random, type Vec2 } from "@typeonce/ritmo-math"

import { crossesAny, standClear, wallsAlong } from "../body.ts"
import { inRings } from "../collide.ts"
import { walkIndex } from "../edges.ts"
import { footZ } from "../map/ground.ts"
import { MAP } from "../map/index.ts"
import { onOneLevel } from "../one-level.ts"
import { indoors } from "../population/farms.ts"
import { outShare, type Sky } from "../population/outings.ts"
import type { When } from "../population/traffic-demand.ts"
import { alongLane, laneOf, lanePoint, roadOf, walkSide } from "../route.ts"
import type { PoseValue, TrainMotionValue } from "../schema.ts"
import { DOOR_GAP, PERSON_RADIUS } from "../tuning.ts"
import { ownSide } from "./bodies.ts"
import { LINES, linesNear, pointAt } from "./lines.ts"
import { TRAINS, trainLength, type TrainModel } from "./models.ts"

/**
 * Passengers wait this far off their line's centreline, m: behind the yellow line (0.45–0.65 m in from an edge 1.63–1.81 m off
 * the track), and beyond the 2.54 m at which a train passing at line speed would startle them (its half-width, a person's radius
 * and `DANGER.close`).
 */
export const WAIT_OFF = [2.8, 5] as const
/** ...and within this of their station's middle along the line, m: about the doors of the train stopped there, 16 m either side. */
const WAIT_SPREAD = 22
/** So a passenger waits within this of its station's middle, m. */
export const WAIT_REACH = Ops.hypot(WAIT_SPREAD, WAIT_OFF[1])
/**
 * At the busiest hour one passenger waits for a line's train per this much of its station's length, m, and at most `WAIT_MOST`:
 * estimates for a single regional train calling at a valley halt (Luni's 46 m halt 2, Monzone's 104 m station 3, a long one 4).
 */
const WAIT_SPACING = 30
const WAIT_MOST = 4
/** Spots tried for a passenger before giving up on it until the next try. */
const TRIES = 4

/**
 * How many passengers wait for the line's train at station `index` `when` under `sky`, and get off it there: by its length, the
 * hour and the rain and thunderstorm that keep people in (`outShare`).
 */
export const waitingAt = (index: number, when: When, sky: Sky): number => {
  const { s0, s1 } = MAP.railway.stations[index]!
  return exitOf(index) === undefined
    ? 0
    : Math.round(Math.min(WAIT_MOST, (s1 - s0) / WAIT_SPACING) * outShare(when, sky))
}

/** Per station, the platforms of its name people wait on (no walkway), filled in on first use. */
const platformsOf: Array<ReadonlyArray<number>> = []
const waitedOn = (index: number): ReadonlyArray<number> =>
  (platformsOf[index] ??= MAP.railway.platforms.flatMap((p, i) =>
    p.walkway !== true && p.name === MAP.railway.stations[index]!.name ? [i] : [],
  ))

/** Whether (x, y) lies on a platform of station `index` that people wait on. */
export const onPlatform = (index: number, x: number, y: number): boolean =>
  waitedOn(index).some((p) => inRings(MAP.derived.platforms[p]!, x, y))

/** The middle of station `index` on its line. */
export const middleOf = (index: number): Vec2.Vec2 => {
  const { line, s0, s1 } = MAP.railway.stations[index]!,
    at = pointAt(LINES[line]!, (s0 + s1) / 2)
  return { x: at.x, y: at.y }
}

/** The point of station `index`'s line at s, `off` m out on the station's side, with the line's heading and rail head there. */
const outFrom = (index: number, s: number, off: number) => {
  const station = MAP.railway.stations[index]!,
    at = pointAt(LINES[station.line]!, s)
  // The right of +s, as a station's side counts it.
  const nx = Ops.sin(at.angle) * station.side,
    ny = -Ops.cos(at.angle) * station.side
  return { x: at.x + nx * off, y: at.y + ny * off, z: at.z, nx, ny }
}

/** A place on a platform: where someone stands, facing the track, and the platform's top there (their footing), m a.s.l. */
export interface Spot {
  readonly pose: PoseValue
  readonly z: number
}

/**
 * Where a passenger of station `index` may wait at s, `off` m out from its line, facing the track: on a platform of the station
 * people wait on, on the rail's level, out of the houses and clear of walk walls, and no nearer any line's track than
 * `WAIT_OFF`; undefined where none is.
 */
export const spotAt = (index: number, s: number, off: number): Spot | undefined => {
  const { x, y, z, nx, ny } = outFrom(index, s, off)
  if (!onPlatform(index, x, y) || linesNear(x, y, WAIT_OFF[0]).length > 0) return undefined
  const ground = footZ(x, y, z)
  if (!onOneLevel(ground, z) || indoors(x, y) || !standClear({ x, y }, ground)) return undefined
  return { pose: { x, y, angle: Ops.atan2(-ny, -nx) }, z: ground }
}

/**
 * A spot for a passenger of station `index` to wait at, drawn about its middle (`WAIT_SPREAD`) where `free` lets it, `TRIES`
 * tries; undefined when none fits.
 */
export const waitSpot = (
  random: Random.Random,
  index: number,
  free: (spot: Spot) => boolean,
): Spot | undefined => {
  const { s0, s1 } = MAP.railway.stations[index]!,
    mid = (s0 + s1) / 2
  for (let k = 0; k < TRIES; k++) {
    const s = Math.max(s0, Math.min(s1, mid + random.range(-WAIT_SPREAD, WAIT_SPREAD)))
    const spot = spotAt(index, s, random.range(...WAIT_OFF))
    if (spot !== undefined && free(spot)) return spot
  }
  return undefined
}

/** The point of station `index`'s line beside (x, y), which someone waiting there faces. */
export const trackBeside = (index: number, x: number, y: number): Vec2.Vec2 => {
  const { line } = MAP.railway.stations[index]!,
    near = linesNear(x, y, 2 * WAIT_OFF[1]).find((p) => p.line === line)
  if (near === undefined) return { x, y }
  const at = pointAt(LINES[line]!, near.s)
  return { x: at.x, y: at.y }
}

/** Where someone at (x, y) on station `index`'s platform stands `off` m out from its track: (x, y) itself when it is already. */
export const behindLine = (index: number, x: number, y: number, off: number): Vec2.Vec2 => {
  const track = trackBeside(index, x, y),
    out = Ops.hypot(x - track.x, y - track.y)
  if (out >= off || out === 0) return { x, y }
  return { x: track.x + ((x - track.x) * off) / out, y: track.y + ((y - track.y) * off) / out }
}

/**
 * Where someone steps out of a passenger door of a train of `model` (`motion`) standing at station `index`, or comes to get in:
 * `DOOR_GAP` m out from each door on the station's side that opens onto a platform people wait on there (a door past a narrow
 * platform's end opens over the rail bed, and stays shut), facing out, on the platform's top.
 */
export const platformDoors = (
  index: number,
  motion: TrainMotionValue,
  model: TrainModel,
): ReadonlyArray<Spot> => {
  const { line, side } = MAP.railway.stations[index]!,
    { passengerDoor, width } = TRAINS[model],
    out = width / 2 + DOOR_GAP
  return [passengerDoor, trainLength(model) - passengerDoor].flatMap((back) => {
    const at = pointAt(LINES[line]!, motion.s - motion.facing * back),
      nx = Ops.sin(at.angle) * side,
      ny = -Ops.cos(at.angle) * side
    const x = at.x + nx * out,
      y = at.y + ny * out
    return onPlatform(index, x, y)
      ? [{ pose: { x, y, angle: Ops.atan2(ny, nx) }, z: footZ(x, y, at.z) }]
      : []
  })
}

/**
 * The way off a station's platform: along it to `via` (between the waiting spots and the track's far side, so it keeps to the
 * platform), and from there in a straight line clear of walk walls and of the track to the verge `side` (to the right of `edge`
 * a → b) of walk edge `edge`, which a walker then takes.
 */
export interface Exit {
  readonly via: Vec2.Vec2
  readonly edge: number
  readonly side: number
}
/** The platform's way points lie this far apart along the line, m. */
const EXIT_STEP = 5
/** From a way point, a way off reaches a walk edge whose middle lies within this, m. */
const EXIT_REACH = 80
/** The way points' offset from the line, m: the middle of where passengers wait. */
const EXIT_OFF = (WAIT_OFF[0] + WAIT_OFF[1]) / 2

/** Per station, its way off the platform (null: none), filled in on first use. */
const exits: Array<Exit | null> = []

/**
 * The shortest way off station `index`'s platform to a walk edge: from its middle along the platform to a way point and straight
 * on from there, clear of walls and track, to the nearest verge of the edge; undefined when no way point sees one (a station that
 * has no platform people wait on, as Gragnola's trains call along a walkway).
 */
export const exitOf = (index: number): Exit | undefined => {
  if (exits[index] === undefined) exits[index] = findExit(index) ?? null
  return exits[index] ?? undefined
}

const findExit = (index: number): Exit | undefined => {
  const { s0, s1 } = MAP.railway.stations[index]!,
    middle = outFrom(index, (s0 + s1) / 2, EXIT_OFF)
  const points: Array<{ readonly x: number; readonly y: number; readonly z: number }> = []
  for (let s = s0; s <= s1; s += EXIT_STEP) {
    const spot = spotAt(index, s, EXIT_OFF)
    if (spot !== undefined) points.push({ ...spot.pose, z: spot.z })
  }
  let best: Exit | undefined,
    cost = Number.MAX_VALUE
  for (const w of points) {
    const along = Ops.hypot(w.x - middle.x, w.y - middle.y)
    if (along >= cost) continue
    for (const edge of walkIndex.around(w.x, w.y, [0, EXIT_REACH])) {
      const lane = laneOf(edge, true),
        at = Math.max(0, Math.min(lane.length, alongLane(lane, w.x, w.y))),
        centre = lanePoint(lane, at, 0)
      // The verge on the way point's side of the edge.
      const side =
        walkSide(roadOf(edge)) *
        ((w.x - centre.x) * lane.rx + (w.y - centre.y) * lane.ry < 0 ? -1 : 1)
      const verge = lanePoint(lane, at, side),
        far = along + Ops.hypot(verge.x - w.x, verge.y - w.y)
      if (far >= cost || ownSide(w, verge) !== verge) continue
      const walls = wallsAlong("walk", w.x, w.y, verge.x - w.x, verge.y - w.y, PERSON_RADIUS, w.z)
      if (crossesAny(walls, w, verge)) continue
      best = { via: { x: w.x, y: w.y }, edge, side }
      cost = far
    }
  }
  return best
}
