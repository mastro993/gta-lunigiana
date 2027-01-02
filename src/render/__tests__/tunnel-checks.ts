// The checks tunnels.test.ts (the SR445's tunnel by Groppoli, the 196 m track east of Equi Terme,
// the 87 m path under the line at Equi Terme, Pieve San Lorenzo's underpass and Via Casola's
// building passage) and the tunnels map tests (every road tunnel of Lunigiana, Cesena and the L)
// share: a road in a tunnel drawn at its floor, its bore's dark walls under the hill
// along both its sides, a portal or a head wall clear of every other road at every mouth the hill
// stands over, or a reason for none (where they stand: src/render/mouths/__tests__/mouth-checks.ts;
// as drawn: portal-checks.ts), a passage's road on under its house.
import assert from "node:assert/strict"

import { segDist2 } from "../../sim/collide.ts"
import { ROAD_LIFT } from "../../sim/map/ground.ts"
import { MAP, type Road, roadClassOf } from "../../sim/map/index.ts"
import { isBored } from "../../sim/map/kinds.ts"
import { tileLamps, tileVectors } from "../../sim/map/tiles.ts"
import { chunkTiles } from "../chunk-tiles.ts"
import { CHUNKS, chunkOf } from "../chunks.ts"
import { DRAPE_POKE } from "../drape.ts"
import { boxOver, emptySink } from "../geometry.ts"
import { terrainY, yOf } from "../ground.ts"
import { bridgeHex, roadHex, roadPieces } from "../lines.ts"
import { leftOf, mitre } from "../mitre.ts"
import {
  checkClear,
  checkHeadWallStands,
  checkPortalStands,
  checkStoodBack,
  mouthsOf,
  type Open,
  whyOpen,
} from "../mouths/__tests__/mouth-checks.ts"
import { boreOf } from "../mouths/shapes.ts"
import { PALETTE } from "../palette.ts"
import { Pieces } from "../pieces.ts"
import type { Vectors } from "../testing.ts"
import { assertChunkCut, wholeBuild } from "./chunk-cut.ts"
import { checkHeadWall, checkNoPortal, checkPortal, drawn } from "./portal-checks.ts"
import { heightIn, type Tri, trianglesOf } from "./rail-checks.ts"

/** Points every `step` m along `road`'s line (its ends left out), each with the road's profile there, m a.s.l. */
const along = (
  road: Road,
  step: number,
): Array<{ readonly x: number; readonly y: number; readonly z: number }> => {
  const out = []
  for (let k = 0; k + 1 < road.z.length; k++) {
    const ax = road.pts[2 * k]!,
      ay = road.pts[2 * k + 1]!,
      bx = road.pts[2 * k + 2]!,
      by = road.pts[2 * k + 3]!,
      n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / step))
    for (let j = 1; j < n; j++) {
      const t = j / n
      out.push({
        x: ax + (bx - ax) * t,
        y: ay + (by - ay) * t,
        z: road.z[k]! + (road.z[k + 1]! - road.z[k]!) * t,
      })
    }
  }
  return out
}

/** The cells (m) the ribbon checks bucket triangles in. */
const CELL = 2

/** `tris` bucketed in CELL m cells by their boxes, seen from above: a lookup of those that may cover map point (x, y). */
const bucketed = (tris: ReadonlyArray<Tri>): ((x: number, y: number) => ReadonlyArray<Tri>) => {
  const cells = new Map<string, Array<Tri>>()
  for (const tri of tris) {
    const xs = tri.map(([x]) => x),
      ys = tri.map(([, , z]) => -z)
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++)
      for (
        let j = Math.floor(Math.min(...ys) / CELL);
        j <= Math.floor(Math.max(...ys) / CELL);
        j++
      ) {
        const key = `${i},${j}`
        const list = cells.get(key)
        if (list === undefined) cells.set(key, [tri])
        else list.push(tri)
      }
  }
  return (x, y) => cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []
}

/**
 * Road `road` in a tunnel has its ribbon along its whole line at its floor, as the sim stands
 * wheels and feet on it (its profile and `ROAD_LIFT`, never the hill over it): every 0.5 m along
 * it (a bend's mitre skews the ribbon within about a metre of the vertex, between 2 m samples), a
 * triangle of its surface's colour covers the centreline, 2 cm or less off that height. Returns how
 * many points it checked.
 */
