/**
 * Tunnel mouths: where each tunnel's line comes out of the hill, and what stands there. At the
 * railway's, inside the play area, a portal round a single track or a double track's two, found
 * from `MAP.rail` when asked;
 * at each road tunnel's, a portal, an underpass's head wall or neither (an open mouth), which the
 * build bakes into `MAP.derived.mouths` (`bakeMouths`, from src/tools/bake.ts). `standing` gives
 * what stands, for render/portals to draw; the ground under a face wall, a throat's length where
 * none is baked and how its floor falls are read on its first draw (`measured`), as a chunk builds
 * only once the tiles it reads are in.
 *
 * @module render/mouths
 */
import { Ops } from "@typeonce/ritmo-math"

import { segDist2 } from "../../sim/collide.ts"
import type { Layer } from "../../sim/map/format/tile-file.ts"
import { boreAt, ROAD_LIFT, terrainZ } from "../../sim/map/ground.ts"
import {
  type Building,
  MAP,
  type MouthEntry,
  outlineDistance,
  RAIL_LIFT,
  type Road,
  roadClassOf,
} from "../../sim/map/index.ts"
import { chordIn, isBored, MOUTH_CHORD } from "../../sim/map/kinds.ts"
import { boreOf } from "../bores.ts"
import { clearance, type Footprint, nearMouth } from "./clear.ts"
import {
  CORNICE,
  crownUnder,
  headWall,
  leastCover,
  leastWall,
  overThroat,
  type Portal,
  portalRound,
  railPortal,
  SIDE_BY_SIDE,
  THICK,
  THROAT,
} from "./shapes.ts"
import {
  groundOver,
  housed,
  housesNear,
  inFrom,
  linesIn,
  measure,
  tunnelsOf,
} from "./tunnel-lines.ts"

export { leastWall } from "./shapes.ts"

/** A road portal stands back at most this far into its tunnel, m, to keep off the roads at its mouth. */
const SETBACK = 40

/** A line in a tunnel: its points and their elevations. */
interface Line {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
}

/**
 * The mouths of `lines` that `mouthy` keeps: each end that no other line in a tunnel (`tunnel`)
 * ends at or runs through (a branch off a bore inside it, such as a ramp off an underpass), off the
 * play area's edge (farther than 0.5 m from its outline, where a line runs on past it), with its
 * vertex and the heading out along the line over MOUTH_CHORD m (`chordIn`).
 */
const mouthsOf = <L extends Line>(
  lines: ReadonlyArray<L>,
  tunnel: (line: L) => boolean,
  mouthy: (line: L) => boolean,
): Array<{
  readonly line: number
  readonly end: number
  readonly x: number
  readonly y: number
  readonly angle: number
}> => {
  // The lines in a tunnel at each vertex: one at each of its ends, two where it runs through.
  const ends = new Map<string, number>()
  for (const line of lines)
    if (tunnel(line))
      for (let k = 0; k < line.z.length; k++) {
        const key = `${line.pts[2 * k]},${line.pts[2 * k + 1]}`
        ends.set(key, (ends.get(key) ?? 0) + (k === 0 || k === line.z.length - 1 ? 1 : 2))
      }
  return lines.flatMap((line, i) => {
    if (!mouthy(line)) return []
    const n = line.z.length
    return [0, n - 1].flatMap((end) => {
      const x = line.pts[2 * end]!,
        y = line.pts[2 * end + 1]!
      if (ends.get(`${x},${y}`) !== 1 || outlineDistance(x, y) <= 0.5) return []
      const k = chordIn(line.pts, n, end)
      return [
        {
          line: i,
          end,
          x,
          y,
          angle: Ops.atan2(y - line.pts[2 * k + 1]!, x - line.pts[2 * k]!),
        },
      ]
    })
  })
}

