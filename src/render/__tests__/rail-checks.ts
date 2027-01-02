// The checks rail.test.ts (the railway within 4 km of Monzone station) and rail.map-test.ts (the
// whole map's) share: the track, the level crossings' fixed parts and the tunnel portals as drawn.
import assert from "node:assert/strict"

import { segDist2 } from "../../sim/collide.ts"
import { inPlay, MAP, outlineDistance, RAIL_LIFT } from "../../sim/map/index.ts"
import { CROSSINGS } from "../../sim/rail/crossings.ts"
import { DRAWN_RUN, LINES, pointAt } from "../../sim/rail/lines.ts"
import { TRAINS } from "../../sim/rail/models.ts"
import { chunkOf } from "../chunks.ts"
import { BARRIER, ROAD_LIGHT } from "../crossings.ts"
import { boxOver, emptySink, linear, type Piece, type Sink, type Triangles } from "../geometry.ts"
import { atGradeY, terrainY, yOf } from "../ground.ts"
import { holding } from "../mouths/__tests__/mouth-checks.ts"
import { measured, type Standing, standing } from "../mouths/index.ts"
import { railPortal, THICK, THROAT } from "../mouths/shapes.ts"
import { inFrom } from "../mouths/tunnel-lines.ts"
import { PALETTE } from "../palette.ts"
import { bucketPieces } from "../pieces.ts"
import { railPieces } from "../rail.ts"
import { vectorsAround } from "../testing.ts"
import { linesOf, wholeVectors } from "./chunk-cut.ts"

/** Every piece of `list` drawn whole into one sink. */
const whole = (list: ReadonlyArray<Piece>): Sink => {
  const all = emptySink()
  for (const piece of list) piece.draw(() => all, 0, Math.max(0, piece.pts.length / 2 - 2))
  return all
}
type P3 = readonly [number, number, number]
/** A triangle's three corners, three space. */
export type Tri = readonly [P3, P3, P3]
/** Triangle `t` (its first value's index) of `tris`. */
const triAt = (tris: Triangles, t: number): Tri => {
  const p = tris.position
  return [
    [p[t]!, p[t + 1]!, p[t + 2]!],
    [p[t + 3]!, p[t + 4]!, p[t + 5]!],
    [p[t + 6]!, p[t + 7]!, p[t + 8]!],
  ]
}
/** The triangles of `tris` in colour `hex`. */
export const trianglesOf = (tris: Triangles, hex: number): Array<Tri> => {
  const [r, g, b] = linear(hex),
    found: Array<Tri> = []
  for (let t = 0; t < tris.position.length; t += 9)
    if (tris.color[t] === r && tris.color[t + 1] === g && tris.color[t + 2] === b)
      found.push(triAt(tris, t))
  return found
}
/**
 * Where a level line into the mouth of the portal standing at map (x, y), facing out of the hill
 * along `angle`, first meets a triangle of `tris`, from 1 m out of the hill, `b` m to the left of its
 * line at render height `h`: how far behind the face, m (Infinity where it meets none), and whether
 * that triangle is the tunnels' dark.
 */
