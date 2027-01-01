/**
 * Where a station's passengers wait and where they go (./passengers.ts moves them): how many wait for a line's train at an hour, a
 * spot behind the yellow line on a platform people wait on (never a rail-level walkway), the doors of a train standing there, and
 * the way off the platform to the street, worked out the first time a station is asked and kept, as no map file holds it.
 *
 * @module rail/platforms
 */
import { Ops, type Random, type Vec2 } from "@typeonce/ritmo-math"

import { standClear, wayClear } from "../body.ts"
import { distanceToSegment, inRings } from "../collide.ts"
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
import { besideLine, LINES, linesNear, pointAt, stopPoint } from "./lines.ts"
import { TRAIN_MODELS, TRAINS, trainLength, type TrainModel } from "./models.ts"
import { inHead, offHead, STAIRHEAD, type Stairhead, stairheads } from "./stairheads.ts"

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
  return exitsOf(index).length === 0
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

/** Per station, the stairheads of its name, filled in on first use. */
const headsOf: Array<ReadonlyArray<Stairhead>> = []
const stairsAt = (index: number): ReadonlyArray<Stairhead> =>
  (headsOf[index] ??= stairheads().filter((h) => h.name === MAP.railway.stations[index]!.name))

/** Whether someone at (x, y) stands clear of the walls of station `index`'s stairheads. */
const offStairs = (index: number, x: number, y: number): boolean =>
  stairsAt(index).every((head) => offHead(head, x, y) >= PERSON_RADIUS)

/** A place on a platform: where someone stands, facing the track, and the platform's top there (their footing), m a.s.l. */
export interface Spot {
  readonly pose: PoseValue
  readonly z: number
}

/**
 * Where a passenger of station `index` may wait at s, `off` m out from its line, facing the track: on a platform of the station
 * people wait on, on the rail's level, out of the houses and clear of walk walls and stairheads, and no nearer any line's track
 * than `WAIT_OFF`; undefined where none is.
 */
export const spotAt = (index: number, s: number, off: number): Spot | undefined => {
  const { x, y, z, nx, ny } = besideLine(MAP.railway.stations[index]!, s, off)
  if (!onPlatform(index, x, y) || linesNear(x, y, WAIT_OFF[0]).length > 0) return undefined
  if (!offStairs(index, x, y)) return undefined
  const ground = footZ(x, y, z)
  if (!onOneLevel(ground, z) || indoors(x, y) || !standClear({ x, y }, ground)) return undefined
  return { pose: { x, y, angle: Ops.atan2(-ny, -nx) }, z: ground }
}

/** A walk is tried every this far for what stops it, m. */
const WALK_STEP = 0.5
/**
 * The highest step up or down on a walk, m: a platform's edge over the ground beside it (0.72 m at most at a way off), never the
 * drop off Arcola's platform (1.9 m) or off Sarzana's onto the road under the railway's bridge (6 m).
 */
const CLIMB = 1
/** A walk keeps this far off every line's centreline on its level, m: clear of a train's side, where it stands at a door 2.04 m off. */
const TRACK_CLEAR = 1.8

/**
 * Whether someone standing at `from` at station `index` walks straight to `to`: clear of the walk walls and the stairheads, no step
 * over `CLIMB`, and no track on their level, one on a bridge beside the platform too.
 */
export const walks = (index: number, { pose, z }: Spot, to: Vec2.Vec2): boolean => {
  const steps = Math.max(1, Math.ceil(Ops.hypot(to.x - pose.x, to.y - pose.y) / WALK_STEP))
  let at: Vec2.Vec2 = pose,
    ground = z
  for (let k = 1; k <= steps; k++) {
    const next = {
      x: pose.x + ((to.x - pose.x) * k) / steps,
      y: pose.y + ((to.y - pose.y) * k) / steps,
    }
    if (!offStairs(index, next.x, next.y) || !wayClear(at, next, ground)) return false
    const under = footZ(next.x, next.y, ground)
    if (Math.abs(under - ground) > CLIMB || !standClear(next, under)) return false
    const tracks = linesNear(next.x, next.y, TRACK_CLEAR)
    if (tracks.some(({ line, s }) => onOneLevel(pointAt(LINES[line]!, s).z, under))) return false
    at = next
    ground = under
  }
  return true
}

/**
 * A spot for a passenger of station `index` to wait at, drawn about its middle (`WAIT_SPREAD`) where `free` lets it and from which
 * it walks straight to the nearest door of a train stopped there, `TRIES` tries; undefined when none fits.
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
    if (spot === undefined || !free(spot)) continue
    if (stopDoors(index).every((doors) => walks(index, spot, nearestDoor(doors, spot.pose))))
      return spot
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

/** A door's step out to the platform is tried every this far, m. */
const DOOR_STEP = 0.1