/** The lower of the terrain's heights (m a.s.l.) under the ends of a face wall `half` m either side of (x, y), across the heading (ux, uy). */
const sidesLow = (x: number, y: number, ux: number, uy: number, half: number): number =>
  Math.min(terrainZ(x - uy * half, y + ux * half), terrainZ(x + uy * half, y - ux * half))

/** How far a portal's or head wall's foot stands under the road's surface, or under the ground at its face's ends where that is lower, m. */
const FOOT = 0.5

/** The foot (m a.s.l.) of a face wall `half` m either side of (x, y) across the heading (ux, uy), on a road whose surface stands at `z`: what stands over it is in the wall's room (`clearance`). */
export const wallFoot = (
  x: number,
  y: number,
  ux: number,
  uy: number,
  half: number,
  z: number,
): number => Math.min(sidesLow(x, y, ux, uy, half), z) - FOOT

/**
 * How far (m) the throat of a portal at (x, y), heading out (ux, uy), runs into the hill: from
 * THROAT.shortest on, a metre at a time, until the hill over its centreline stands at `top` (m
 * a.s.l.), at most `most` m.
 */
const throatOf = (
  x: number,
  y: number,
  ux: number,
  uy: number,
  top: number,
  most: number,
): number => {
  let deep = Math.min(THROAT.shortest, most)
  while (deep < most && terrainZ(x - ux * (THICK + deep), y - uy * (THICK + deep)) < top) deep++
  return deep
}

/**
 * A portal or a head wall where it stands: map x, y, the floor (m a.s.l.: the rail head, or the
 * road's surface), the heading out of the hill (rad), its shape, the road tunnel's road (its index
 * in the whole map's roads; none for the railway's), and how far its throat runs in, m, where the
 * build baked it.
 */
export interface Standing {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly angle: number
  readonly portal: Portal
  readonly road?: number
  readonly throat?: number
}

/** What stands at the road tunnel's mouth `mouth`: its portal or its head wall, or nothing at an open mouth. */
const standOf = (mouth: MouthEntry): Standing | undefined => {
  if ("open" in mouth) return undefined
  const bore = boreOf(MAP.roads[mouth.road]!)
  return {
    x: mouth.x,
    y: mouth.y,
    z: mouth.z,
    angle: mouth.angle,
    portal: "head" in mouth ? headWall(bore) : portalRound(bore, mouth.crown),
    road: mouth.road,
    throat: mouth.throat,
  }
}

/** Each railway tunnel's mouth inside the play area: its line (index in `MAP.rail`) and end, its vertex, and the heading out of the hill. */
export const railMouths = () =>
  mouthsOf(
    MAP.rail,
    (rail) => rail.tunnel === true,
    (rail) => rail.tunnel === true,
  )

/** A railway tunnel's mouth: its line's end, and the heading out of the hill. */
type RailMouth = ReturnType<typeof railMouths>[number]

/** Mouths heading out within this of each other (the cosine of 25°) can stand side by side. */
const SAME_WAY = 0.9

/** Whether mouth `b` stands side by side with mouth `a`: heading the same way, and nearer than SIDE_BY_SIDE across `a`'s heading and along it. */
const sideBySide = (a: RailMouth, b: RailMouth): boolean => {
  const ux = Ops.cos(a.angle),
    uy = Ops.sin(a.angle),
    dx = b.x - a.x,
    dy = b.y - a.y
  return (
    Ops.cos(b.angle - a.angle) > SAME_WAY &&
    Math.abs(dx * ux + dy * uy) < SIDE_BY_SIDE &&
    Math.abs(dy * ux - dx * uy) < SIDE_BY_SIDE
  )
}

/**
 * The portal round mouths side by side (one, or a double track's two): heading their mean way, its
 * face wall on the outermost's, its mouth over all their centrelines (`railPortal`), its floor the
 * lowest rail head.
 */
