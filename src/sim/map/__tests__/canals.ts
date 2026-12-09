// The check canals.map-test.ts (every plain water of the map) and canals.test.ts (a tile of the Luni
// plain) share: the surfaces and the beds of the water on the plain never rise downstream.
import { Ops } from "@typeonce/ritmo-math"

import { segDist2, staticGrid } from "../../collide.ts"
import type { Water } from "../index.ts"
import { PLAIN } from "../kinds.ts"

/** A road or the rail this near (m) explains a rise: a culvert's dip under an at-grade road or a bridge's cap, and the way back up to the water's level (`cap` in src/tools/water.ts, `bedOf` in src/sim/water/channel.ts). */
export const SPAN = 25

/** The lines (flat x, y, …) of the roads and the rail, as the check reads them. */
export interface Lines {
  readonly pts: ReadonlyArray<number>
}

/** The size of the cells that hold the waters' vertices, to leave out the lines far from them, m. */
const CELL = 64

/**
 * A test of whether a road or the rail's centreline passes within `SPAN` m of a point, over the
 * segments of `lines` near a vertex of `waters` (the map's millions of others cannot matter).
 */
export const alongLines = (
  lines: ReadonlyArray<Lines>,
  waters: ReadonlyArray<Lines>,
): ((x: number, y: number) => boolean) => {
  const key = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`
  const cells = new Set<string>()
  for (const { pts } of waters)
    for (let k = 0; k + 1 < pts.length; k += 2)
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) cells.add(key(pts[k]! + a * CELL, pts[k + 1]! + b * CELL))
  const segments: Array<number> = []
  for (const { pts } of lines)
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const ax = pts[k]!,
        ay = pts[k + 1]!,
        bx = pts[k + 2]!,
        by = pts[k + 3]!,
        steps = Math.ceil(Ops.hypot(bx - ax, by - ay) / (CELL / 2))
      for (let i = 0; i <= steps; i++)
        if (
          cells.has(key(ax + ((bx - ax) * i) / (steps || 1), ay + ((by - ay) * i) / (steps || 1)))
        ) {
          segments.push(ax, ay, bx, by)
          break
        }
    }
  const grid = staticGrid(
    segments.length / 4,
    (i) => [
      Math.min(segments[4 * i]!, segments[4 * i + 2]!),
      Math.min(segments[4 * i + 1]!, segments[4 * i + 3]!),
      Math.max(segments[4 * i]!, segments[4 * i + 2]!),
      Math.max(segments[4 * i + 1]!, segments[4 * i + 3]!),
    ],
    64,
  )
  return (x, y) => {
    let near = false
    grid(x - SPAN, y - SPAN, x + SPAN, y + SPAN, (i) => {
      if (
        segDist2(
          x,
          y,
          segments[4 * i]!,
          segments[4 * i + 1]!,
          segments[4 * i + 2]!,
          segments[4 * i + 3]!,
        ).d2 <=
        SPAN * SPAN
      )
        near = true
    })
    return near
  }
}

/**
 * Where the surface or the bed of a water on the plain (its vertices under `PLAIN`) rises downstream
 * of the vertex before it, or its surface of the vertex it flows into (a water ending on another's
 * vertex or continuing into another way; the beds meet where the terrain puts them, and a
 * tributary's mouth in a culvert may lie 0.3 m under the bed of the water it joins), but within
 * `SPAN` of a road or the rail, which explain it; the faults, each with its water's id and place.
 * The vertices keep their coordinates where waters join, so a junction is the same coordinates in
 * both.
 */
export const plainRises = (
  waters: ReadonlyArray<Omit<Water, "floor"> & { readonly floor: ReadonlyArray<number> }>,
  near: (x: number, y: number) => boolean,
): Array<string> => {
  type Piece = (typeof waters)[number]
  const faults: Array<string> = []
  const check = (what: "surface" | "bed", a: Piece, i: number, b: Piece, j: number) => {
    const values = what === "surface" ? ([a.z, b.z] as const) : ([a.floor, b.floor] as const)
    const up = values[0][i]!,
      down = values[1][j]!
    if (a.z[i]! >= PLAIN || b.z[j]! >= PLAIN || down <= up + 1e-9) return
    const [x, y] = [b.pts[2 * j]!, b.pts[2 * j + 1]!]
    if (!near(x, y) && !near(a.pts[2 * i]!, a.pts[2 * i + 1]!))
      faults.push(
        `${b.id} ${what} rises ${up.toFixed(2)} → ${down.toFixed(2)} at (${x.toFixed(1)}, ${y.toFixed(1)})`,
      )
  }
  // Each coordinate's vertices, to join a water's last vertex to the one it flows into.
  const byPoint = new Map<string, Array<readonly [Piece, number]>>()
  for (const w of waters)
    w.z.forEach((_, k) => {
      const key = `${w.pts[2 * k]},${w.pts[2 * k + 1]}`
      byPoint.set(key, [...(byPoint.get(key) ?? []), [w, k]])
    })
  for (const w of waters) {
    for (let k = 1; k < w.z.length; k++) {
      check("surface", w, k - 1, w, k)
      check("bed", w, k - 1, w, k)
    }
    const last = w.z.length - 1
    for (const [o, k] of byPoint.get(`${w.pts[2 * last]},${w.pts[2 * last + 1]}`) ?? [])
      if (o !== w && (k === 0 || k < o.z.length - 1)) check("surface", w, last, o, k)
  }
  return faults
}