export const intoMouth = (
  tris: Triangles,
  { x, y, angle }: { readonly x: number; readonly y: number; readonly angle: number },
  b: number,
  h: number,
): { readonly at: number; readonly dark: boolean } => {
  const ux = Math.cos(angle),
    uy = Math.sin(angle),
    o: P3 = [x + ux - uy * b, h, -(y + uy + ux * b)],
    d: P3 = [-ux, 0, uy],
    dark = linear(PALETTE.tunnelDark)
  const cross = (u: P3, v: P3): P3 => [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ]
  const dot = (u: P3, v: P3) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  const minus = (u: P3, v: P3): P3 => [u[0] - v[0], u[1] - v[1], u[2] - v[2]]
  let best = { at: Number.POSITIVE_INFINITY, dark: false }
  for (let t = 0; t < tris.position.length; t += 9) {
    // Möller–Trumbore: where the line crosses the triangle's plane, if inside it.
    const [a, p, q] = triAt(tris, t),
      e1 = minus(p, a),
      e2 = minus(q, a),
      pv = cross(d, e2),
      det = dot(e1, pv)
    if (Math.abs(det) < 1e-12) continue
    const tv = minus(o, a),
      u = dot(tv, pv) / det,
      qv = cross(tv, e1),
      v = dot(d, qv) / det,
      along = dot(e2, qv) / det
    if (u < 0 || v < 0 || u + v > 1 || along <= 0 || along - 1 >= best.at) continue
    best = {
      at: along - 1,
      dark:
        tris.color[t] === dark[0] && tris.color[t + 1] === dark[1] && tris.color[t + 2] === dark[2],
    }
  }
  return best
}
/** The render height of triangle `tri` over map (x, y), if it covers it (seen from above). */
export const heightIn = ([a, b, c]: Tri, x: number, y: number): number | undefined => {
  const z = -y,
    d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
  if (Math.abs(d) < 1e-12) return undefined
  const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
    l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d,
    l3 = 1 - l1 - l2
  return l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9 ? l1 * a[1] + l2 * b[1] + l3 * c[1] : undefined
}
/** The triangles of `tris`, as they lie in it, whose boxes come within `reach` m of map point (x, y) along either axis. */
const trianglesNear = (tris: Triangles, x: number, y: number, reach: number): Triangles => {
  const near = emptySink().solid,
    { position: p, color } = tris
  for (let t = 0; t < p.length; t += 9) {
    if (Math.max(p[t]!, p[t + 3]!, p[t + 6]!) < x - reach) continue
    if (Math.min(p[t]!, p[t + 3]!, p[t + 6]!) > x + reach) continue
    if (Math.max(p[t + 2]!, p[t + 5]!, p[t + 8]!) < -y - reach) continue
    if (Math.min(p[t + 2]!, p[t + 5]!, p[t + 8]!) > -y + reach) continue
    for (let k = t; k < t + 9; k++) {
      near.position.push(p[k]!)
      near.color.push(color[k]!)
    }
  }
  return near
}
/** A floor's points, map x and y with the floor's render height `h` there: none of `tris` lies over one, from the floor to 1 m over it (a car's or a train's lower half). */
export const checkFloorShows = (
  tris: ReadonlyArray<Tri>,
  floor: ReadonlyArray<{ readonly x: number; readonly y: number; readonly h: number }>,
  where: string,
): void => {
  for (const { x, y, h } of floor)
    for (const tri of tris) {
      const over = (heightIn(tri, x, y) ?? Number.NEGATIVE_INFINITY) - h
      assert.ok(
        over < 0.01 || over > 1,
        `${where}: its lining ${over.toFixed(2)} m over its floor at (${x.toFixed(1)}, ${y.toFixed(1)})`,
      )
    }
}
/** How far from a crossing its panel and what stands by it lie at most, m. */
const BOX = 16

/** How far map point (x, y) lies from crossing `b`'s road centreline near the box, and its half width. */
const offRoad = (b: number, x: number, y: number) => {
  const crossing = MAP.railway.crossings[b]!,
    { pts } = MAP.derived.crossings[b]!
  let d2 = Number.MAX_VALUE
  for (let k = 0; k + 3 < pts.length; k += 2)
    if (
      segDist2(crossing.x, crossing.y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!).d2 <
      BOX ** 2
    )
      d2 = Math.min(d2, segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!).d2)
  return { off: Math.sqrt(d2), half: MAP.roads[crossing.road]!.w / 2 }
}

/** How much farther than its crossings and tunnel mouths a part of the railway draws its pieces, m: past every part a crossing or a portal stands. */
const MARGIN = 100

/** A part of the map's railway, drawn: what the checks below visit. */
export interface Railway {
  /** The rail pieces within `MARGIN` of its crossings and mouths, drawn whole into one sink. */
  readonly all: Sink
  /** The road and river pieces round its crossings: those of the tiles within `MARGIN` of each (all of the map's for all of its railway). */
  readonly lines: ReadonlyArray<Piece>
  /** Its level crossings: indices into `MAP.railway.crossings` and `CROSSINGS`. */
  readonly crossings: ReadonlyArray<number>
  /** The track within `MARGIN` of it: indices into `MAP.rail`. */
  readonly rail: ReadonlyArray<number>
  /** Whether a crossing or a tunnel mouth at (x, y) is its. */
  readonly holds: (x: number, y: number) => boolean
}