const portalOver = (group: ReadonlyArray<RailMouth>): Standing => {
  const first = group[0]!,
    angle =
      group.length === 1
        ? first.angle
        : Ops.atan2(
            group.reduce((sum, m) => sum + Ops.sin(m.angle), 0),
            group.reduce((sum, m) => sum + Ops.cos(m.angle), 0),
          ),
    ux = Ops.cos(angle),
    uy = Ops.sin(angle),
    along = group.map((m) => (m.x - first.x) * ux + (m.y - first.y) * uy),
    across = group.map((m) => (m.y - first.y) * ux - (m.x - first.x) * uy),
    out = Math.max(...along),
    low = Math.min(...across),
    high = Math.max(...across),
    mid = (low + high) / 2
  return {
    x: first.x + ux * out - uy * mid,
    y: first.y + uy * out + ux * mid,
    z: Math.min(...group.map((m) => MAP.rail[m.line]!.z[m.end]!)) + RAIL_LIFT,
    angle,
    portal: railPortal(high - low),
  }
}

/**
 * A portal at each railway tunnel mouth, or one round the mouths of tracks side by side (a double
 * track's, which the map holds as two tunnels): mouths stand together where each stands side by
 * side with another of them (`sideBySide`).
 */
const railPortals = (): Array<Standing> => {
  const mouths = railMouths(),
    // Each mouth's group, by its first mouth's index: the mouths joined pair by pair.
    group = mouths.map((_, i) => i)
  const root = (i: number): number => (group[i] === i ? i : root(group[i]!))
  for (let i = 0; i < mouths.length; i++)
    for (let j = i + 1; j < mouths.length; j++)
      if (sideBySide(mouths[i]!, mouths[j]!))
        group[Math.max(root(i), root(j))] = Math.min(root(i), root(j))
  const groups = new Map<number, Array<RailMouth>>()
  mouths.forEach((mouth, i) => {
    const key = root(i)
    groups.set(key, [...(groups.get(key) ?? []), mouth])
  })
  return [...groups.values()].map(portalOver)
}

/** A portal at each railway tunnel mouth (`railPortals`), then a portal or a head wall at each road tunnel mouth the build baked one at (`MAP.derived.mouths`). Reads no map tile. */
export const standing = (): Array<Standing> => [
  ...railPortals(),
  ...MAP.derived.mouths.flatMap((mouth) => standOf(mouth) ?? []),
]

/** A track in a throat stands this near the last height read along it at most, m: one on another level is not its. */
const SAME_LEVEL = 3

/**
 * The floor in the throat of what stands at `at`, `deep` m long, as heights to read along it: over
 * map (x, y) near height `near` (m a.s.l.), the road's surface in its bore (`boreAt`), or the lowest
 * rail head of the tracks its mouth holds; undefined off them.
 */
const floorIn = (
  at: Standing,
  deep: number,
): ((x: number, y: number, near: number) => number | undefined) => {
  if (at.road !== undefined) return (x, y, near) => boreAt(x, y, near)?.floor
  const half = at.portal.mouth[0]![0],
    reach = (THICK + deep + half) ** 2,
    track = MAP.rail.flatMap(({ tunnel, pts, z }) =>
      tunnel === true
        ? z.slice(1).flatMap((zb, k) => {
            const [ax, ay, bx, by] = pts.slice(2 * k, 2 * k + 4) as [number, number, number, number]
            return segDist2(at.x, at.y, ax, ay, bx, by).d2 < reach
              ? [{ ax, ay, bx, by, za: z[k]!, zb }]
              : []
          })
        : [],
    )
  return (x, y, near) => {
    let floor: number | undefined
    for (const s of track) {
      const { d2, t } = segDist2(x, y, s.ax, s.ay, s.bx, s.by),
        head = s.za + (s.zb - s.za) * t + RAIL_LIFT
      if (d2 < half * half && Math.abs(head - near) < SAME_LEVEL)
        floor = Math.min(floor ?? head, head)
    }
    return floor
  }
}