export const checkRibbon = (road: Road): number => {
  const pieces = roadPieces(road)
  assert.ok(pieces.length > 0, `road ${road.id} in a tunnel: no piece drawn`)
  const near = bucketed(trianglesOf(drawn(pieces[0]!).decal, roadHex(road))),
    lift = ROAD_LIFT[roadClassOf(road)]
  const points = along(road, 0.5)
  for (const { x, y, z } of points) {
    const floor = yOf(z + lift),
      heights = near(x, y).flatMap((tri) => heightIn(tri, x, y) ?? [])
    assert.ok(
      heights.some((h) => Math.abs(h - floor) <= 0.02),
      `road ${road.id} in a tunnel: no ribbon at its floor at (${x.toFixed(1)}, ${y.toFixed(1)}): ${heights.map((h) => (h - floor).toFixed(2)).join(", ") || "none"}`,
    )
  }
  return points.length
}

/** The step (m) of the lattice `checkLaid` reads, on the terrain mesh's grid: its nodes and folds among the points. */
const LATTICE = 0.25

/** How far round each mouth (m) `checkTunnels` checks the roads at grade lie over the terrain: past the cells held behind it. */
const LAID_REACH = 12

/**
 * The highest step (m) in ribbon `tris` (three space) within `reach` m of map point (x, y), and
 * where: a corner of one of them lying on another's side, seen from above, off that side's height
 * there, a crack the terrain shows through (`drape` once cut a triangle along a side the triangle
 * across it drew straight). Not at a corner of a triangle that turns clockwise seen from above: there
 * a sharp bend's mitre folds the ribbon back over itself, its inner corner behind the section before
 * it, and the quads before and after overlap, with no crack between them (Cesena's service road
 * 775633106 at (17075.4, -20861.8), folded 0.1 m).
 */
const stepIn = (
  tris: ReadonlyArray<Tri>,
  x: number,
  y: number,
  reach: number,
): { readonly by: number; readonly at: string } => {
  const near = bucketed(tris),
    folded = new Set(
      tris
        .filter(([a, b, c]) => (b[0] - a[0]) * (a[2] - c[2]) - (a[2] - b[2]) * (c[0] - a[0]) < 0)
        .flatMap((tri) => tri.map(([vx, , vz]) => `${vx},${vz}`)),
    )
  let worst = { by: 0, at: "none" }
  for (const tri of tris)
    for (const [vx, vh, vz] of tri) {
      const vy = -vz
      if (Math.hypot(vx - x, vy - y) > reach || folded.has(`${vx},${vz}`)) continue
      for (const other of near(vx, vy))
        for (let k = 0; k < 3; k++) {
          const [px, ph, pz] = other[k]!,
            [qx, qh, qz] = other[(k + 1) % 3]!,
            ex = qx - px,
            ey = -(qz - pz),
            l2 = ex * ex + ey * ey,
            t = ((vx - px) * ex + (vy + pz) * ey) / l2
          if (l2 === 0 || t <= 1e-6 || t >= 1 - 1e-6) continue
          if (Math.abs(ex * (vy + pz) - ey * (vx - px)) > 1e-6 * Math.sqrt(l2)) continue
          // Only across the side: where a sharp bend's mitre folds a ribbon over itself, its quads
          // overlap, each on its own section's level.
          const side = (sx: number, sy: number) => ex * (sy + pz) - ey * (sx - px),
            [ox, , oz] = other[(k + 2) % 3]!,
            cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3,
            cy = -(tri[0][2] + tri[1][2] + tri[2][2]) / 3
          if (side(cx, cy) * side(ox, -oz) >= 0) continue
          const by = Math.abs(vh - (ph + (qh - ph) * t))
          if (by > worst.by) worst = { by, at: `at (${vx.toFixed(2)}, ${vy.toFixed(2)})` }
        }
    }
  return worst
}

/**
 * Round map point (x, y), within `reach` m, the roads at grade among `roads` lie over the terrain
 * mesh and their painted lines over them: at every point of a LATTICE m lattice on the mesh's grid
 * within a road's carriageway (0.1 m in from its edges) that the road's ribbon covers, the mesh
 * stands no more than `DRAPE_POKE` over that ribbon as drawn, and wherever one of its lines is
 * drawn, the line stands 1 cm or more over it; and no ribbon steps where its triangles meet
 * (`stepIn`). A ribbon read at its corners alone stood 0.56 m under the mesh on the footway
 * 1462688623 by the west mouth of Sarzana's service tunnel 376037643, and the centre line of
 * Fivizzano's SS63 sank 0.13 m under its ribbon by the west mouth of its underpass 145347886.
 * Returns how many points it checked.
 */