/**
 * Where someone steps out of a passenger door of a train of `model` (`motion`) standing at station `index`, or comes to get in:
 * on the platform's top, facing out, `DOOR_GAP` m out from each door on the station's side, or as little farther as the platform's
 * edge lies, short of where people wait (`WAIT_OFF`; Pontremoli's edge is up to 2.6 m off the line). A door with no platform
 * people wait on before it (one past a platform's end opens over the rail bed), or with a wall there, stays shut.
 */
export const platformDoors = (
  index: number,
  motion: TrainMotionValue,
  model: TrainModel,
): ReadonlyArray<Spot> => {
  const { passengerDoor, width } = TRAINS[model],
    gap = width / 2 + DOOR_GAP
  return [passengerDoor, trainLength(model) - passengerDoor].flatMap((back) => {
    const at = besideLine(MAP.railway.stations[index]!, motion.s - motion.facing * back, 0),
      { nx, ny } = at
    for (let out = gap; out < WAIT_OFF[0]; out += DOOR_STEP) {
      const x = at.x + nx * out,
        y = at.y + ny * out
      if (!onPlatform(index, x, y)) continue
      const z = footZ(x, y, at.z)
      return standClear({ x, y }, z) ? [{ pose: { x, y, angle: Ops.atan2(ny, nx) }, z }] : []
    }
    return []
  })
}

/** The one of `doors` (one at least) nearest (x, y). */
export const nearestDoor = (doors: ReadonlyArray<Spot>, { x, y }: Vec2.Vec2): Vec2.Vec2 =>
  doors.reduce((a, b) =>
    Ops.hypot(b.pose.x - x, b.pose.y - y) < Ops.hypot(a.pose.x - x, a.pose.y - y) ? b : a,
  ).pose

/** Per station, the doors that open on its platform for each train model stopped there running either way, filled in on first use. */
const stops: Array<ReadonlyArray<ReadonlyArray<Spot>>> = []
const stopDoors = (index: number): ReadonlyArray<ReadonlyArray<Spot>> => {
  const station = MAP.railway.stations[index]!
  return (stops[index] ??= TRAIN_MODELS.flatMap((model) =>
    ([1, -1] as const).map((facing) => {
      const s = stopPoint(station, facing, trainLength(model))
      return platformDoors(
        index,
        { line: station.line, s, prev: s, v: 0, facing, power: 0, brake: 0 },
        model,
      )
    }),
  ))
}

/**
 * A way off a station's platform: along it to `via`, and from there straight to `end`. By the street, `end` lies on the verge `side`
 * (to the right of `edge` a → b) of walk edge `edge`, which a walker then takes, and both legs are walks clear of walls, tracks and
 * drops (`walks`). By the `stairs`, where no street way is, `end` lies under the roof of a stairhead and `via` before its mouth:
 * whoever gets there is gone, and never takes `edge`, the walk edge nearest, which may lie across the tracks.
 */
export interface Exit {
  readonly via: Vec2.Vec2
  readonly end: Vec2.Vec2
  readonly edge: number
  readonly side: number
  readonly stairs: boolean
}
/** The platform's way points lie this far apart along the line, m. */
const EXIT_STEP = 5
/**
 * ...each as near its step as a spot lies on the platform, tried this far either side of it, m: Villafranca-Bagnone's is deep enough
 * for one along 3 m only.
 */
const EXIT_TRIES = [0, -1, 1, -2, 2] as const
/** From a way point, a way off reaches a walk edge whose middle lies within this, m. */
const EXIT_REACH = 80
/** The way points' offset from the line, m: the middle of where passengers wait. */
const EXIT_OFF = (WAIT_OFF[0] + WAIT_OFF[1]) / 2
/**
 * The way down a stairhead: from `front` m before its mouth, straight to `deep` m in, where its roof hides all but their legs from
 * the camera, 30° over the ground.
 */
const DOWN = { front: 2, deep: 3 } as const

/** Per station, its ways off the platform, filled in on first use. */
const exits: Array<ReadonlyArray<Exit>> = []

/**
 * The ways off station `index`'s platform: the shortest to the street that every door of a train there reaches; else each door's
 * own, by the nearest stairs it reaches, or to the street, where the platform is cut between them (Arcola's, by the ramp of its
 * subway). None when a door has none, or no door opens there (a station that has no platform people wait on, as Gragnola's trains
 * call along a walkway).
 */
export const exitsOf = (index: number): ReadonlyArray<Exit> => (exits[index] ??= findExits(index))

/** The way off for someone at `spot` of station `index`: the nearest they walk straight to, or the nearest; undefined with none. */
export const exitFrom = (index: number, spot: Spot): Exit | undefined => {
  const ways = byDistance(exitsOf(index), ({ via }) => via, spot.pose)
  return ways.length > 1 ? (ways.find((e) => walks(index, spot, e.via)) ?? ways[0]) : ways[0]
}