/**
 * The railway whose crossings and tunnel mouths lie within `reach` m of `spot` (all of the map's
 * with no spot): drawing only the pieces within `MARGIN` farther, its crossings over the roads of
 * the tiles round them, a check of it reads only the tiles round it.
 */
export const railwayNear = (
  spot?: { readonly x: number; readonly y: number },
  reach = Infinity,
): Railway => {
  const holds = (x: number, y: number) =>
    spot === undefined || Math.hypot(x - spot.x, y - spot.y) <= reach
  const reaches = (pts: ReadonlyArray<number>) => {
    if (spot === undefined) return true
    const [minX, minY, maxX, maxY] = boxOver(pts)
    return (
      Math.hypot(
        Math.max(minX - spot.x, 0, spot.x - maxX),
        Math.max(minY - spot.y, 0, spot.y - maxY),
      ) <=
      reach + MARGIN
    )
  }
  // The roads and rivers round every crossing drawn: each lies over those within 16 m of it.
  const drawn = MAP.railway.crossings.filter(({ x, y }) => reaches([x, y])),
    lines = linesOf(spot === undefined ? wholeVectors() : vectorsAround(drawn, MARGIN))
  const pieces = railPieces(() => lines)
  return {
    all: whole(pieces.filter((piece) => reaches(piece.pts))),
    lines,
    crossings: [...MAP.railway.crossings.keys()].filter((b) =>
      holds(MAP.railway.crossings[b]!.x, MAP.railway.crossings[b]!.y),
    ),
    rail: [...MAP.rail.keys()].filter((i) => reaches(MAP.rail[i]!.pts)),
    holds,
  }
}

/** Nothing 3D stands in a crossing's carriageway (0.3 m in from its edges, which bend), and the ballast bed stops a metre short of it. */
export const checkCarriageways = ({ all, crossings }: Railway): void => {
  const solid = all.solid,
    ballast = linear(PALETTE.ballast)
  for (let t = 0; t < solid.position.length; t += 9) {
    const x = (solid.position[t]! + solid.position[t + 3]! + solid.position[t + 6]!) / 3,
      y = -(solid.position[t + 2]! + solid.position[t + 5]! + solid.position[t + 8]!) / 3
    const isBallast =
      solid.color[t] === ballast[0] &&
      solid.color[t + 1] === ballast[1] &&
      solid.color[t + 2] === ballast[2]
    for (const b of crossings) {
      const crossing = MAP.railway.crossings[b]!
      if ((x - crossing.x) ** 2 + (y - crossing.y) ** 2 >= BOX ** 2) continue
      const { off, half } = offRoad(b, x, y)
      assert.ok(
        off >= half - 0.3,
        `crossing ${b}: a solid triangle ${off.toFixed(2)} m from the road's centreline`,
      )
      if (isBallast)
        assert.ok(
          off >= half + 0.9,
          `crossing ${b}: ballast ${(off - half).toFixed(2)} m from the carriageway`,
        )
    }
  }
}