export const checkLaid = (
  roads: ReadonlyArray<Road>,
  x: number,
  y: number,
  reach: number,
): number => {
  const laid = roads.flatMap((road) => {
    if (road.bridge === true || road.tunnel === true) return []
    // Its segments within reach and 20 m on, drawn as a chunk draws them: those past them, which it
    // draws for their mitres, lie beyond the points checked.
    const piece = roadPieces(road)[0]!,
      pts = piece.pts
    let k0 = -1,
      k1 = -1
    for (let k = 0; 2 * k + 3 < pts.length; k++)
      if (
        segDist2(x, y, pts[2 * k]!, pts[2 * k + 1]!, pts[2 * k + 2]!, pts[2 * k + 3]!).d2 <=
        (reach + road.w / 2 + 20) ** 2
      ) {
        if (k0 < 0) k0 = k
        k1 = k
      }
    if (k0 < 0) return []
    const sink = emptySink()
    piece.draw(() => sink, k0, k1)
    const ribbon = trianglesOf(sink.decal, roadHex(road))
    return [
      {
        road,
        step: stepIn(ribbon, x, y, reach),
        ribbon: bucketed(ribbon),
        lines: bucketed(trianglesOf(sink.decal, PALETTE.marbleWhite)),
      },
    ]
  })
  const step = laid.reduce(
    (worst, { road, step }) =>
      step.by > worst.by ? { by: step.by, at: `${road.cls} ${road.id} ${step.at}` } : worst,
    { by: 0, at: "none" },
  )
  const { x0, y0 } = MAP.heightmap
  let points = 0,
    poke = { by: 0, at: "" },
    sunk = { by: 0, at: "" }
  for (
    let px = x0 + Math.ceil((x - reach - x0) / LATTICE) * LATTICE;
    px <= x + reach;
    px += LATTICE
  )
    for (
      let py = y0 + Math.ceil((y - reach - y0) / LATTICE) * LATTICE;
      py <= y + reach;
      py += LATTICE
    ) {
      if (Math.hypot(px - x, py - y) > reach) continue
      const where = `at (${px.toFixed(2)}, ${py.toFixed(2)})`
      for (const { road, ribbon, lines } of laid) {
        let inside = false
        for (let k = 0; k + 3 < road.pts.length && !inside; k += 2)
          inside =
            segDist2(px, py, road.pts[k]!, road.pts[k + 1]!, road.pts[k + 2]!, road.pts[k + 3]!)
              .d2 <=
            (road.w / 2 - 0.1) ** 2
        const own = ribbon(px, py).flatMap((tri) => heightIn(tri, px, py) ?? [])
        if (own.length === 0) continue
        const top = Math.max(...own)
        if (inside) {
          points++
          const by = terrainY(px, py) - top
          if (by > poke.by) poke = { by, at: `${road.cls} ${road.id} ${where}` }
        }
        for (const line of lines(px, py).flatMap((tri) => heightIn(tri, px, py) ?? [])) {
          const by = top + 0.01 - line
          if (by > sunk.by) sunk = { by, at: `${road.cls} ${road.id} ${where}` }
        }
      }
    }
  assert.ok(
    poke.by <= DRAPE_POKE + 1e-3 && sunk.by <= 1e-3 && step.by <= 1e-3,
    `round (${x.toFixed(1)}, ${y.toFixed(1)}): the terrain ${poke.by.toFixed(3)} m over the ribbon of ${poke.at || "none"}; a painted line ${(0.01 - sunk.by).toFixed(3)} m over its ribbon, on ${sunk.at || "none"}; a step of ${step.by.toFixed(3)} m in the ribbon of ${step.at}`,
  )
  return points
}

/** Whether triangle `tri` (three space) holds point `p`, within 1 cm of its plane. */
const holds = ([a, b, c]: Tri, p: readonly [number, number, number]): boolean => {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
    w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
  const dot = (x: ReadonlyArray<number>, y: ReadonlyArray<number>) =>
    x[0]! * y[0]! + x[1]! * y[1]! + x[2]! * y[2]!
  const uu = dot(u, u),
    uv = dot(u, v),
    vv = dot(v, v),
    wu = dot(w, u),
    wv = dot(w, v),
    det = uu * vv - uv * uv
  if (det < 1e-9) return false
  const s = (vv * wu - uv * wv) / det,
    t = (uu * wv - uv * wu) / det,
    off = w.map((x, i) => x - s * u[i]! - t * v[i]!)
  return s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6 && Math.hypot(...off) < 0.01
}

