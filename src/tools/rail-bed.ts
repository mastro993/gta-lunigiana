// The rail's level in the terrain: the tracks only the CTR has take the level of the nearest
// running track (the old yards lie level with the line), and a last pass brings the terrain under
// every at-grade centreline to the rail, so a train riding the profile never meets ground above it
// (roads that keep their cells beside the line left 0.75 m of terrain over the rail by Via Riolo)
// and the track never hangs over a hole.
import type { RailF } from "./features.ts"
import { type V } from "./geometry.ts"
import { keepSamples, resample, type Profile } from "./profile-fit.ts"
import { segIndex } from "./spatial-index.ts"
import { anchorNode, slotOf, type Grid } from "./terrain.ts"

/** A piece as written to the map: its vertices plus the profile samples where the elevation bends. */
export interface Dense {
  readonly pts: ReadonlyArray<V>
  readonly z: ReadonlyArray<number>
}

/** Rail profile samples kept in the output where the elevation bends by more than this, m. */
export const RAIL_TOL = 0.03
/** Terrain may stand this far over an at-grade rail centreline (m: the grid is stored to 0.1 m), and over a deck's profile along its end runs (deck-ground.ts). */
export const BED = 0.05
/**
 * And lie this far under it, m: the corners of a cell the line clips stand up to 5.7 m off it,
 * outside the 4.3 m the profile writes, and a river's carve left one 7 m under the track north of
 * the Aulella bridge.
 */
const BANK = 0.5
/** Within this distance of a level crossing (m), the road's level decides the terrain. */
export const BED_CLEAR = 6
/** The running track whose level an extra track takes lies within this distance, m (Equi's yard: 17 m). */
const REACH = 40

/**
 * Per-vertex elevations, output polylines and grid profiles (every 4 m) of the extra tracks: each
 * point takes the elevation of the nearest at-grade or bridge running track (`running`, as profiled),
 * a vertex with an id the one `nodeZ` already holds (switches on the line), and sets it otherwise
 * (a road crossing it is pinned there, as at the line's level crossings).
 */
export const extraLevels = (
  extra: ReadonlyArray<RailF>,
  running: ReadonlyArray<{ readonly piece: RailF; readonly dense: Dense }>,
  nodeZ: Map<string, number>,
): Map<RailF, { readonly z: Array<number>; readonly dense: Dense; readonly profile: Profile }> => {
  const idx = segIndex<{ za: number; zb: number }>(32)
  for (const { piece, dense } of running) {
    if (piece.tunnel === true) continue
    for (let k = 0; k + 1 < dense.pts.length; k++) {
      const a = dense.pts[k]!,
        b = dense.pts[k + 1]!
      idx.add(a.x, a.y, b.x, b.y, REACH, { za: dense.z[k]!, zb: dense.z[k + 1]! })
    }
  }
  const level = (x: number, y: number) => {
    let best = Number.MAX_VALUE,
      z = Number.NaN
    idx.within(x, y, (s, d2, t) => {
      if (d2 < best) [best, z] = [d2, s.data.za + (s.data.zb - s.data.za) * t]
    })
    if (Number.isNaN(z))
      throw new Error(`no running track within ${REACH} m of (${x.toFixed(1)}, ${y.toFixed(1)})`)
    return z
  }
  const out = new Map<RailF, { z: Array<number>; dense: Dense; profile: Profile }>()
  for (const piece of extra) {
    const p = resample(piece.pts, 4, level)
    const z = piece.pts.map((v, j) => {
      const k = p.vertexSample[j]!
      if (v.id !== undefined) {
        if (!nodeZ.has(v.id)) nodeZ.set(v.id, p.z[k]!)
        p.z[k] = nodeZ.get(v.id)!
      }
      return p.z[k]!
    })
    const vks = p.vertexSample,
      vertexAt = new Map(vks.map((k, j) => [k, j]))
    const ks = piece.bridge === true ? vks : keepSamples(p, vks, RAIL_TOL)
    const dense = {
      pts: ks.map((k) =>
        vertexAt.has(k) ? piece.pts[vertexAt.get(k)!]! : { x: p.x[k]!, y: p.y[k]! },
      ),
      z: ks.map((k) => p.z[k]!),
    }
    out.set(piece, { z, dense, profile: p })
  }
  return out
}

/** An at-grade rail centreline as shipped, flat x, y and z per vertex; with `writes`, the nodes its bed may move. */
export interface BedLine {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly writes?: (x: number, y: number) => boolean
}

/**
 * The limits the rail bed puts on grid nodes, so the terrain stays within BED over and BANK under
 * every at-grade rail centreline more than BED_CLEAR m from a level crossing: each stretch of
 * centreline inside a cell caps that cell's four corners at the lower rail elevation of its two ends
 * plus BED, floored to the grid's 0.1 m, so any interpolation of the cell (bilinear, or the drawn
 * mesh's triangles) stays under the rail, and floors them at the higher one less BANK. `lines` are
 * the shipped (rounded) polylines and elevations; a line with `writes` limits only the nodes where it
 * holds (a run-out's, beyond the play area). Returns [node, cap, floor, mesh] by whole-grid node
 * index, ascending, `mesh` whether the node is a corner of a triangle of the drawn mesh (each cell
 * split along its south-west to north-east diagonal, `terrainZ`) a stretch lies in, the corners that
 * set the ground under the track; it reads only the grid's lattice, so it holds for any window of it.
 */