/** At each crossing the panel, its rails and the stop lines lie over the road ribbon drawn there. */
export const checkPanelsOverRoads = ({ all, crossings, lines }: Railway): void => {
  const byChunk = bucketPieces(lines)
  for (const b of crossings) {
    const crossing = MAP.railway.crossings[b]!,
      key = chunkOf(crossing.x, crossing.y),
      chunk = emptySink(),
      elsewhere = emptySink()
    const entries = byChunk.get(key) ?? []
    for (let n = 0; n < entries.length; n += 3)
      lines[entries[n]!]!.draw(
        (x, y) => (chunkOf(x, y) === key ? chunk : elsewhere),
        entries[n + 1]!,
        entries[n + 2]!,
      )
    const ribbon: Array<Tri> = []
    for (let t = 0; t < chunk.decal.position.length; t += 9) ribbon.push(triAt(chunk.decal, t))
    let over = 0
    for (const hex of [PALETTE.crossingPanel, PALETTE.railHead, PALETTE.marbleWhite])
      for (const tri of trianglesOf(all.decal, hex)) {
        // The middle and the corners pulled 5 cm toward it: what of this triangle shows.
        const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3,
          my = -(tri[0][2] + tri[1][2] + tri[2][2]) / 3
        if (Math.hypot(mx - crossing.x, my - crossing.y) > BOX) continue
        for (const [px, , pz] of tri) {
          const l = Math.hypot(mx - px, my + pz) || 1,
            x = px + ((mx - px) / l) * 0.05,
            y = -pz + ((my + pz) / l) * 0.05,
            h = heightIn(tri, x, y)!
          const road = Math.max(...ribbon.map((r) => heightIn(r, x, y) ?? -Infinity))
          if (road === -Infinity) continue
          assert.ok(h > road + 0.005, `crossing ${b}: ${(h - road).toFixed(3)} m over the road`)
          over++
        }
      }
    assert.ok(over >= 24, `crossing ${b}: ${over} corners checked over its road`)
  }
}

/** How far from a crossing a road's centre dash is looked for, m. */
const DASHES = 20

/**
 * No road's centre dash within `DASHES` m of a crossing lies under its panels; the roads drawn are
 * those whose points come within 25 m of one, where any such dash lies.
 */
export const checkDashes = ({ all, crossings, lines }: Railway): void => {
  const boxes = crossings.map((b) => MAP.railway.crossings[b]!)
  const near = lines.filter((piece) => {
    const [minX, minY, maxX, maxY] = boxOver(piece.pts)
    return boxes.some(
      ({ x, y }) => x >= minX - 25 && x <= maxX + 25 && y >= minY - 25 && y <= maxY + 25,
    )
  })
  const dashes = trianglesOf(whole(near).decal, PALETTE.marbleWhite).filter(([a]) =>
    boxes.some((c) => Math.hypot(a[0] - c.x, -a[2] - c.y) < DASHES),
  )
  assert.ok(dashes.length > 0, "dashes near the crossings")
  const panels = trianglesOf(all.decal, PALETTE.crossingPanel)
  for (const [a, b, c] of dashes) {
    const x = (a[0] + b[0] + c[0]) / 3,
      y = -(a[2] + b[2] + c[2]) / 3
    assert.ok(
      panels.every((p) => heightIn(p, x, y) === undefined),
      `a dash under a panel at ${x.toFixed(1)}, ${y.toFixed(1)}`,
    )
  }
}

/** On the longest straight at-grade segment of running track, a 0.6 m sleeper every 1.2 m and two 0.24 m rails. */
export const checkReadingWidths = ({ all, rail: track }: Railway): void => {
  let best = { length: 0, ax: 0, ay: 0, bx: 0, by: 0 }
  for (const i of track) {
    const rail = MAP.rail[i]!
    if (rail.kind !== undefined || rail.bridge === true || rail.tunnel === true) continue
    for (let k = 0; k + 3 < rail.pts.length; k += 2) {
      const [ax, ay, bx, by] = [rail.pts[k]!, rail.pts[k + 1]!, rail.pts[k + 2]!, rail.pts[k + 3]!]
      if (Math.hypot(bx - ax, by - ay) > best.length)
        best = { length: Math.hypot(bx - ax, by - ay), ax, ay, bx, by }
    }
  }
  assert.ok(best.length > 20, `a ${best.length.toFixed(1)} m straight`)
  const { ax, ay, bx, by, length } = best,
    tx = (bx - ax) / length,
    ty = (by - ay) / length
  const near = (hex: number) =>
    trianglesOf(all.decal, hex).filter((tri) =>
      tri.every(([x, , z]) => segDist2(x, -z, ax, ay, bx, by).d2 < 9),
    )
  const sleepers = near(PALETTE.sleeperConcrete),
    rails = near(PALETTE.railSteel)
  const covered = (tris: typeof sleepers, x: number, y: number) =>
    tris.some((tri) => heightIn(tri, x, y) !== undefined)
  // Along the centreline in 5 cm steps: runs of sleeper and of gap.
  const runs: Array<number> = []
  let last: boolean | undefined
  for (let s = 2; s < length - 2; s += 0.05) {
    const on = covered(sleepers, ax + tx * s, ay + ty * s)
    if (on === last) runs.push(runs.pop()! + 0.05)
    else runs.push(0.05)
    last = on
  }
  const inner = runs.slice(1, -1)
  assert.ok(inner.length >= 10, `${inner.length} sleepers and gaps`)
  for (const run of inner) assert.ok(Math.abs(run - 0.6) < 0.11, `a run of ${run.toFixed(2)} m`)
  // Across the track at its middle: each rail 0.24 m wide, 1.2 texels at the driving zoom's 5 a metre (at 0.18 they crawled).
  const mx = (ax + bx) / 2,
    my = (ay + by) / 2
  let width = 0
  for (let d = -1.5; d <= 1.5; d += 0.01)
    if (covered(rails, mx - ty * d, my + tx * d)) width += 0.01
  assert.ok(Math.abs(width - 0.48) < 0.03, `${width.toFixed(2)} m of rail across the track`)
}

