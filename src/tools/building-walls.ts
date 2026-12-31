// What a building's outline needs its neighbours and the streets for: the edges it shares with
// another building (GLOSSARY: Shared wall), the length each pair shares, and its front (GLOSSARY:
// Front), the edge its door and any shop front stand on.
import { segT, staticGrid } from "../sim/collide.ts"
import { holdsWord, isBored, isMotorRoad, isTraffic } from "../sim/map/kinds.ts"
import type { BuildingF, RoadF } from "./features.ts"
import { grownBox, ringBox } from "./geometry.ts"

/** Farthest apart two walls stand as one, m: the surveys' units meet to 0.1 m, OSM's outlines less well. */
const TOUCH = 0.3
/** Shortest stretch two walls share, m: less is a corner. */
const SHORTEST = 0.5
/** The most two shared walls turn from parallel, as a sine: 10°. */
const TURN = 0.17
/** Share of an edge its neighbours cover from which it is a shared wall: a house beside a smaller one keeps the windows of its longer wall. */
const COVERED = 0.5

/** The stretch of edge a-b, `len` m long, that edge c-d runs along the other way within TOUCH, as distances from a; undefined under SHORTEST. */
const along = (
  [ax, ay, bx, by]: readonly [number, number, number, number],
  len: number,
  [cx, cy, dx, dy]: readonly [number, number, number, number],
): readonly [number, number] | undefined => {
  const ux = (bx - ax) / len,
    uy = (by - ay) / len
  // Both rings run counter-clockwise (a hole clockwise), so a wall two buildings share runs one way in one and the other way in the other.
  const s1 = (cx - ax) * ux + (cy - ay) * uy,
    s0 = (dx - ax) * ux + (dy - ay) * uy
  if (s1 <= s0) return undefined
  const off1 = (cy - ay) * ux - (cx - ax) * uy,
    off0 = (dy - ay) * ux - (dx - ax) * uy
  if (Math.abs(off1 - off0) > TURN * (s1 - s0)) return undefined
  const from = Math.max(0, s0),
    to = Math.min(len, s1)
  if (to - from < SHORTEST) return undefined
  const offAt = (s: number) => off0 + ((off1 - off0) * (s - s0)) / (s1 - s0)
  return Math.abs(offAt(from)) <= TOUCH && Math.abs(offAt(to)) <= TOUCH ? [from, to] : undefined
}

/** Edge `k` of the flat open ring `ring`: its start and its end. */
const edgeOf = (
  ring: ReadonlyArray<number>,
  k: number,
): readonly [number, number, number, number] => {
  const j = (2 * k + 2) % ring.length
  return [ring[2 * k]!, ring[2 * k + 1]!, ring[j]!, ring[j + 1]!]
}

/** The length `stretches` of an edge cover together, m. */
const covered = (stretches: ReadonlyArray<readonly [number, number]>): number => {
  let sum = 0,
    end = 0
  for (const [from, to] of stretches.toSorted((a, b) => a[0] - b[0]))
    if (to > end) {
      sum += to - Math.max(from, end)
      end = to
    }
  return sum
}

/** A footprint piece's shared walls. */
export interface Shared {
  /** The edges of its outer ring another building covers half of or more, ascending. */
  readonly edges: ReadonlyArray<number>
  /** The length of wall it shares with each other building, m, by that one's id. */
  readonly with: ReadonlyMap<number, number>
}

