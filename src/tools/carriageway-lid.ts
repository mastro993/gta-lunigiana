// The terrain kept off the at-grade roads' carriageways: once the grid is built, the drawn mesh
// (each cell split along its south-west to north-east diagonal, `terrainZ` in ground-model.ts) is
// brought under every at-grade road's level inside its carriageway. The claims core a road
// max(w / 2 + 2.3, 3) m out and blend the bank back past that (grid-claims.ts), but a 4 m cell the
// carriageway's edge crosses can have a far corner out in the blend: on a bank its triangle carried
// part of the bank's height onto the carriageway, and every wheel read it there (an at-grade road
// never dips under the terrain, `roadZ`), up to 1.9 m in on the SR445's bend (issue #211).
//
// Each carriageway is read as the game reads a road (`groundZ`): w / 2 round each segment, at its
// level along it, and round each vertex at the vertex's level (a bend's outer side, the road's ends).
// The game's road surface reaches a pad past w / 2 (`ROAD_PAD` in kinds.ts, 0.3 m), which the pass
// leaves to the terrain as it leaves the shoulder past it. Clipped against each triangle of the
// mesh, the triangle's corners that stand over the road come down by the smallest common share of
// their excess over it that brings the whole piece under it: the mesh and the road's level are both
// linear over a piece, so its corners bound it. So only the corners the mesh needs move, only down,
// and by no more than it needs, never under the road's level carried on to them; a corner a floor
// holds (`floors`) stays at it, the rest of its triangles at most at the road's level. A
// node lowered is rounded to the decimetre, as every node ships (`decimetre` in terrain.ts): the
// terrain ships within 0.05 m of the road's level, never further over it, but where a floor holds a
// corner (build-grid.ts gives them: the rail bed, a lake's edge, the ground round a level crossing
// or a joint). The roads are taken in turn on the grid as lowered, so where two carriageways
// overlap the lower road's level wins.
import { Ops } from "@typeonce/ritmo-math"

import { anchorNode, type DmGrid } from "./terrain.ts"

/**
 * An at-grade road as shipped: its flat polyline, its level per vertex and its carriageway's width,
 * m, and whether its first and its last end is a joint, where it goes on as a bridge or a tunnel.
 */
export interface Carriageway {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly w: number
  readonly joints?: readonly [boolean, boolean]
}

/**
 * Whether a point is an end of one of the `lifted` roads' lines (flat x, y pairs: the bridges and
 * the tunnels), to the decimetre the map ships them in: an at-grade road's end there is a joint.
 */
export const jointAt = (
  lifted: Iterable<ReadonlyArray<number>>,
): ((x: number, y: number) => boolean) => {
  const key = (x: number, y: number) => `${Math.round(x * 10)},${Math.round(y * 10)}`
  const ends = new Set<string>()
  for (const pts of lifted) {
    ends.add(key(pts[0]!, pts[1]!))
    ends.add(key(pts.at(-2)!, pts.at(-1)!))
  }
  return (x, y) => ends.has(key(x, y))
}

/**
 * How far round a joint (m) the pass leaves the ground as the build shapes it there: the deck's end
 * run (deck-ground.ts), the cells held behind a tunnel's mouth and the approaches' claims
 * (grid-claims.ts), which the walkers' way onto a deck, the traffic's lanes past its end walls and
 * the roads laid round a mouth read. The reach the map's tunnel check lays round each mouth.
 */
export const JOINT_REACH = 12

/** The joints of `roads` (their ends marked `joints`), flat x, y. */
export const carriagewayJoints = (
  roads: Iterable<Carriageway>,
): Array<readonly [number, number]> => {
  const out: Array<readonly [number, number]> = []
  for (const { pts, joints } of roads) {
    if (joints?.[0] === true) out.push([pts[0]!, pts[1]!])
    if (joints?.[1] === true) out.push([pts.at(-2)!, pts.at(-1)!])
  }
  return out
}

/** `road`'s carriageway, its ends marked where `joint` says it goes on as a bridge or a tunnel. */
export const withJoints = <R extends Carriageway>(
  road: R,
  joint: (x: number, y: number) => boolean,
): R => ({
  ...road,
  joints: [joint(road.pts[0]!, road.pts[1]!), joint(road.pts.at(-2)!, road.pts.at(-1)!)],
})

/**
 * A convex polygon (flat u, v pairs) less its part where `f(u, v) < 0`, `f` linear
 * (Sutherland–Hodgman against one edge).
 */
