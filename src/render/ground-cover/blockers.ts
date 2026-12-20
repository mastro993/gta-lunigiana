/**
 * Where no ground cover grows over a block of terrain cells: an at-grade road's carriageway (a deck
 * or a tunnel only where it runs within `OFF_LEVEL` of the terrain, as `surfaceAt` skips one off
 * its level), the track bed out to its foot (`trackNear`, a bridge only where it runs at grade),
 * a river line's drawn water (`reachOf` wide, whatever the flow), a building's footprint and a
 * station platform's, whose slab stands over the terrain (the copy of its rings the map keeps,
 * `MAP.derived.platforms`). Each reads the map's vectors and the railway, never live state, so the
 * whole map's cover and a chunk's agree. The features are listed per 4 m cell they reach, so a
 * spot asks only its cell's.
 *
 * @module render/ground-cover/blockers
 */
import type { TileVectors } from "../../sim/map/format/tile-file.ts"
import { MAP } from "../../sim/map/index.ts"
import { reachOf } from "../../sim/map/kinds.ts"
import { BED } from "../rail.ts"
import { trackNear } from "../track-index.ts"

const { cell: CELL, x0: X0, y0: Y0 } = MAP.heightmap
/** A foot or a wheel this far past a carriageway's edge is still on the road, m (`surfaceAt`'s verge). */
const VERGE = 0.5
/** A deck or a tunnel farther than this (m) from the terrain is not on it (`surfaceAt`'s level). */
const OFF_LEVEL = 1

/** Heightmap cells [i0, i1) × [j0, j1), as `chunkCells` gives a chunk's. */
export interface Cells {
  readonly i0: number
  readonly j0: number
  readonly i1: number
  readonly j1: number
}

/** The features that keep the cover off cells `cells`: `near` says whether a cell holds any, `blocks` whether one covers a spot. */
export class Blockers {
  /** Per cell (row-major from `i0`, `j0`), its first entry in `next`/`item`, or −1. */
  private readonly head: Int32Array
  private readonly next: Array<number> = []
  /** An entry's feature: where a segment starts in `segs`, or −1 − a footprint's index in `rings`. */
  private readonly item: Array<number> = []
  /** Eight numbers a segment: its ends (x, y), its reach squared, its height at each end (m a.s.l.), and whether it may run off the terrain (1) or never does (0). */
  private readonly segs: Array<number> = []
  private readonly rings: Array<ReadonlyArray<ReadonlyArray<number>>> = []
  private readonly cols: number
  private readonly rows: number
  private readonly x0: number
  private readonly y0: number

  /** The blockers of `cells` among the features `vectors` hold (each feature once, however many hold it), the platforms and the railway near them. */
  constructor(cells: Cells, vectors: ReadonlyArray<TileVectors>) {
    this.cols = cells.i1 - cells.i0
    this.rows = cells.j1 - cells.j0
    this.x0 = X0 + cells.i0 * CELL
    this.y0 = Y0 + cells.j0 * CELL
    this.head = new Int32Array(this.cols * this.rows).fill(-1)
    const roads = new Set<number>(),
      waters = new Set<number>(),
      buildings = new Set<number>()
    for (const { roads: r, water: w, buildings: b } of vectors) {
      r.ids.forEach((id, k) => {
        if (roads.has(id)) return
        roads.add(id)
        const road = MAP.roads[id]!,
          { pts, z } = r.items[k]!
        this.line(pts, z, road.w / 2 + VERGE, road.bridge === true || road.tunnel === true)
      })
      w.ids.forEach((id, k) => {
        if (waters.has(id)) return
        waters.add(id)
        const water = w.items[k]!
        this.line(water.pts, undefined, reachOf(water), false)
      })
      b.ids.forEach((id, k) => {
        if (buildings.has(id)) return
        buildings.add(id)
        const { outer, holes } = b.items[k]!
        this.footprint(holes === undefined ? [outer] : [outer, ...holes])
      })
    }
    for (const rings of MAP.derived.platforms) this.footprint(rings)
    const half = (Math.max(this.cols, this.rows) * CELL) / 2
    for (const s of trackNear(
      this.x0 + (this.cols * CELL) / 2,
      this.y0 + (this.rows * CELL) / 2,
      Math.SQRT2 * half + BED.foot,
    )) {
      const k = levelAt(s.rail.pts, s.ax, s.ay)
      this.segment(
        s.ax,
        s.ay,
        s.bx,
        s.by,
        BED.foot,
        s.rail.z[k]!,
        s.rail.z[k + 1]!,
        s.rail.bridge === true,
      )
    }
  }

  /** Whether cell `c` (row-major from the block's corner) holds any blocker: only then can `blocks` say yes. */
  near(c: number): boolean {
    return this.head[c]! >= 0
  }