/** Whether segment k of `road`, its bore's walls `half` m either side, is shorter than the corners inside the bends at its ends are set back along it: no wall fits there, nor meets the next one's. */
const cramped = (road: Road, half: number, k: number): boolean => {
  if (k < 0 || k + 1 >= road.z.length) return false
  const back = (v: number): number => {
    if (v === 0 || v === road.z.length - 1) return 0
    const [ax, ay] = leftOf(road.pts, v - 1),
      [bx, by] = leftOf(road.pts, v)
    return half * Math.tan(Math.acos(Math.min(1, ax * bx + ay * by)) / 2)
  }
  const length = Math.hypot(
    road.pts[2 * k + 2]! - road.pts[2 * k]!,
    road.pts[2 * k + 3]! - road.pts[2 * k + 1]!,
  )
  return length < back(k) + back(k + 1)
}

/**
 * Road `road` in a tunnel draws its bore's walls, dark, in the buried layer, and nothing solid: so
 * nothing of it under the hill casts a shadow, as the hill over it casts none. None for a building
 * passage, whose house stands over it. Every edge of them stands 0.2 m or more under the terrain
 * (sampled every 0.1 m: they never stand out of the hill, between their corners as at them), and
 * they stand on both sides of the road all along it (Decision 3): every 2 m along each side, where
 * the terrain stands 0.5 m or more over the road's floor, a wall holds the point at the floor's
 * height, and round each bend they meet, but where it is `cramped`. Returns how many wall triangles it draws.
 */
export const checkBore = (road: Road): number => {
  const sinks = roadPieces(road).slice(1).map(drawn),
    buried = sinks.map((sink) => sink.buried)
  assert.ok(
    sinks.every((sink) => sink.solid.empty),
    `road ${road.id} in a tunnel: nothing in the solid layer, which casts shadows`,
  )
  const all = buried.flatMap((tris) => trianglesOf(tris, PALETTE.tunnelDark))
  assert.equal(
    all.length,
    buried.reduce((n, tris) => n + tris.position.length / 9, 0),
    `road ${road.id} in a tunnel: nothing but its dark walls`,
  )
  for (const tri of all)
    for (let i = 0; i < 3; i++) {
      const p = tri[i]!,
        q = tri[(i + 1) % 3]!,
        n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.1))
      for (let j = 0; j <= n; j++) {
        const x = p[0] + ((q[0] - p[0]) * j) / n,
          h = p[1] + ((q[1] - p[1]) * j) / n,
          y = -(p[2] + ((q[2] - p[2]) * j) / n)
        assert.ok(
          h <= terrainY(x, y) - 0.2 + 1e-6,
          `road ${road.id}: a wall ${(h - terrainY(x, y)).toFixed(2)} m over the terrain at (${x.toFixed(1)}, ${y.toFixed(1)})`,
        )
      }
    }
  if (!isBored(road)) return all.length
  const { half } = boreOf(road),
    lift = ROAD_LIFT[roadClassOf(road)],
    near = bucketed(all)
  for (let k = 0; k + 1 < road.z.length; k++) {
    if ([k - 1, k, k + 1].some((s) => cramped(road, half, s))) continue
    const ax = road.pts[2 * k]!,
      ay = road.pts[2 * k + 1]!,
      dx = road.pts[2 * k + 2]! - ax,
      dy = road.pts[2 * k + 3]! - ay,
      l = Math.hypot(dx, dy),
      n = Math.max(2, Math.ceil(l / 2))
    for (let j = 1; j < n; j++)
      for (const side of [-1, 1]) {
        const x = ax + (dx * j) / n - (dy / l) * half * side,
          y = ay + (dy * j) / n + (dx / l) * half * side,
          floor = yOf(road.z[k]! + ((road.z[k + 1]! - road.z[k]!) * j) / n + lift)
        if (terrainY(x, y) - floor < 0.5) continue
        // Inside a bend the walls stop where they meet: past that the point lies in the next segment's stretch of the bore.
        const inNext = road.z.some(
          (_, s) =>
            s !== k &&
            s + 1 < road.z.length &&
            segDist2(
              x,
              y,
              road.pts[2 * s]!,
              road.pts[2 * s + 1]!,
              road.pts[2 * s + 2]!,
              road.pts[2 * s + 3]!,
            ).d2 <
              (half - 0.01) ** 2,
        )
        if (inNext) continue
        assert.ok(
          near(x, y).some((tri) => holds(tri, [x, floor, -y])),
          `road ${road.id} in a tunnel: no wall at (${x.toFixed(1)}, ${y.toFixed(1)}), ${(terrainY(x, y) - floor).toFixed(1)} m under the hill`,
        )
      }
  }
  // Round a bend the walls of the two segments meet at its mitred corner: with no gap on its outside, which the earth section shows.
  for (let k = 1; k + 1 < road.z.length; k++)
    for (const side of [k - 1, k].some((s) => cramped(road, half, s)) ? [] : [-1, 1]) {
      const [nx, ny] = mitre(road.pts, road.z.length, k),
        x = road.pts[2 * k]! + nx * half * side,
        y = road.pts[2 * k + 1]! + ny * half * side
      if (terrainY(x, y) - yOf(road.z[k]! + lift) < 0.5) continue
      // All the road's: a corner on the edge of a bucket's cell has one wall's in the next.
      const past = all
        .filter((tri) => tri.some((p) => Math.hypot(p[0] - x, -p[2] - y) < 1e-3))
        .flatMap((tri) => tri.map((p) => (p[0] - x) * ny + (p[2] + y) * nx))
      assert.ok(
        Math.min(...past) < -1e-3 && Math.max(...past) > 1e-3,
        `road ${road.id} in a tunnel: its walls meet at its bend by (${x.toFixed(1)}, ${y.toFixed(1)})`,
      )
    }
  return all.length
}