/** The shared walls of each of `pieces`; the pieces of one footprint, which share an id, are one building. */
export const sharedWalls = (
  pieces: ReadonlyArray<Pick<BuildingF, "id" | "outer" | "holes">>,
): Array<Shared> => {
  const boxes = pieces.map((p) => grownBox(ringBox(p.outer), TOUCH)),
    grid = staticGrid(pieces.length, (k) => boxes[k]!, 32)
  return pieces.map((piece, i) => {
    const near: Array<number> = []
    grid(...boxes[i]!, (j) => {
      const a = boxes[i]!,
        b = boxes[j]!
      if (
        pieces[j]!.id !== piece.id &&
        a[0] <= b[2] &&
        b[0] <= a[2] &&
        a[1] <= b[3] &&
        b[1] <= a[3]
      )
        near.push(j)
    })
    const edges: Array<number> = [],
      lengths = new Map<number, number>()
    for (let k = 0; near.length > 0 && k < piece.outer.length / 2; k++) {
      const edge = edgeOf(piece.outer, k),
        len = Math.hypot(edge[2] - edge[0], edge[3] - edge[1])
      if (len < SHORTEST) continue
      const stretches: Array<readonly [number, number]> = []
      for (const j of near) {
        const other = pieces[j]!
        for (const ring of [other.outer, ...(other.holes ?? [])])
          for (let m = 0; m < ring.length / 2; m++) {
            const stretch = along(edge, len, edgeOf(ring, m))
            if (stretch === undefined) continue
            stretches.push(stretch)
            lengths.set(other.id, (lengths.get(other.id) ?? 0) + stretch[1] - stretch[0])
          }
      }
      if (covered(stretches) >= COVERED * len) edges.push(k)
    }
    return { edges, with: lengths }
  })
}

/** Farthest a front stands from its road's centreline, m. */
const FRONTAGE = 30
/** Shortest edge a door stands on, m: the shortest wall the renderer gives an opening (`SHORTEST` in src/render/buildings/facades.ts). */
const DOORWAY = 2.5
/** An edge faces a road seen within 60° of square to it, as a cosine. */
const FACING = 0.5
/** Of the edges facing the nearest road, those this much farther than the nearest, m, are one frontage: the longest is the front. */
const ONE_FRONTAGE = 1
/**
 * Farthest a sidewalk's line stands from its street's, m: half a wide carriageway, a row of parked
 * cars and a verge. Cesena's footway 895917556 runs 11.1 m from Via Sirio's line.
 */
const BESIDE = 12
/** A path runs beside a street that turns less than 40° from it there, as a cosine (a literal: V8 rounds `Math.cos` differently on arm64): a crossing runs across. */
const ALONG = 0.766

/** A building's front: the edge of its outer ring, the road it faces, and the street it stands on. */
export interface Front {
  readonly edge: number
  readonly road: RoadF
  /** Its street: its road, or where that is a path with no name, a sidewalk, the street it runs beside, if any. */
  readonly street?: RoadF
}

/**
 * The front of an outline among `roads`: of its edges not in `shared`, the one facing the nearest
 * road within FRONTAGE; undefined where none does. The lanes and steps of a borgo are streets as
 * much as the roads; a tunnel's bore and a motorway or trunk road, which no house opens onto, are none.
 * A path keeps OSM's name alone (addresses.ts), so the house on a sidewalk or a cycleway along a
 * street stands on the nearest street, not a path, a named one first, whose line runs within BESIDE
 * of the path's where the front faces it and turns less than ALONG from it, or from either leg of a
 * corner. A trail number given as a path's name is none (`holdsWord`).
 */