export const bedLimits = (
  g: Omit<Grid, "z" | "span">,
  lines: ReadonlyArray<BedLine>,
  levelCrossings: ReadonlyArray<readonly [number, number]>,
): Array<readonly [number, number, number, boolean]> => {
  const [oi, oj] = anchorNode(g)
  const cap = new Map<number, number>(),
    floor = new Map<number, number>(),
    mesh = new Set<number>()
  const clear = (x: number, y: number) =>
    levelCrossings.every(([cx, cy]) => Math.hypot(x - cx, y - cy) > BED_CLEAR)
  for (const { pts, z, writes } of lines)
    for (let k = 0; k + 1 < z.length; k++) {
      const ax = pts[2 * k]!,
        ay = pts[2 * k + 1]!,
        bx = pts[2 * k + 2]!,
        by = pts[2 * k + 3]!
      // Parameters where the segment crosses a grid line, so each stretch lies in one cell.
      const ts = [0, 1]
      for (const [a, b, o] of [
        [ax, bx, g.ax],
        [ay, by, g.ay],
      ] as const) {
        if (a === b) continue
        for (let n = Math.ceil((Math.min(a, b) - o) / g.cell); o + n * g.cell < Math.max(a, b); n++)
          ts.push((o + n * g.cell - a) / (b - a))
      }
      ts.sort((p, q) => p - q)
      for (let m = 1; m < ts.length; m++) {
        const t0 = ts[m - 1]!,
          t1 = ts[m]!
        if (t1 - t0 < 1e-9) continue
        const at = (t: number) => [ax + (bx - ax) * t, ay + (by - ay) * t] as const
        const [x0, y0] = at(t0),
          [x1, y1] = at(t1)
        if (!clear(x0, y0) && !clear(x1, y1)) continue
        const [mx, my] = at((t0 + t1) / 2)
        const i = Math.floor((mx - g.ax) / g.cell) + oi,
          j = Math.floor((my - g.ay) / g.cell) + oj
        const za = z[k]! + (z[k + 1]! - z[k]!) * t0,
          zb = z[k]! + (z[k + 1]! - z[k]!) * t1
        const top = Math.floor((Math.min(za, zb) + BED) * 10 + 1e-6) / 10,
          bottom = Math.ceil((Math.max(za, zb) - BANK) * 10 - 1e-6) / 10
        // The stretch's ends against the cell's diagonal (u − v, from its south-west corner): `terrainZ`
        // reads the south-east triangle where it is 0 or more and the north-west one where it is 0 or
        // less, so a stretch on the diagonal reads both.
        const d0 = (x0 - g.x0 - (y0 - g.y0)) / g.cell - i + j,
          d1 = (x1 - g.x0 - (y1 - g.y0)) / g.cell - i + j
        const south = Math.max(d0, d1) >= -1e-9,
          north = Math.min(d0, d1) <= 1e-9
        for (const [di, dj] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ] as const) {
          const ii = Math.min(g.cols - 1, Math.max(0, i + di)),
            jj = Math.min(g.rows - 1, Math.max(0, j + dj))
          if (writes !== undefined && !writes(g.x0 + ii * g.cell, g.y0 + jj * g.cell)) continue
          const n = jj * g.cols + ii
          cap.set(n, Math.min(cap.get(n) ?? Number.MAX_VALUE, top))
          floor.set(n, Math.max(floor.get(n) ?? -Number.MAX_VALUE, bottom))
          // The diagonal's two corners belong to both triangles, the others to one each.
          if (di === dj || (di === 1 ? south : north)) mesh.add(n)
        }
      }
    }
  return [...cap]
    .sort((a, b) => a[0] - b[0])
    .map(([n, top]) => [n, top, floor.get(n)!, mesh.has(n)] as const)
}

/**
 * Moves the nodes `g` holds into their `limits` (`bedLimits`): down to the cap, and up to the
 * floor (never over the cap) unless `keep` holds them by their index in `g.z` (a road's core, a
 * river's bed), and by whether the mesh under the track reads them (`bedLimits`' `mesh`). Returns
 * each node moved, by whole-grid index, with how far (negative: lowered).
 */
export const railBed = (
  g: Grid,
  limits: ReadonlyArray<readonly [number, number, number, boolean]>,
  keep: (k: number, mesh: boolean) => boolean = () => false,
): Array<readonly [number, number]> => {
  const moved: Array<readonly [number, number]> = []
  const { i0, j0, cols, rows } = g.span ?? { i0: 0, j0: 0, cols: g.cols, rows: g.rows }
  for (const [n, top, floor, mesh] of limits) {
    const i = n % g.cols,
      j = (n - i) / g.cols
    if (i < i0 || j < j0 || i >= i0 + cols || j >= j0 + rows) continue
    const k = slotOf(g, i, j)
    if (g.z[k]! > top + 1e-9) {
      moved.push([n, top - g.z[k]!])
      g.z[k] = top
    }
    // Never over the cap: a node two stretches share keeps under the lower rail.
    const bottom = Math.min(floor, top)
    if (g.z[k]! < bottom - 1e-9 && !keep(k, mesh)) {
      moved.push([n, bottom - g.z[k]!])
      g.z[k] = bottom
    }
  }
  return moved
}

/** The nodes `railBed` lowered and the deepest cut, the nodes it raised and the highest fill, m. */
export const bedReport = (
  moved: Iterable<readonly [number, number]>,
): { nodes: number; deepest: number; raised: number; fill: number } => {
  let nodes = 0,
    deepest = 0,
    raised = 0,
    fill = 0
  for (const [, dz] of moved)
    if (dz < 0) [nodes, deepest] = [nodes + 1, Math.max(deepest, -dz)]
    else [raised, fill] = [raised + 1, Math.max(fill, dz)]
  return { nodes, deepest, raised, fill }
}