/** What a region's road tunnels are, which its map test pins so that a change to them shows. */
interface TunnelCounts {
  /** Roads in a tunnel, the building passages among them, and how long they are together, whole metres. */
  readonly tunnels: number
  readonly passages: number
  readonly metres: number
  /** The triangles of their bores' walls. */
  readonly walls: number
  /** The tunnels' mouths, the portals at those the hill stands over and the head walls at those under a lower bank. */
  readonly mouths: number
  readonly portals: number
  readonly heads: number
  /** The open mouths (`whyOpen`): buried, under a house, under ground lower than a head wall, with no room for either. */
  readonly buried: number
  readonly housed: number
  readonly low: number
  readonly crowded: number
}

/** The chunks over the map box (minX, minY)–(maxX, maxY). */
const chunksOver = (minX: number, minY: number, maxX: number, maxY: number): Array<number> => {
  const lo = chunkOf(minX, minY),
    hi = chunkOf(maxX, maxY),
    out = []
  for (let cy = Math.floor(lo / CHUNKS.x); cy <= Math.floor(hi / CHUNKS.x); cy++)
    for (let cx = lo % CHUNKS.x; cx <= hi % CHUNKS.x; cx++) out.push(cy * CHUNKS.x + cx)
  return out
}

/**
 * Checks every road tunnel of the map the sim has loaded (`whole`: all its vectors): each road in a
 * tunnel draws its ribbon at its floor and its bore's walls under the hill, along both its sides
 * (none through a building passage); the build baked its mouths (`MAP.derived.mouths`) as `mouthsOf`
 * finds them, every one and no other, each portal at its road's end or stood back along its line,
 * each head wall at its end; at each with a portal the portal faces out of the hill in the road
 * bridges' colour, at each with a head wall the head wall's opening faces out of its bank at the
 * bore's width and clear height, in that colour, its top under the bank, and either stands on no
 * other road nor the track (`checkClear`); at each open one no portal stands, for a reason
 * `whyOpen` finds by geometry; round each, LAID_REACH m, the roads at grade lie over the terrain and
 * their painted lines over them (`checkLaid`: the ground behind a mouth is held at the bore's floor,
 * as much as 7 m under the roads over a shallow bore). Returns the counts.
 */