  /** Whether a blocker of cell `c` covers map point (x, y) on terrain `z` m a.s.l. */
  blocks(c: number, x: number, y: number, z: number): boolean {
    const segs = this.segs
    for (let e = this.head[c]!; e >= 0; e = this.next[e]!) {
      const it = this.item[e]!
      if (it < 0) {
        if (inside(this.rings[-1 - it]!, x, y)) return true
        continue
      }
      const ax = segs[it]!,
        ay = segs[it + 1]!,
        dx = segs[it + 2]! - ax,
        dy = segs[it + 3]! - ay,
        l2 = dx * dx + dy * dy
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2))
      const ex = ax + dx * t - x,
        ey = ay + dy * t - y
      if (ex * ex + ey * ey >= segs[it + 4]!) continue
      if (
        segs[it + 7] === 1 &&
        Math.abs(segs[it + 5]! + (segs[it + 6]! - segs[it + 5]!) * t - z) > OFF_LEVEL
      )
        continue
      return true
    }
    return false
  }

  /** A polyline (flat x, y) `reach` m wide each side, its heights `z` (m a.s.l.) per vertex when it may run off the terrain (`lifted`). */
  private line(
    pts: ReadonlyArray<number>,
    z: ReadonlyArray<number> | undefined,
    reach: number,
    lifted: boolean,
  ): void {
    for (let k = 0; k + 3 < pts.length; k += 2)
      this.segment(
        pts[k]!,
        pts[k + 1]!,
        pts[k + 2]!,
        pts[k + 3]!,
        reach,
        z?.[k / 2] ?? 0,
        z?.[k / 2 + 1] ?? 0,
        lifted,
      )
  }

  private segment(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    reach: number,
    za: number,
    zb: number,
    lifted: boolean,
  ): void {
    const at = this.segs.length
    if (
      this.mark(
        Math.min(ax, bx) - reach,
        Math.min(ay, by) - reach,
        Math.max(ax, bx) + reach,
        Math.max(ay, by) + reach,
        at,
      )
    )
      this.segs.push(ax, ay, bx, by, reach * reach, za, zb, lifted ? 1 : 0)
  }

  /** A footprint: its outer ring then its holes (flat x, y), a point inside by the even-odd rule. */
  private footprint(rings: ReadonlyArray<ReadonlyArray<number>>): void {
    const outer = rings[0]!
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity
    for (let k = 0; k < outer.length; k += 2) {
      minX = Math.min(minX, outer[k]!)
      maxX = Math.max(maxX, outer[k]!)
      minY = Math.min(minY, outer[k + 1]!)
      maxY = Math.max(maxY, outer[k + 1]!)
    }
    if (this.mark(minX, minY, maxX, maxY, -1 - this.rings.length)) this.rings.push(rings)
  }

  /** Lists `item` in every cell the box reaches; whether it reaches any. */
  private mark(minX: number, minY: number, maxX: number, maxY: number, item: number): boolean {
    const c0 = Math.max(0, Math.floor((minX - this.x0) / CELL)),
      c1 = Math.min(this.cols - 1, Math.floor((maxX - this.x0) / CELL)),
      r0 = Math.max(0, Math.floor((minY - this.y0) / CELL)),
      r1 = Math.min(this.rows - 1, Math.floor((maxY - this.y0) / CELL))
    if (c0 > c1 || r0 > r1) return false
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const cell = r * this.cols + c
        this.next.push(this.head[cell]!)
        this.item.push(item)
        this.head[cell] = this.item.length - 1
      }
    return true
  }
}

/** The index of vertex (x, y) in `pts` (flat x, y): a track segment's first end on its rail, whose heights are per vertex. */
const levelAt = (pts: ReadonlyArray<number>, x: number, y: number): number => {
  for (let k = 0; k < pts.length; k += 2) if (pts[k] === x && pts[k + 1] === y) return k / 2
  throw new Error(`track segment from (${x}, ${y}) is on no vertex of its rail`)
}

/** Whether (x, y) is inside `rings` (flat x, y each) by the even-odd rule: in the outer ring and in none of its holes. */
const inside = (rings: ReadonlyArray<ReadonlyArray<number>>, x: number, y: number): boolean => {
  let odd = false
  for (const ring of rings)
    for (let k = 0, n = ring.length, l = n - 2; k < n; l = k, k += 2) {
      const yk = ring[k + 1]!,
        yl = ring[l + 1]!
      if (yk > y !== yl > y && x < ((ring[l]! - ring[k]!) * (y - yk)) / (yl - yk) + ring[k]!)
        odd = !odd
    }
  return odd
}