/** People walk over the bed: its top stands 0.15 m or less over the terrain on 90 % of the line at grade, over more than `least` corners. */
export const checkBed = ({ all }: Railway, least: number): void => {
  const over: Array<number> = []
  for (const tri of trianglesOf(all.solid, PALETTE.ballast)) {
    const level = tri.every(([, y]) => Math.abs(y - tri[0][1]) < 0.1)
    if (!level) continue
    // In the play area: past its outline lies the drawn run (checkDrawnRuns), or the hill the map cuts a tunnel's bore off.
    for (const [x, y, z] of tri) if (inPlay(x, -z)) over.push(y - terrainY(x, -z))
  }
  over.sort((a, b) => a - b)
  assert.ok(over.length > least, `${over.length} corners of the bed's top`)
  const p90 = over[Math.floor(over.length * 0.9)]!
  assert.ok(p90 <= 0.15, `90 % of the top within ${p90.toFixed(3)} m over the terrain`)
}

/** Rail centres apart, m (the render's gauge). */
const GAUGE = 1.435

/**
 * Past each terminal of each of the map's lines on the map's edge (a terminus inside it has no run-out), over the drawn run out
 * of a tunnel, two rails drawn where its trains ride (`LINES`), every metre: within the map's bounds at the rail head's height,
 * past them (where the apron is the edge drawn on, and the drawn rails lie on it) anywhere over it. Returns the points checked.
 */
export const checkDrawnRuns = (): number => {
  const pieces = railPieces(() => [])
  let checked = 0
  for (const line of LINES)
    for (const [s0, way] of [[0, -1], ...(line.terminus ? [] : [[line.length, 1]])] as const) {
      const end = pointAt(line, s0)
      const near = pieces.filter((piece) => {
        const [minX, minY, maxX, maxY] = boxOver(piece.pts)
        const reach = DRAWN_RUN + 10
        return (
          minX <= end.x + reach &&
          maxX >= end.x - reach &&
          minY <= end.y + reach &&
          maxY >= end.y - reach
        )
      })
      const rails = trianglesOf(whole(near).decal, PALETTE.railSteel)
      const { minX, minY, maxX, maxY } = MAP.bounds
      for (let d = 0.5; d < DRAWN_RUN; d++) {
        const p = pointAt(line, s0 + way * d)
        if (p.tunnel) continue
        const inside = p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY
        for (const side of [-1, 1]) {
          const x = p.x - (side * GAUGE * Math.sin(p.angle)) / 2,
            y = p.y + (side * GAUGE * Math.cos(p.angle)) / 2
          const drawn = rails.flatMap((tri) => heightIn(tri, x, y) ?? [])
          assert.ok(
            drawn.some((h) => !inside || Math.abs(h - yOf(p.z)) < 0.1),
            `line ${line.index}, ${d} m past (${end.x}, ${end.y}): rails at ${drawn.map((h) => (h - yOf(p.z)).toFixed(2)).join(" ")} m off its rail head`,
          )
          checked++
        }
      }
    }
  return checked
}