export const frontsOn = (
  roads: ReadonlyArray<RoadF>,
): ((outer: ReadonlyArray<number>, shared: ReadonlyArray<number>) => Front | undefined) => {
  const segments = roads.flatMap((road) =>
    isBored(road) || isMotorRoad(road)
      ? []
      : road.pts.slice(1).map((b, k) => ({ road, a: road.pts[k]!, b })),
  )
  const grid = staticGrid(
    segments.length,
    (k) => {
      const { a, b } = segments[k]!
      return [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)]
    },
    32,
  )
  /**
   * The street the path of segment `k` runs beside at `t` along it: see `frontsOn`. At a vertex, where
   * a sidewalk turns a corner, closes a ring or meets another way of it, every path segment that ends
   * there may run along it.
   */
  const besideOf = (k: number, t: number): RoadF | undefined => {
    const { a, b } = segments[k]!,
      vertex = t === 0 ? a : t === 1 ? b : undefined,
      x = a.x + (b.x - a.x) * t,
      y = a.y + (b.y - a.y) * t,
      // The path's directions there, each a unit vector.
      path: Array<readonly [number, number]> = [],
      run = ({ a, b }: (typeof segments)[number]) => {
        const len = Math.hypot(b.x - a.x, b.y - a.y)
        if (len > 0) path.push([(b.x - a.x) / len, (b.y - a.y) / len])
      }
    if (vertex === undefined) run(segments[k]!)
    else
      grid(x, y, x, y, (j) => {
        const s = segments[j]!,
          ends = (p: { readonly x: number; readonly y: number }) =>
            p.x === vertex.x && p.y === vertex.y
        if (s.road.cls === "path" && (ends(s.a) || ends(s.b))) run(s)
      })
    // The nearest, a named street before an unnamed one: beyond a lane or a car park's aisle along
    // the sidewalk, the street with a name is the one its homes stand on.
    let best = 2 * BESIDE,
      street: RoadF | undefined
    grid(x - BESIDE, y - BESIDE, x + BESIDE, y + BESIDE, (j) => {
      const s = segments[j]!,
        vx = s.b.x - s.a.x,
        vy = s.b.y - s.a.y
      if (!isTraffic(s.road.cls)) return
      const u = segT(x, y, s.a.x, s.a.y, s.b.x, s.b.y),
        d = Math.hypot(s.a.x + vx * u - x, s.a.y + vy * u - y),
        len = Math.hypot(vx, vy),
        rank = d + (s.road.name === undefined ? BESIDE : 0)
      if (
        d < BESIDE &&
        rank < best &&
        path.some(([ux, uy]) => Math.abs(ux * vx + uy * vy) > ALONG * len)
      )
        [best, street] = [rank, s.road]
    })
    return street
  }
  return (outer, shared) => {
    const facing: Array<{
      readonly edge: number
      readonly k: number
      readonly x: number
      readonly y: number
      readonly d: number
      readonly len: number
    }> = []
    for (let edge = 0; edge < outer.length / 2; edge++) {
      const [ax, ay, bx, by] = edgeOf(outer, edge),
        len = Math.hypot(bx - ax, by - ay)
      if (len < DOORWAY || shared.includes(edge)) continue
      const x = (ax + bx) / 2,
        y = (ay + by) / 2,
        // Outer rings are counter-clockwise, so the outside is to the right of travel.
        nx = (by - ay) / len,
        ny = (ax - bx) / len
      let best = FRONTAGE,
        near = -1
      grid(x - FRONTAGE, y - FRONTAGE, x + FRONTAGE, y + FRONTAGE, (k) => {
        const s = segments[k]!,
          t = segT(x, y, s.a.x, s.a.y, s.b.x, s.b.y),
          dx = s.a.x + (s.b.x - s.a.x) * t - x,
          dy = s.a.y + (s.b.y - s.a.y) * t - y,
          d = Math.hypot(dx, dy)
        if (d < best && dx * nx + dy * ny >= FACING * d) [best, near] = [d, k]
      })
      if (near >= 0) facing.push({ edge, k: near, x, y, d: best, len })
    }
    const nearest = Math.min(...facing.map((f) => f.d))
    const front = facing
      .filter((f) => f.d <= nearest + ONE_FRONTAGE)
      .reduce<(typeof facing)[number] | undefined>(
        (best, f) => (best === undefined || f.len > best.len ? f : best),
        undefined,
      )
    if (front === undefined) return undefined
    const { road, a, b } = segments[front.k]!,
      street =
        road.cls !== "path" || holdsWord(road.name)
          ? road
          : besideOf(front.k, segT(front.x, front.y, a.x, a.y, b.x, b.y))
    return { edge: front.edge, road, ...(street === undefined ? {} : { street }) }
  }
}