export const clipConvex = (
  poly: ReadonlyArray<number>,
  f: (u: number, v: number) => number,
): Array<number> => {
  const out: Array<number> = []
  for (let k = 0; k < poly.length; k += 2) {
    const u0 = poly[k]!,
      v0 = poly[k + 1]!,
      u1 = poly[(k + 2) % poly.length]!,
      v1 = poly[(k + 3) % poly.length]!
    const f0 = f(u0, v0),
      f1 = f(u1, v1)
    if (f0 >= 0) out.push(u0, v0)
    if (f0 >= 0 !== f1 >= 0) {
      const s = f0 / (f0 - f1)
      out.push(u0 + (u1 - u0) * s, v0 + (v1 - v0) * s)
    }
  }
  return out
}

/**
 * The drawn mesh's two triangles of a cell, in the cell's own (u, v) from its south-west corner:
 * the edges each keeps, and its corners (as offsets from the south-west one) with their
 * barycentric weights at (u, v).
 */
export const MESH_TRIANGLES: ReadonlyArray<{
  readonly edges: ReadonlyArray<(u: number, v: number) => number>
  readonly corners: ReadonlyArray<readonly [number, number, (u: number, v: number) => number]>
}> = [
  {
    edges: [(_u, v) => v, (u) => 1 - u, (u, v) => u - v],
    corners: [
      [0, 0, (u) => 1 - u],
      [1, 0, (u, v) => u - v],
      [1, 1, (_u, v) => v],
    ],
  },
  {
    edges: [(u) => u, (_u, v) => 1 - v, (u, v) => v - u],
    corners: [
      [0, 0, (_u, v) => 1 - v],
      [1, 1, (u) => u],
      [0, 1, (u, v) => v - u],
    ],
  },
]

/** The widest arc of a vertex's disc one side of its polygon spans, rad: 1/64 of the disc, so it reaches at most 0.5% past the disc. */
const ARC_STEP = Math.PI / 32

/** Excess under this, m, is none: the levels ship in decimetres. */
const EPS = 1e-6

/** A convex piece of a carriageway (flat x, y pairs) and the road's level over it, linear. */
export interface Piece {
  readonly poly: ReadonlyArray<number>
  readonly level: (x: number, y: number) => number
}

/**
 * `road`'s carriageway as the game reads it (`groundZ`), in convex pieces: w / 2 either side of each
 * segment at its level along it, and round each vertex at the vertex's level its half disc past an
 * end and the wedge on a bend's outer side, between the two segments' edges (polygons whose chords
 * touch the circle, so they hold the whole arc).
 */
export const carriagewayPieces = ({ pts, z, w }: Carriageway): Array<Piece> => {
  const half = w / 2,
    n = z.length,
    pieces: Array<Piece> = []
  /** The disc of radius `half` round (x, y) from direction angle `from` on for `sweep` rad (≤ π), at `zv`. */
  const arc = (x: number, y: number, from: number, sweep: number, zv: number) => {
    const steps = Math.max(1, Math.ceil(sweep / ARC_STEP)),
      step = sweep / steps,
      r = half / Ops.cos(step / 2)
    const poly = [x, y]
    for (let k = 0; k <= steps; k++)
      poly.push(x + r * Ops.cos(from + k * step), y + r * Ops.sin(from + k * step))
    pieces.push({ poly, level: () => zv })
  }
  /** The unit direction of segment k, or undefined where it has no length. */
  const direction = (k: number): readonly [number, number] | undefined => {
    const dx = pts[2 * k + 2]! - pts[2 * k]!,
      dy = pts[2 * k + 3]! - pts[2 * k + 1]!,
      len = Math.hypot(dx, dy)
    return len === 0 ? undefined : [dx / len, dy / len]
  }
  for (let k = 0; k + 1 < n; k++) {
    const d = direction(k)
    if (d === undefined) continue
    const ax = pts[2 * k]!,
      ay = pts[2 * k + 1]!,
      bx = pts[2 * k + 2]!,
      by = pts[2 * k + 3]!,
      za = z[k]!,
      zb = z[k + 1]!,
      len = Math.hypot(bx - ax, by - ay),
      nx = -d[1] * half,
      ny = d[0] * half
    pieces.push({
      poly: [ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, ax - nx, ay - ny],
      level: (x, y) => za + ((zb - za) * ((x - ax) * d[0] + (y - ay) * d[1])) / len,
    })
  }
  for (let k = 0; k < n; k++) {
    const x = pts[2 * k]!,
      y = pts[2 * k + 1]!,
      into = k > 0 ? direction(k - 1) : undefined,
      out = k + 1 < n ? direction(k) : undefined
    if (into === undefined && out === undefined) continue
    if (into === undefined || out === undefined) {
      // An end: the half disc past it.
      const [dx, dy] = into ?? [-out![0], -out![1]]
      arc(x, y, Ops.atan2(dy, dx) - Math.PI / 2, Math.PI, z[k]!)
      continue
    }
    // A bend: the wedge on its outer side, between the two segments' edges.
    const cross = into[0] * out[1] - into[1] * out[0],
      turn = Ops.atan2(Math.abs(cross), into[0] * out[0] + into[1] * out[1])
    if (turn < EPS) continue
    // Turning left, the outer edge is on the right and turns anticlockwise from the incoming one's.
    const [ex, ey] = cross > 0 ? [into[1], -into[0]] : [-out[1], out[0]]
    arc(x, y, Ops.atan2(ey, ex), turn, z[k]!)
  }
  return pieces
}

