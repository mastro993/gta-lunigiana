/**
 * Venues: where the parties out on an errand or for an evening out stand. A shop's or a bar's is a
 * spot in the street in front of the middle of its front, where its door is, on the side of the walk
 * edge nearest it; a square's is any walk edge of a road named as one. Read from the map's buildings
 * and their signs (`buildingsIn`) and its road names; a building's front is worked out the first
 * time it is asked and kept, as no map file holds it. Static data shared by every runtime.
 *
 * @module population/venues
 */
import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { distanceToEdge, walkIndex } from "../edges.ts"
import { roadOf } from "../lanes.ts"
import { buildingCentre } from "../map/building-centre.ts"
import type { Sign } from "../map/building-types.ts"
import { type Building, graph, MAP } from "../map/index.ts"
import { buildingsIn } from "../map/vectors.ts"

/** How far out from a door they stand, m: an errand-goer at its window, and the middle of an evening's group, a ring round it. */
const STAND_OFF = { errand: 1, evening: 1.8 } as const
/** A door farther than this from every walk edge, m, opens on a yard or a road nobody walks: no venue. */
const WALK_REACH = 15

/** A spot by a door, in the street: `out` m in front of it on the walk edge `edge`, whose verge they walk off by. */
export interface Venue {
  readonly x: number
  readonly y: number
  readonly door: Vec2.Vec2
  readonly edge: number
}

/** A building's door: the middle of its front, the unit normal out of it, and the walk edge nearest a step out. */
interface Door {
  readonly x: number
  readonly y: number
  readonly nx: number
  readonly ny: number
  readonly edge: number
}

/** `doorOf` of each building index asked, kept: `null` for one with no front, or none a walk edge comes near. */
const doors = new Map<number, Door | null>()

/** Building `b`'s door (`Door`), or `null`. */
const doorOf = (b: Building): Door | null => {
  if (b.front === undefined) return null
  const n = b.outer.length,
    k = 2 * b.front
  const ax = b.outer[k]!,
    ay = b.outer[k + 1]!,
    bx = b.outer[(k + 2) % n]!,
    by = b.outer[(k + 3) % n]!
  const length = Ops.hypot(bx - ax, by - ay)
  if (length === 0) return null
  const x = (ax + bx) / 2,
    y = (ay + by) / 2,
    centre = buildingCentre(b)
  // The normal to the front's right; turned round when it points in, toward the building's centre.
  const turn = (by - ay) * (x - centre.x) - (bx - ax) * (y - centre.y) < 0 ? -1 : 1
  const nx = (turn * (by - ay)) / length,
    ny = (-turn * (bx - ax)) / length
  const step = { x: x + nx * STAND_OFF.errand, y: y + ny * STAND_OFF.errand }
  const edge = walkIndex.nearest(step.x, step.y),
    road = roadOf(edge)
  if (distanceToEdge(edge, step.x, step.y) > WALK_REACH || road.bridge === true) return null
  return { x, y, nx, ny, edge }
}

/**
 * The spots `out` m in front of the doors of the buildings whose sign `opens` holds, each `band` m from (x, y), in the whole map's
 * order (`buildingsIn`): one a building, whatever pieces a road's corridor cut it into.
 */
const venuesAround = (
  x: number,
  y: number,
  band: readonly [number, number],
  opens: (sign: Sign) => boolean,
  out: number,
): Array<Venue> => {
  const found: Array<Venue> = [],
    seen = new Set<number>()
  const [near, far] = band,
    r = far + out
  buildingsIn(x - r, y - r, x + r, y + r, (i, b) => {
    if (b.sign === undefined || !opens(b.sign) || seen.has(b.id)) return
    seen.add(b.id)
    let door = doors.get(i)
    if (door === undefined) doors.set(i, (door = doorOf(b)))
    if (door === null) return
    const spot = { x: door.x + door.nx * out, y: door.y + door.ny * out },
      d2 = (spot.x - x) ** 2 + (spot.y - y) ** 2
    if (d2 >= near * near && d2 <= far * far)
      found.push({ ...spot, door: { x: door.x, y: door.y }, edge: door.edge })
  })
  return found
}

/** The shops `band` m round (x, y), a spot by each door where an errand-goer stands: every sign but a hotel's, a bar's coffee too. */
export const shopsAround = (x: number, y: number, band: readonly [number, number]) =>
  venuesAround(x, y, band, (sign) => sign !== "hotel", STAND_OFF.errand)

/** The bars `band` m round (x, y), cafés and restaurants among them: the middle of the group that talks by each door of an evening. */
export const barsAround = (x: number, y: number, band: readonly [number, number]) =>
  venuesAround(x, y, band, (sign) => sign === "bar", STAND_OFF.evening)

/** A road named as a square: a piazza, a piazzale, a piazzetta or a largo. */
const SQUARE = /^(Piazza|Piazzale|Piazzetta|Largo)\b/
/** Per road, 1 where its name makes it a square (`SQUARE`). */
const squareRoads = Uint8Array.from(MAP.roads, (road) =>
  road.name !== undefined && SQUARE.test(road.name) ? 1 : 0,
)
/** Lookups over the walk edges of squares, where groups gather of an evening. */
export const squareIndex = walkIndex.view((edge) => squareRoads[graph.edgeRoad(edge)] === 1)
