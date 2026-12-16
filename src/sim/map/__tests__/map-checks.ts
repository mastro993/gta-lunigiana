// What map.map-test.ts and profiles.map-test.ts share: the whole map joined from its tiles, and the
// helpers that read it.
import { ringBox } from "../../../tools/geometry.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { staticGrid } from "../../collide.ts"
import type { Segment } from "../index.ts"

/** The dense layers and the vectors live in the tiles: these checks read them all, joined in the whole map's order. */
export const WHOLE = wholeMap()
/** The segments of a flat polyline (closed, a ring's too). */
export const segsOf = (flat: ReadonlyArray<number>, closed = false): Array<Segment> => {
  const out: Array<Segment> = [],
    n = flat.length / 2
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n
    out.push({ ax: flat[2 * i]!, ay: flat[2 * i + 1]!, bx: flat[2 * j]!, by: flat[2 * j + 1]! })
  }
  return out
}
/**
 * Items gridded by the bounding box of their flat coordinates grown by `pad` m: `near` lists, in
 * input order, every item whose grown box may overlap the query box (a broad phase for the exact test).
 */
export const bucketed = <T>(
  items: ReadonlyArray<T>,
  flat: (t: T) => ReadonlyArray<number>,
  pad: number,
) => {
  const boxes = items.map((t) => {
    const [x0, y0, x1, y1] = ringBox(flat(t))
    return [x0 - pad, y0 - pad, x1 + pad, y1 + pad] as const
  })
  const grid = staticGrid(items.length, (k) => boxes[k]!, 32)
  return (x0: number, y0: number, x1 = x0, y1 = y0): Array<T> => {
    const found: Array<number> = []
    grid(x0, y0, x1, y1, (k) => found.push(k))
    return found.sort((a, b) => a - b).map((k) => items[k]!)
  }
}