/**
 * How steeply the floor of what stands at `at` falls into the hill over its throat, `deep` m long
 * (m a metre, 0 where it never lies under its height at the mouth): the least grade that, from the
 * mouth on, stays at or under it all along (read every metre, `floorIn`).
 */
const fallOf = (at: Standing, ux: number, uy: number, deep: number): number => {
  const floor = floorIn(at, deep)
  let near = at.z,
    fall = 0
  for (let d = THICK; d <= THICK + deep; d++) {
    near = floor(at.x - ux * d, at.y - uy * d, near) ?? near
    fall = Math.max(fall, (at.z - near) / d)
  }
  return fall
}

/**
 * What a portal or a head wall standing at `at` reads of the ground, on its first draw: the lower
 * of the terrain's heights under its face wall's ends (m a.s.l.), how far its throat runs in (as
 * baked, else until the hill stands over it), and how steeply its sill falls into the hill, so the
 * road or the track stays over it (`fallOf`).
 */
export const measured = (
  at: Standing,
): { readonly low: number; readonly throat: number; readonly fall: number } => {
  const ux = Ops.cos(at.angle),
    uy = Ops.sin(at.angle),
    throat = at.throat ?? throatOf(at.x, at.y, ux, uy, overThroat(at.z, at.portal), THROAT.longest)
  return {
    low: sidesLow(at.x, at.y, ux, uy, at.portal.half),
    throat,
    fall: fallOf(at, ux, uy, throat),
  }
}

/**
 * Every road tunnel's mouth of `roads` (the whole map's, `ids` their indices) under `buildings`
 * (the whole map's): an end of a road in a tunnel, not a building passage, that no other road in a
 * tunnel goes on from, inside the play area. Where the ground at the mouth already stands the
 * bore's clear height over the road's surface, the mouth is open, buried: its ramp is not in the
 * map's ground, so a face there would stand inside the ground. Its end of the tunnel is its road's
 * line from there, run on along the roads of its tunnel that go on from it (`linesIn`),
 * THROAT.longest m in, short of the tunnel's middle; where a house stands over the way there at its
 * level, the ground under its lowest corner less than the bore's clear height over the road (a
 * covered way, which the house hides as it hides a building passage), the mouth is open.
 * - A portal stands there where the ground over its tunnel (the roads in a tunnel joined end to end
 *   with it) rises somewhere along it to `leastCover` over the road: its arch rises as the
 *   railway's, or as far under that ground as its face wall leaves room for. Its throat runs in
 *   until the hill stands over it. Where its face wall would stand on another road (the mouth at a
 *   junction, a road crossing just in front of the hill) it stands back into the tunnel along its
 *   line, a metre at a time, until it stands clear, short of the tunnel's middle.
 * - Else an underpass's head wall stands at the mouth where the ground over its end rises to
 *   `leastWall`: its box runs in until the hill stands that high over the road, and must get there,
 *   so its top never stands over the bank it meets. It never stands back: in a bank lower than a
 *   portal's, the road in front of it would run under the ground.
 * A throat or a box never runs past the tunnel's middle nor onto a road or the track (`clearance`).
 * Elsewhere the mouth is open: the ground over its end lower than a head wall (a road under a
 * bridge, or under a cover the map's ground does not hold), or no room for either. The build bakes
 * them (src/tools/bake.ts): a mouth's tunnel, and the roads and the houses round it, reach past the
 * tiles round it.
 */