export const checkTunnels = (whole: Vectors): TunnelCounts => {
  const { roads } = whole,
    tunnels = roads.items.flatMap((road, k) =>
      road.tunnel === true ? [[road, roads.ids[k]!] as const] : [],
    )
  let metres = 0,
    walls = 0
  for (const [road] of tunnels) {
    checkRibbon(road)
    const sides = checkBore(road)
    if (road.passage === true) assert.equal(sides, 0, `building passage ${road.id}: no walls`)
    walls += sides
    for (let k = 2; k < road.pts.length; k += 2)
      metres += Math.hypot(road.pts[k]! - road.pts[k - 2]!, road.pts[k + 1]! - road.pts[k - 1]!)
  }
  // Every mouth the build baked is one, and every one is baked, in the roads' order.
  const held = new Set(tunnels.map(([, id]) => id)),
    found = mouthsOf(roads).filter(({ road }) => held.has(road)),
    baked = MAP.derived.mouths.filter(({ road }) => held.has(road))
  assert.deepEqual(
    baked.map(({ road }) => road),
    found.map(({ road }) => road),
    "the baked mouths are the tunnels' mouths",
  )
  let portals = 0,
    heads = 0
  const open: Record<Open, number> = { buried: 0, housed: 0, low: 0, crowded: 0 }
  // The roads at grade by the 64 m cells their boxes meet, for the ones round each mouth.
  const cells = new Map<string, Array<Road>>()
  for (const road of roads.items) {
    if (road.bridge === true || road.tunnel === true) continue
    const xs = road.pts.filter((_, k) => k % 2 === 0),
      ys = road.pts.filter((_, k) => k % 2 === 1)
    for (let i = Math.floor(Math.min(...xs) / 64); i <= Math.floor(Math.max(...xs) / 64); i++)
      for (let j = Math.floor(Math.min(...ys) / 64); j <= Math.floor(Math.max(...ys) / 64); j++) {
        const list = cells.get(`${i},${j}`)
        if (list === undefined) cells.set(`${i},${j}`, [road])
        else list.push(road)
      }
  }
  for (const [n, mouth] of baked.entries()) {
    const end = found[n]!,
      road = MAP.roads[mouth.road]!,
      line = roads.items[roads.ids.indexOf(mouth.road)]!,
      back = "back" in mouth ? mouth.back : 0
    const round = new Set<Road>()
    for (let i = Math.floor((mouth.x - 40) / 64); i <= Math.floor((mouth.x + 40) / 64); i++)
      for (let j = Math.floor((mouth.y - 40) / 64); j <= Math.floor((mouth.y + 40) / 64); j++)
        for (const near of cells.get(`${i},${j}`) ?? []) round.add(near)
    checkLaid([...round], mouth.x, mouth.y, LAID_REACH)
    if (back === 0) {
      assert.deepEqual([mouth.x, mouth.y], [end.x, end.y], `road ${road.id}'s mouth`)
      assert.ok(
        Math.abs(mouth.angle - end.angle) < 1e-9,
        `the mouth at ${mouth.x}, ${mouth.y} heads out of the hill`,
      )
    } else checkStoodBack(line, end, mouth, back)
    if ("crown" in mouth) {
      checkPortalStands(line, mouth)
      checkPortal(line, mouth, bridgeHex(road))
      checkClear(roads, end, mouth)
      portals++
    } else if ("head" in mouth) {
      checkHeadWallStands(line, mouth)
      checkHeadWall(line, mouth, bridgeHex(road))
      checkClear(roads, end, mouth)
      heads++
    } else {
      checkNoPortal(mouth.x, mouth.y)
      open[whyOpen(whole, end)]++
    }
  }
  return {
    tunnels: tunnels.length,
    passages: tunnels.filter(([road]) => road.passage === true).length,
    metres: Math.round(metres),
    walls,
    mouths: baked.length,
    portals,
    heads,
    ...open,
  }
}

/**
 * Checks that the chunks over each road in a tunnel of the map the sim has loaded (`whole`: all its
 * vectors), 60 m round, built from the pieces of the map's tiles, keep exactly their cut of a
 * whole-map build. Not asked of Lunigiana, whose every chunk rail.map-test.ts checks.
 */
export const checkTunnelChunks = (whole: Vectors): void => {
  const plan = chunkTiles(),
    pieces = new Pieces(plan),
    build = wholeBuild(whole)
  for (const [t, key] of plan.keys.entries()) pieces.provide(t, tileVectors(key), tileLamps(key))
  // Each chunk once, by the tile that owns it: a call draws the whole build's pieces near its
  // chunks whole (a long river's, for every tunnel along it), so the tunnels' chunks go a tile's
  // at a time rather than a tunnel's.
  const wanted = new Set<number>()
  for (const road of whole.roads.items) {
    if (road.tunnel !== true) continue
    const [minX, minY, maxX, maxY] = boxOver(road.pts)
    for (const key of chunksOver(minX - 60, minY - 60, maxX + 60, maxY + 60)) wanted.add(key)
  }
  assert.ok(wanted.size > 0, "some chunk over a tunnel")
  for (const chunks of Map.groupBy(wanted, (key) => plan.owner[key]!).values())
    assertChunkCut(build, pieces, chunks)
}
