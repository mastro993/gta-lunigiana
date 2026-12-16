// The collision walls' pieces: lines and traced outlines cut into flat (ax, ay, bx, by) segments of
// at most RUN m (walls.ts, house-walls.ts, parapets.ts, deck-walls.ts).
import type { Barrier } from "../sim/map/index.ts"
import type { Rings } from "../sim/map/outline.ts"
import { r1 } from "./geometry.ts"
import { simplifyLoop, traceLoops } from "./loops.ts"
import type { DmGrid } from "./terrain.ts"

/** Where wall pieces are pushed: a JS array, or a `FloatList` for the lists of tens of millions of numbers. */
export interface Sink {
  readonly length: number
  push(...values: Array<number>): unknown
}

/** The longest wall piece, m. */
const RUN = 16

/** Sample spacing along a barrier when looking for roads through it, m. */
const OPEN_STEP = 0.25

/**
 * A barrier's line `pts` (flat x, y) in runs by the class `classOf` gives its OPEN_STEP m samples:
 * open where it is negative (a way passes), each run ending at the last free sample; where it
 * changes between two others, the two runs meet at the first sample of the new class. Original
 * vertices are kept.
 */
export const runs = (
  pts: ReadonlyArray<number>,
  classOf: (x: number, y: number) => number,
): Array<{ readonly cls: number; readonly pts: Array<number> }> => {
  const out: Array<{ readonly cls: number; readonly pts: Array<number> }> = []
  let cur: Array<number> = [],
    cls = 0,
    last: readonly [number, number] | undefined
  const push = (x: number, y: number) => {
    if (cur.length === 0 || cur.at(-2) !== x || cur.at(-1) !== y) cur.push(x, y)
  }
  const close = () => {
    if (cur.length >= 4) out.push({ cls, pts: cur })
  }
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i]!,
      ay = pts[i + 1]!,
      bx = pts[i + 2]!,
      by = pts[i + 3]!
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / OPEN_STEP))
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const x = r1(ax + ((bx - ax) * k) / n),
        y = r1(ay + ((by - ay) * k) / n),
        c = classOf(x, y)
      if (c < 0) {
        if (last !== undefined) push(...last)
        close()
        cur = []
        last = undefined
      } else if (cur.length > 0 && c !== cls) {
        // The held sample lies on the line to this one: the run goes on straight to it.
        push(x, y)
        close()
        cur = [x, y]
        cls = c
        last = undefined
      } else if (k === n || cur.length === 0) {
        if (cur.length === 0) cls = c
        push(x, y)
        last = undefined
      } else last = [x, y]
    }
  }
  close()
  return out
}

/** `barriers` cut open wherever `open(x, y)` (a way passes) at OPEN_STEP m samples (`runs`), as `openBarriers` in walls.ts says. */
export const opened = (
  barriers: ReadonlyArray<Barrier>,
  open: (x: number, y: number) => boolean,
): Array<Barrier> =>
  barriers.flatMap((b) =>
    runs(b.pts, (x, y) => (open(x, y) ? -1 : 0)).map(({ pts }) => ({ kind: b.kind, pts })),
  )

/** Pushes a-b as pieces no longer than `run`. */
export const pushSplit = (
  out: Sink,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  run = RUN,
): void => {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / run))
  for (let k = 0; k < n; k++)
    out.push(
      r1(ax + ((bx - ax) * k) / n),
      r1(ay + ((by - ay) * k) / n),
      r1(ax + ((bx - ax) * (k + 1)) / n),
      r1(ay + ((by - ay) * (k + 1)) / n),
    )
}

/**
 * The play area's outline into every list in `outs`: each ring's edges in ring order, as pieces of
 * at most 64 m (so `walls.reach`, how far a wall sticks out of its midpoint, is 33 m). A rectangle
 * runs S, E, N, W from its south-west corner.
 */
export const pushOutline = (outs: ReadonlyArray<Sink>, rings: Rings): void => {
  for (const out of outs)
    for (const ring of rings)
      for (let i = 0, n = ring.length / 2; i < n; i++) {
        const j = (i + 1) % n
        pushSplit(out, ring[2 * i]!, ring[2 * i + 1]!, ring[2 * j]!, ring[2 * j + 1]!, 64)
      }
}

/** `pts`'s edges (and the closing one when `closed`) into `out`, as pieces of at most `run` m. */
export const pushPolyline = (
  out: Sink,
  pts: ReadonlyArray<number>,
  closed: boolean,
  run = RUN,
): void => {
  const n = pts.length / 2
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n
    pushSplit(out, pts[2 * i]!, pts[2 * i + 1]!, pts[2 * j]!, pts[2 * j + 1]!, run)
  }
}

/** Appends `walls` to `out` one by one: spread into `push`, a list past about 120,000 numbers overflows the call stack. */
export const append = (out: Sink, walls: ReadonlyArray<number>): void => {
  for (const v of walls) out.push(v)
}

/** Walls around the cells `blocked` marks with `bit`: traced loops, simplified within `tol` m, split into <= RUN m segments, into every list in `outs`. */
export const boundary = (
  g: Pick<DmGrid, "cell" | "cols" | "rows" | "x0" | "y0">,
  blocked: Uint8Array,
  outs: ReadonlyArray<Sink>,
  tol: number,
  bit = 1,
): void => {
  for (const loop of traceLoops(g, blocked, bit)) {
    const pts = simplifyLoop(loop, tol)
    for (let i = 0; i + 1 < pts.length; i++)
      for (const out of outs) pushSplit(out, pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1])
  }
}