/**
 * Lowers the nodes of `g` so that no triangle of its drawn mesh stands over any of `roads` inside
 * its carriageway, as the file header says. `floors` gives the level a node may not be lowered under
 * (undefined: none). Returns each node lowered, by whole-grid index, with how far (negative), ascending.
 */
export const lidCarriageways = (
  g: DmGrid,
  roads: ReadonlyArray<Carriageway>,
  floors: (n: number) => number | undefined,
): Array<readonly [number, number]> => {
  const { cell, cols, rows, ax, ay } = g,
    [oi, oj] = anchorNode(g)
  const was = new Map<number, number>()
  // Scratch for a piece's three corners.
  const nodes = [0, 0, 0],
    zs = [0, 0, 0],
    refs = [0, 0, 0],
    excess = [0, 0, 0]
  /** Brings the mesh under `level` (linear) over the convex polygon `poly` (flat x, y). */
  const lid = (poly: ReadonlyArray<number>, level: (x: number, y: number) => number) => {
    const local = poly.map((c, k) => (c - (k % 2 === 0 ? ax : ay)) / cell)
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity
    for (let k = 0; k < local.length; k += 2) {
      u0 = Math.min(u0, local[k]!)
      u1 = Math.max(u1, local[k]!)
      v0 = Math.min(v0, local[k + 1]!)
      v1 = Math.max(v1, local[k + 1]!)
    }
    for (let fi = Math.floor(u0); fi <= Math.floor(u1); fi++)
      for (let fj = Math.floor(v0); fj <= Math.floor(v1); fj++) {
        const i = fi + oi,
          j = fj + oj
        if (i < 0 || j < 0 || i + 1 >= cols || j + 1 >= rows) continue
        for (const { edges, corners } of MESH_TRIANGLES) {
          // No closure and no tuple a triangle: they were 21 GB of Cesena's cut.
          let high = false
          for (let c = 0; c < 3; c++) {
            const corner = corners[c]!,
              n = (j + corner[1]) * cols + i + corner[0],
              z = g.dm[n]! / 10,
              ref = level(ax + (fi + corner[0]) * cell, ay + (fj + corner[1]) * cell)
            nodes[c] = n
            zs[c] = z
            refs[c] = ref
            excess[c] = Math.max(0, z - Math.max(ref, floors(n) ?? -Infinity))
            high ||= excess[c] !== 0
          }
          // No corner to bring down: most of the mesh lies at the road's level or under it.
          if (!high) continue
          let piece = local.map((c, k) => c - (k % 2 === 0 ? fi : fj))
          for (const f of edges) if (piece.length > 0) piece = clipConvex(piece, f)
          if (piece.length < 6) continue
          // The least share of each corner's excess that brings every corner of the piece under the road.
          let share = 0
          for (let k = 0; k < piece.length; k += 2) {
            const u = piece[k]!,
              v = piece[k + 1]!
            let over = 0,
              movable = 0
            for (let c = 0; c < 3; c++) {
              const w = corners[c]![2](u, v)
              over += w * (zs[c]! - refs[c]!)
              movable += w * excess[c]!
            }
            if (over > EPS && movable > EPS) share = Math.max(share, Math.min(1, over / movable))
          }
          if (share === 0) continue
          for (let c = 0; c < 3; c++) {
            if (excess[c] === 0) continue
            const n = nodes[c]!,
              dm = Math.round((zs[c]! - share * excess[c]!) * 10)
            if (dm >= g.dm[n]!) continue
            if (!was.has(n)) was.set(n, g.dm[n]! / 10)
            g.dm[n] = dm
          }
        }
      }
  }
  for (const road of roads) for (const { poly, level } of carriagewayPieces(road)) lid(poly, level)
  return [...was].sort((a, b) => a[0] - b[0]).map(([n, z]) => [n, g.dm[n]! / 10 - z] as const)
}
