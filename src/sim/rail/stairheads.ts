/**
 * The heads of the stairs that lead off a platform into the station's subway: a small roofed shelter over the top of them, open at
 * one end, which passengers walk into and are gone (./passengers.ts) and the render draws (render/stairheads). The map lays the
 * steps flat on the platform's top, with no stairwell in it, so nobody is seen below the shelter's roof. Read from the map's graph
 * and its platforms alone, no ground, so nothing here needs a tile in memory.
 *
 * @module rail/stairheads
 */
import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { inRings } from "../collide.ts"
import { everyEdge } from "../edges.ts"
import { graph, MAP, type Station } from "../map/index.ts"
import { roadOf } from "../route.ts"
import { besideLine, linesNear } from "./lines.ts"

/**
 * A stairhead's size, m (estimates, after the shelters of small Italian stations): how long it is from its mouth down the stairs,
 * and how far its walls stand either side of its middle.
 */
export const STAIRHEAD = { long: 4.5, half: 0.9 } as const

/** A stairhead: the middle of its mouth, and the unit direction the stairs go down in, into it. */
export interface Stairhead {
  /** The name of its station. */
  readonly name: string
  readonly x: number
  readonly y: number
  readonly dx: number
  readonly dy: number
}

/** A point `along` m into `head` from its mouth and `aside` m to the right of the way in. */
export const inHead = (head: Stairhead, along: number, aside: number): Vec2.Vec2 => ({
  x: head.x + head.dx * along + head.dy * aside,
  y: head.y + head.dy * along - head.dx * aside,
})

/** How far (x, y) lies off the walls of `head`, m: 0 under its roof. */
export const offHead = (head: Stairhead, x: number, y: number): number => {
  const along = (x - head.x) * head.dx + (y - head.y) * head.dy,
    aside = (x - head.x) * head.dy - (y - head.y) * head.dx
  return Ops.hypot(
    Math.max(-along, 0, along - STAIRHEAD.long),
    Math.max(0, Math.abs(aside) - STAIRHEAD.half),
  )
}

type Rings = ReadonlyArray<ReadonlyArray<number>>

/** How far across the platform from the steps' line `centred` looks for its edges, m: the widest platform is 9 m. */
const ACROSS = 6

/** `head` moved across its stairs to the middle of what the platform `rings` has all along them, so that people pass on either side. */
const centred = (head: Stairhead, rings: Rings): Stairhead => {
  const on = Array.from({ length: 20 * ACROSS + 1 }, (_, k) => k / 10 - ACROSS).filter((aside) =>
    [0, STAIRHEAD.long].every((along) => {
      const p = inHead(head, along, aside)
      return inRings(rings, p.x, p.y)
    }),
  )
  return on.length === 0 ? head : { ...head, ...inHead(head, 0, (on[0]! + on.at(-1)!) / 2) }
}

/** Whether `head` stands whole on the platform `rings`. */
const standsOn = (head: Stairhead, rings: Rings): boolean =>
  [0, STAIRHEAD.long].every((along) =>
    [-STAIRHEAD.half, STAIRHEAD.half].every((aside) => {
      const p = inHead(head, along, aside)
      return inRings(rings, p.x, p.y)
    }),
  )

/** The stairheads of the steps the map lays on platform `p` of station `name`: from their top down to a tunnel for people. */
const mapped = (p: number, name: string): Array<Stairhead> => {
  const rings = MAP.derived.platforms[p]!,
    { axis } = MAP.railway.platforms[p]!
  const reach = Ops.hypot(axis.at(-2)! - axis[0]!, axis.at(-1)! - axis[1]!) / 2 + STAIRHEAD.long
  const edges = everyEdge.around((axis[0]! + axis.at(-2)!) / 2, (axis[1]! + axis.at(-1)!) / 2, [
    0,
    reach,
  ])
  return edges.flatMap((edge) => {
    if (roadOf(edge).cls !== "steps") return []
    const ends = [graph.edgeA(edge), graph.edgeB(edge)] as const
    return ([ends, [ends[1], ends[0]]] as const).flatMap(([top, foot]) => {
      if (!graph.edgesAt(foot).some((e) => roadOf(e).tunnel === true)) return []
      const x = graph.nodeX(top),
        y = graph.nodeY(top)
      if (!inRings(rings, x, y)) return []
      const ex = graph.nodeX(foot) - x,
        ey = graph.nodeY(foot) - y,
        l = Ops.hypot(ex, ey)
      const head = centred({ name, x, y, dx: ex / l, dy: ey / l }, rings)
      return standsOn(head, rings) ? [head] : []
    })
  })
}

/** A point this far off a line's centreline lies on its platform, m: where passengers walk along it. */
const ON = 3.9
/** A stairhead on the platform beside a line stands no farther than this off its centreline, m: half the widest platform's 9 m, and its edge. */
const BESIDE = 7
/** `between`'s two stairheads have their mouths this far either side of where the trains stop, m: short of their doors, 16 m off it. */
const APART = 11

/** Whether `head` stands on the platform beside `station`'s line. */
const beside = (head: Stairhead, station: Station): boolean =>
  head.name === station.name &&
  linesNear(head.x, head.y, BESIDE).some(({ line }) => line === station.line)

/**
 * The two stairheads back to back in the middle of `station`'s platform, where the trains of another line call at its other edge:
 * with a track on either side of it no street leads to it, so it has a subway, though the map lacks its stairs (Santo Stefano di
 * Magra's) or has cut a pit between them and the trains (Aulla's). None on any other platform.
 */
const between = (station: Station): ReadonlyArray<Stairhead> => {
  /** A point on the platform of `of` where a stairhead's mouth would be, off its line on its side. */
  const mouth = (of: Station, way: number) => besideLine(of, (of.s0 + of.s1) / 2 + way * APART, ON)
  const a = mouth(station, 1),
    rings = MAP.derived.platforms.find((r) => inRings(r, a.x, a.y))
  if (rings === undefined) return []
  const across = MAP.railway.stations.some((other) => {
    const b = mouth(other, 1)
    return other.name === station.name && b.nx * a.nx + b.ny * a.ny < 0 && inRings(rings, b.x, b.y)
  })
  if (!across) return []
  return [-1, 1].flatMap((way) => {
    const { x, y, nx, ny } = mouth(station, way)
    // Along the track, back toward the middle: the line's +s is a quarter turn left of its right.
    const back = -way * station.side
    const head = centred({ name: station.name, x, y, dx: -ny * back, dy: nx * back }, rings)
    return standsOn(head, rings) ? [head] : []
  })
}

const find = (): ReadonlyArray<Stairhead> => {
  const steps = MAP.railway.platforms.flatMap(({ name, walkway }, p) =>
    name === undefined || walkway === true ? [] : mapped(p, name),
  )
  const found: Array<Stairhead> = []
  for (const station of MAP.railway.stations) {
    // The lines at one platform share its stairs.
    if (found.some((head) => beside(head, station))) continue
    // Of the map's, those whose mouth faces where the trains stop: behind one lies the pit the map's build cuts at the steps' foot.
    const middle = besideLine(station, (station.s0 + station.s1) / 2, 0)
    const own = steps.filter(
      (head) =>
        beside(head, station) && (head.x - middle.x) * head.dx + (head.y - middle.y) * head.dy > 0,
    )
    found.push(...(own.length > 0 ? own : between(station)))
  }
  return found
}

let heads: ReadonlyArray<Stairhead> | undefined
/** The stairheads of the map's stations: at the steps it lays on their platforms, else between the tracks; worked out on first use. */
export const stairheads = (): ReadonlyArray<Stairhead> => (heads ??= find())