/** The point `d` m in along line `pts` from its vertex `end` (its first or its last), and the way in there. */
const intoLine = (pts: ReadonlyArray<number>, end: number, d: number) => {
  const n = pts.length / 2,
    step = end === 0 ? 1 : -1
  let left = d
  for (let k = end; ; k += step) {
    const dx = pts[2 * (k + step)]! - pts[2 * k]!,
      dy = pts[2 * (k + step) + 1]! - pts[2 * k + 1]!,
      length = Math.hypot(dx, dy),
      last = k + 2 * step < 0 || k + 2 * step >= n
    if (length >= left || last) {
      const t = left / length
      return {
        x: pts[2 * k]! + dx * t,
        y: pts[2 * k + 1]! + dy * t,
        ux: dx / length,
        uy: dy / length,
      }
    }
    left -= length
  }
}

/**
 * A portal at each of its tunnel mouths inside the map (at least `least`), or one round two tracks
 * side by side (at least `sideBySide` of them), its mouth open: a level line into it over each
 * track's middle and either side, and over a train's top, meets nothing until the dark at its
 * throat's end (3 m or more in), none of it in front of the face nor a neighbour's face wall; the
 * track's rails run in under its lining, and no lining over them as far as its throat runs.
 */
export const checkPortals = (
  { all, rail: track, holds }: Railway,
  least: number,
  sideBySide = 0,
): void => {
  const tunnels = track.filter((i) => MAP.rail[i]!.tunnel === true),
    portals = standing().filter((s) => s.road === undefined),
    rails = trianglesOf(all.decal, PALETTE.railSteel),
    lining = trianglesOf(all.solid, PALETTE.stoneDark),
    wide = new Set<Standing>()
  let mouths = 0
  for (const i of tunnels) {
    const rail = MAP.rail[i]!
    for (const end of [0, rail.z.length - 1]) {
      const x = rail.pts[2 * end]!,
        y = rail.pts[2 * end + 1]!
      // A tunnel piece sharing the end lies as near as this one.
      const shared = tunnels.some((j) => {
        const o = MAP.rail[j]!
        return (
          j !== i && [0, o.z.length - 1].some((k) => o.pts[2 * k] === x && o.pts[2 * k + 1] === y)
        )
      })
      // Off the play area's outline, where the map cuts a tunnel (the Galleria del Lupacino at x 6700) and no mouth stands.
      if (!holds(x, y) || shared || outlineDistance(x, y) <= 0.5) continue
      mouths++
      const held = holding(portals, x, y),
        where = `the mouth at ${x}, ${y}`
      assert.ok(held !== undefined, `${where}: no portal`)
      if (held.at.portal.half > railPortal().half) wide.add(held.at)
      // Past the longest throat's end: what a line in meets first lies within it.
      const rail0 = yOf(rail.z[end]!),
        solid = trianglesNear(all.solid, x, y, 60)
      for (const [b, h] of [
        [0, 1],
        [1.5, 2],
        [-1.5, 2],
        [0, 5.5],
      ] as const) {
        const hit = intoMouth(solid, held.at, held.left + b, rail0 + h)
        assert.ok(
          hit.dark && hit.at >= THICK + THROAT.shortest - 1e-6,
          `${where}, ${b} m left at ${h} m over the rail head: met ${hit.dark ? "the dark" : "a wall"} ${hit.at.toFixed(2)} m in`,
        )
      }
      checkFloorShows(
        lining.filter(([a]) => Math.hypot(a[0] - x, -a[2] - y) < 60),
        Array.from({ length: THICK + measured(held.at).throat }, (_, k) => {
          const p = inFrom(rail, end, k + 1)
          return { x: p.x, y: p.y, h: yOf(p.z + RAIL_LIFT) }
        }),
        where,
      )
      // The track runs in under the lining: both rails at the rail head, 1–3.5 m in along its line.
      const head = yOf(rail.z[end]! + RAIL_LIFT),
        near = rails.filter(([a]) => Math.hypot(a[0] - x, -a[2] - y) < 15)
      for (const d of [1, 2, 3.5])
        for (const side of [-1, 1]) {
          const p = intoLine(rail.pts, end, d),
            drawn = near.flatMap(
              (tri) =>
                heightIn(tri, p.x - (p.uy * side * GAUGE) / 2, p.y + (p.ux * side * GAUGE) / 2) ??
                [],
            )
          assert.ok(
            drawn.some((h) => Math.abs(h - head) < 0.2),
            `${where}: rails at ${drawn.map((h) => (h - head).toFixed(2)).join(" ")} m off its rail head ${d} m in`,
          )
        }
    }
  }
  assert.ok(mouths >= least, `${mouths} mouths`)
  assert.ok(wide.size >= sideBySide, `${wide.size} portals round two tracks`)
}