export const bakeMouths = (
  { ids, items }: Layer<Road>,
  buildings: ReadonlyArray<Building>,
): Array<MouthEntry> => {
  const tunnels = tunnelsOf(items),
    houses = housesNear(buildings)
  return mouthsOf(items, (road) => road.tunnel === true, isBored).map(
    ({ line, end, x, y, angle }) => {
      const road = items[line]!,
        bore = boreOf(road),
        lift = ROAD_LIFT[roadClassOf(road)],
        open = { road: ids[line]!, x, y, z: road.z[end]! + lift, angle, open: true as const }
      if (terrainZ(x, y) - open.z >= bore.clear) return open
      const tunnel = tunnels.get(line)!,
        { length, cover } = measure(items, tunnel),
        span = Math.min(THROAT.longest, length / 2),
        lines = linesIn(items, tunnel, line, end, span)
      if (housed(lines, span, bore.clear, houses(x, y, span))) return open
      // The first spot, from the road's end up to `setback` m in, where `shape` stands clear of the
      // roads round it and its throat runs `box` m in (at (x, y) heading out (ux, uy) on the floor
      // `floor`, m a.s.l., at most `most` m; undefined where it cannot stand there): the entry,
      // `kind` its own fields.
      const stand = <K extends object>(
        shape: Portal,
        kind: K,
        setback: number,
        box: (
          x: number,
          y: number,
          ux: number,
          uy: number,
          floor: number,
          most: number,
        ) => number | undefined,
      ) => {
        const print: Footprint = {
            face: {
              from: -CORNICE.proud,
              to: THICK + CORNICE.proud,
              half: shape.half + CORNICE.proud,
              top: shape.high + CORNICE.high,
            },
            throat: { from: THICK, half: shape.throat.half, top: shape.throat.high },
            arch: bore.half,
          },
          near = nearMouth(
            items,
            tunnel,
            x,
            y,
            Ops.cos(angle),
            Ops.sin(angle),
            // As far as one stood back its most, its throat and its face wall's side reach.
            setback + THICK + THROAT.longest + shape.half + 10,
          )
        const own = measure(items, [line]).length
        for (
          let back = 0;
          back === 0 || back <= Math.min(setback, own - 1, length / 2 - THICK - 1);
          back++
        ) {
          // Stood back, it faces out along the line over the MOUTH_CHORD m behind it.
          const at = inFrom(road, end, back),
            behind = inFrom(road, end, back + MOUTH_CHORD),
            heading = back === 0 ? angle : Ops.atan2(at.y - behind.y, at.x - behind.x),
            ux = Ops.cos(heading),
            uy = Ops.sin(heading),
            z = at.z + lift,
            most = Math.max(1, Math.min(THROAT.longest, Math.floor(length / 2 - THICK - back))),
            foot = wallFoot(at.x, at.y, ux, uy, shape.half, z),
            clear = clearance(near, at.x, at.y, z, ux, uy, foot, print)
          if (clear === undefined || clear < Math.min(THROAT.shortest, most)) continue
          const throat = box(at.x, at.y, ux, uy, z, Math.min(most, Math.floor(clear)))
          if (throat === undefined) continue
          return { road: ids[line]!, x: at.x, y: at.y, z, angle: heading, ...kind, throat, back }
        }
        return undefined
      }
      if (cover >= leastCover(road)) {
        const crown = crownUnder(bore, cover),
          portal = portalRound(bore, crown),
          placed = stand(portal, { crown }, SETBACK, (px, py, ux, uy, floor, most) =>
            throatOf(px, py, ux, uy, overThroat(floor, portal), most),
          )
        if (placed !== undefined) return placed
      }
      // A head wall's box runs in until the hill stands `leastWall` over the floor, and must get
      // there; it stands at the mouth or not at all. The bank is asked over the road's surface (its
      // profile and lift), the floor the box measures from.
      const least = leastWall(road)
      if (groundOver(lines, span) - lift >= least) {
        const placed = stand(
          headWall(bore),
          { head: true as const },
          0,
          (px, py, ux, uy, floor, most) => {
            const deep = throatOf(px, py, ux, uy, floor + least, most)
            return terrainZ(px - ux * (THICK + deep), py - uy * (THICK + deep)) >= floor + least
              ? deep
              : undefined
          },
        )
        if (placed !== undefined) return placed
      }
      return open
    },
  )
}