/** `items` from the one whose place is nearest (x, y) out. */
const byDistance = <T>(
  items: ReadonlyArray<T>,
  placeOf: (item: T) => Vec2.Vec2,
  { x, y }: Vec2.Vec2,
): ReadonlyArray<T> => {
  const far = (item: T) => {
    const at = placeOf(item)
    return Ops.hypot(at.x - x, at.y - y)
  }
  return [...items].sort((a, b) => far(a) - far(b))
}

/** Off the line from before a stairhead's mouth to under its roof by less than this, m, someone is on their way in. */
const GOING_IN = 0.5
/** Round a stairhead's corners people keep this far off its walls, m. */
const ROUND = 2 * PERSON_RADIUS

/** The points beside `head` by which people walk round it: before its mouth on either side, and past its far end. */
const roundOf = (head: Stairhead) => {
  const pair = (along: number) =>
    [-1, 1].map((way) => inHead(head, along, way * (STAIRHEAD.half + ROUND)))
  return { front: pair(-ROUND), back: pair(STAIRHEAD.long + ROUND) }
}

/**
 * Where someone at `spot` of station `index` walks next to leave by the stairs: under the roof from before a mouth, else before the
 * nearest mouth they walk straight to, else round the stairhead in the way, by its front corners or first its back ones. Undefined
 * at a station left by the street.
 */
export const towardStairs = (index: number, spot: Spot): Vec2.Vec2 | undefined => {
  const at = spot.pose,
    ways = byDistance(exitsOf(index), ({ via }) => via, at).filter(({ stairs }) => stairs)
  const [nearest] = ways
  if (nearest === undefined) return undefined
  const { via, end } = nearest
  if (distanceToSegment(via.x, via.y, end.x, end.y, at.x, at.y) < GOING_IN) return end
  const round = stairsAt(index).map(roundOf)
  for (const points of [
    ways.map((way) => way.via),
    round.flatMap(({ front }) => front),
    round.flatMap(({ back }) => back),
  ]) {
    const next = byDistance(points, (p) => p, at).find((p) => walks(index, spot, p))
    if (next !== undefined) return next
  }
  return via
}

const findExits = (index: number): ReadonlyArray<Exit> => {
  const stopped = stopDoors(index)
  if (stopped.some((doors) => doors.length === 0)) return []
  const doors = stopped.flat(),
    shared = streetWay(index, doors)
  if (shared !== undefined) return [shared]
  const own: Array<Exit> = []
  for (const door of doors) {
    const way = stairsDown(index, door) ?? streetWay(index, [door])
    if (way === undefined) return []
    if (!own.some(({ via }) => via.x === way.via.x && via.y === way.via.y)) own.push(way)
  }
  return own
}

/** The way down the nearest stairhead of station `index` that someone at `door` walks to. */
const stairsDown = (index: number, door: Spot): Exit | undefined => {
  for (const head of byDistance(stairsAt(index), (h) => h, door.pose)) {
    const via = inHead(head, -DOWN.front, 0)
    if (!onPlatform(index, via.x, via.y) || !walks(index, door, via)) continue
    const edge = walkIndex.nearest(via.x, via.y),
      end = inHead(head, DOWN.deep, 0)
    return { via, end, edge, side: walkSide(roadOf(edge)), stairs: true }
  }
  return undefined
}

/** Station `index`'s way point about s (`EXIT_TRIES`), if there is one. */
const wayPoint = (index: number, s: number): Spot | undefined => {
  for (const d of EXIT_TRIES) {
    const spot = spotAt(index, s + d, EXIT_OFF)
    if (spot !== undefined) return spot
  }
  return undefined
}

/** The shortest way from station `index`'s middle along its platform, to a way point each of `doors` walks to, and on to the street. */
const streetWay = (index: number, doors: ReadonlyArray<Spot>): Exit | undefined => {
  const station = MAP.railway.stations[index]!,
    { s0, s1 } = station,
    mid = (s0 + s1) / 2,
    middle = besideLine(station, mid, EXIT_OFF)
  let best: Exit | undefined,
    cost = Number.MAX_VALUE
  // From the middle out, so that the first ways found rule out most of the rest.
  for (let k = 0; k * EXIT_STEP <= s1 - s0; k++) {
    const point = wayPoint(index, mid + (k % 2 === 0 ? k : -k - 1) * (EXIT_STEP / 2))
    if (point === undefined) continue
    const w = point.pose,
      along = Ops.hypot(w.x - middle.x, w.y - middle.y)
    if (along >= cost) continue
    // Asked only for a way point that sees a verge.
    let reached: boolean | undefined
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
      if (far >= cost || ownSide(w, verge) !== verge || !walks(index, point, verge)) continue
      reached ??= doors.every((door) => walks(index, door, w))
      if (!reached) break
      best = { via: { x: w.x, y: w.y }, end: verge, edge, side, stairs: false }
      cost = far
    }
  }
  return best
}