/**
 * At its crossings (at least `least` approaches) each arm hinged on its housing's face and the road
 * light's black plate behind its lens, and every fixed part drawn clear of a train on its track.
 */
export const checkArms = ({ all, crossings, rail: track }: Railway, least: number): void => {
  const housings = trianglesOf(all.solid, PALETTE.barrierWhite),
    plates = trianglesOf(all.solid, PALETTE.signalBlack)
  let approaches = 0
  for (const b of crossings)
    for (const { pivot, entry, heading } of CROSSINGS[b]!.approaches) {
      approaches++
      const ux = Math.cos(heading),
        uy = Math.sin(heading)
      // Along the road from the pivot (into the box +) and right of the approach, for a three-space corner.
      const along = ([x, , z]: P3) => (x - pivot.x) * ux + (-z - pivot.y) * uy,
        right = ([x, , z]: P3) => (x - pivot.x) * uy - (-z - pivot.y) * ux
      const face = housings.filter((tri) =>
        tri.every(
          (p) =>
            Math.abs(along(p) + BARRIER.thick / 2 + 0.02) < 1e-6 &&
            right(p) > -1e-6 &&
            right(p) < 0.61,
        ),
      )
      assert.ok(face.length >= 2, "the housing's face 2 cm from the arm's, on the traffic's side")
      const road = atGradeY(entry.x, entry.y)
      assert.ok(
        face.some((tri) => tri.some(([, y]) => y < road + BARRIER.pivot)) &&
          face.some((tri) => tri.some(([, y]) => y > road + BARRIER.pivot)),
        "up past the pivot",
      )
      const plate = plates.filter((tri) =>
        tri.every(
          (p) =>
            along(p) < -BARRIER.thick / 2 &&
            along(p) > -(ROAD_LIGHT.proud - ROAD_LIGHT.deep / 2) &&
            Math.abs(right(p)) < 0.3,
        ),
      )
      const ys = plate.flatMap((tri) => tri.map(([, y]) => y))
      assert.ok(plate.length >= 2, "a plate between the arm and the lens")
      assert.ok(
        Math.min(...ys) < road + ROAD_LIGHT.up - ROAD_LIGHT.size / 2 &&
          Math.max(...ys) > road + ROAD_LIGHT.up + ROAD_LIGHT.size / 2,
        "as tall as the lens",
      )
    }
  assert.ok(approaches >= least, `${approaches} approaches`)
  // Every fixed part stands clear of a train: its half width and 0.15 m off every track centreline.
  const clear = TRAINS.atr220.width / 2 + 0.15,
    boxes = track.map((i) => [i, boxOver(MAP.rail[i]!.pts)] as const)
  for (const hex of [
    PALETTE.barrierWhite,
    PALETTE.signalBlack,
    PALETTE.signalPole,
    PALETTE.cabinetGrey,
  ])
    for (const tri of trianglesOf(all.solid, hex))
      for (const [x, , z] of tri)
        for (const [i, [minX, minY, maxX, maxY]] of boxes) {
          if (x < minX - clear || x > maxX + clear || -z < minY - clear || -z > maxY + clear)
            continue
          const rail = MAP.rail[i]!
          for (let k = 0; k + 3 < rail.pts.length; k += 2)
            assert.ok(
              segDist2(x, -z, rail.pts[k]!, rail.pts[k + 1]!, rail.pts[k + 2]!, rail.pts[k + 3]!)
                .d2 >=
                clear ** 2,
            )
        }
}
