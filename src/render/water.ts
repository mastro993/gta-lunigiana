/**
 * The lakes, the sea and the river polygons, drawn chunk by chunk into the water mesh: a quad over
 * each of their cells (a cell whose centre the polygon holds, as the land cover paints it), its
 * corners on the cell's nodes. A lake's lie at its level and the sea's `OVER_BED` over it, each
 * with how deep the water stands over its node (`still`), which the water shader shades it by, the
 * sea's coloured as the sea (`sea` 1); a river polygon's lie on the bed of its nearest waterway with
 * that reach's stage and flow and how far the sea holds it up there (`heldBySea`), which the water
 * shader lifts to the level the river runs at, as it lifts the river's ribbon (`render/lines`), so
 * the water drawn stands where `waterAt` has it, and take the sea's look as far as the sea holds
 * the bed of its own waterway there (`seaShare`), as that river's ribbon does. The terrain above
 * the level hides the water: the shore is where they meet.
 *
 * @module render/water
 */
import { fillPolygon, pointInRing, segDist2 } from "../sim/collide.ts"
import { terrainNodeZ } from "../sim/map/ground.ts"
import { MAP } from "../sim/map/index.ts"
import { anchorOf } from "../sim/map/kinds.ts"
import { heldBySea } from "../sim/water/channel.ts"
import { poolsAt, poolsIn } from "../sim/water/rivers.ts"
import { chunkCells } from "./chunks.ts"
import type { Flowing, WaterTriangles } from "./geometry.ts"
import { yOf } from "./ground.ts"
import { PALETTE } from "./palette.ts"
import { seaShare } from "./sky/water-shader.ts"

const hm = MAP.heightmap,
  anchor = anchorOf(hm)
/**
 * Running water lies this far over its bed, m: over the river's ribbon (0.02) and the deep channel
 * of a wide one (0.04) where they overlap, so a ribbon's quad the area's water half covers stays
 * under it. The sea lies as far over its level, so a river's area water it holds up meets it flush
 * at the mouth: a step there let the view see the floor through it from the sea's side, a line of
 * light and dark dashes; a ribbon reaching the sea runs on under its edge.
 */
export const OVER_BED = 0.05
/** The grid's last cell along x and y: an apron cell takes the edge cell it continues, as the terrain does. */
const LAST = { i: hm.cols - 2, j: hm.rows - 2 } as const

/** A river polygon's reaches (`Pool.reaches`). */
type Reaches = ReturnType<typeof poolsIn>[number]["reaches"]

/**
 * The reaches of a river polygon's own waterway: the piece whose bed lies deepest, the river that
 * runs on through it to the sea where any does, not a stream joining it.
 */
const ownCourse = (reaches: Reaches): Reaches => {
  let deepest = reaches[0]
  for (const r of reaches)
    if (Math.min(r.bedA, r.bedB) < Math.min(deepest!.bedA, deepest!.bedB)) deepest = r
  return reaches.filter((r) => r.piece === deepest?.piece)
}

/** The nearest of `reaches` (one at least) to (x, y), the first on a tie, and where along it, as `Pool.surface` finds it. */
const nearestOf = (reaches: Reaches, x: number, y: number) => {
  let r = reaches[0]!,
    bestD2 = Number.MAX_VALUE,
    t = 0
  for (const reach of reaches) {
    const near = segDist2(x, y, reach.ax, reach.ay, reach.bx, reach.by)
    if (near.d2 < bestD2) [r, bestD2, t] = [reach, near.d2, near.t]
  }
  return { r, t, bed: r.bedA + (r.bedB - r.bedA) * t }
}

/**
 * Of `reaches`, in their order, every one that can be the nearest to a point within `half` m of
 * (x, y), so `nearestOf` over them answers such a point as over them all, ties too. A reach's
 * distance changes by at most `half` from (x, y) to the point, so the one nearest to (x, y), at
 * `least`, lies at most `least + half` from the point, and one farther than `least + 2 × half` from
 * (x, y) lies farther than that from it. The millimetre is for the rounding, under 1e-9 m at the
 * map's coordinates.
 */
const nearTo = (reaches: Reaches, x: number, y: number, half: number): Reaches => {
  const off = reaches.map((r) => Math.sqrt(segDist2(x, y, r.ax, r.ay, r.bx, r.by).d2)),
    far = off.reduce((least, d) => Math.min(least, d), Infinity) + 2 * half + 1e-3
  return reaches.filter((_, k) => off[k]! <= far)
}

/** Nodes along a side of the squares a chunk's nodes find their nearest reach by (`riverNodes`). */
const SQUARE = 8
/** From such a square's middle to its corner nodes, m. */
const SQUARE_HALF = ((SQUARE - 1) / 2) * hm.cell * Math.SQRT2

/** What the water drawn at a grid node carries: its render height, its flow, how deep still water stands over it, how far the sea holds it up and its share of the sea's look. */
interface WaterNode {
  readonly y: number
  readonly f: Flowing
  readonly s: number
  readonly h: number
  readonly sea: number
}

/**
 * The water of a river polygon with `reaches` at the grid nodes within `half` m of (x, y), a chunk's:
 * a node asks only the reaches near its square of nodes, gathered from those near the chunk, not
 * each of the 2,302 the Magra's and the Vara's polygon has (docs/water.md, "How it looks"). A node takes the sea's look as the polygon's own waterway does there (`ownCourse`),
 * so a stream joining it, whose reach is the node's nearest, splits none of it off.
 */
const riverNodes = (reaches: Reaches, x: number, y: number, half: number) => {
  const near = nearTo(reaches, x, y, half),
    course = nearTo(ownCourse(reaches), x, y, half),
    squares = new Map<number, { readonly near: Reaches; readonly course: Reaches }>()
  const squareOf = (ni: number, nj: number) => {
    const si = Math.floor(ni / SQUARE),
      sj = Math.floor(nj / SQUARE),
      key = sj * hm.cols + si
    let square = squares.get(key)
    if (square === undefined) {
      const mx = hm.x0 + (si * SQUARE + (SQUARE - 1) / 2) * hm.cell,
        my = hm.y0 + (sj * SQUARE + (SQUARE - 1) / 2) * hm.cell
      square = {
        near: nearTo(near, mx, my, SQUARE_HALF),
        course: nearTo(course, mx, my, SQUARE_HALF),
      }
      squares.set(key, square)
    }
    return square
  }
  /** Node (ni, nj), at (nx, ny). */
  return (ni: number, nj: number, nx: number, ny: number): WaterNode => {
    const square = squareOf(ni, nj),
      { r, t, bed } = nearestOf(square.near, nx, ny)
    return {
      y: yOf(bed) + OVER_BED,
      f: [r.stageA + (r.stageB - r.stageA) * t, r.ux, r.uy, r.speedA + (r.speedB - r.speedA) * t],
      s: 0,
      h: heldBySea(bed),
      sea: seaShare(heldBySea(nearestOf(square.course, nx, ny).bed)),
    }
  }
}

/** Cell index `c` clamped to the grid's cells 0 … `last`. */
const clampCell = (c: number, last: number) => Math.min(last, Math.max(0, c))

/**
 * Whether the cell holding (x, y), or in the apron the edge cell it continues, is a cell of a lake,
 * the sea or a river polygon (its centre inside, even-odd over the rings): a river's ribbon stops
 * where the area's water is drawn instead.
 */
export const inPool = (x: number, y: number): boolean => {
  const ci = clampCell(Math.floor((x - anchor.x) / hm.cell) + anchor.i, LAST.i),
    cj = clampCell(Math.floor((y - anchor.y) / hm.cell) + anchor.j, LAST.j)
  const cx = hm.x0 + (ci + 0.5) * hm.cell,
    cy = hm.y0 + (cj + 0.5) * hm.cell
  return poolsAt(cx, cy).some((pool) => {
    if (cx < pool.box[0] || cx > pool.box[2] || cy < pool.box[1] || cy > pool.box[3]) return false
    let inside = false
    for (const ring of pool.rings) if (pointInRing(cx, cy, ring)) inside = !inside
    return inside
  })
}

/**
 * Draws the lakes', the sea's and the river polygons' cells of chunk `key` into `into`; in the apron,
 * the edge cells' water carried on as the terrain carries their nodes, so the sea runs on past the
 * map's edge over the edge's sea floor. Reads the terrain and the water areas of the tiles under the
 * chunk's own cells.
 */
export const poolWater = (key: number, into: WaterTriangles): void => {
  const { i0, j0, i1, j1 } = chunkCells(key)
  // The grid's cells the chunk's cells take their water from.
  const c0 = clampCell(i0, LAST.i),
    c1 = clampCell(i1 - 1, LAST.i),
    r0 = clampCell(j0, LAST.j),
    r1 = clampCell(j1 - 1, LAST.j)
  const cols = c1 - c0 + 1,
    rows = r1 - r0 + 1
  const minX = hm.x0 + c0 * hm.cell,
    minY = hm.y0 + r0 * hm.cell,
    maxX = hm.x0 + (c1 + 1) * hm.cell,
    maxY = hm.y0 + (r1 + 1) * hm.cell
  for (const pool of poolsIn(minX, minY, maxX, maxY)) {
    const [px0, py0, px1, py1] = pool.box
    if (px1 < minX || px0 > maxX || py1 < minY || py0 > maxY) continue
    const wet = new Uint8Array(cols * rows)
    let dry = true
    fillPolygon(
      pool.rings,
      anchor.x,
      anchor.y,
      hm.cell,
      { c0: c0 - anchor.i, r0: r0 - anchor.j, cols, rows },
      (k) => {
        wet[k] = 1
        dry = false
      },
    )
    // Most chunks in the Magra's box, 33 by 8 km, hold none of its water.
    if (dry) continue
    const river =
      pool.level === undefined
        ? riverNodes(
            pool.reaches,
            (minX + maxX) / 2,
            (minY + maxY) / 2,
            Math.hypot(maxX - minX, maxY - minY) / 2,
          )
        : undefined
    // Each node's values once, read at the grid node it stands for (the apron's, the edge's), so the
    // cells round it share its corner exactly.
    const nodes = new Map<number, WaterNode>()
    const node = (i: number, j: number) => {
      const ni = Math.min(hm.cols - 1, Math.max(0, i)),
        nj = Math.min(hm.rows - 1, Math.max(0, j)),
        key = nj * hm.cols + ni
      let v = nodes.get(key)
      if (v === undefined) {
        const x = hm.x0 + ni * hm.cell,
          y = hm.y0 + nj * hm.cell
        if (river === undefined) {
          const { bed, ux, uy } = pool.surface(x, y)
          v = {
            y: yOf(bed) + (pool.kind === "sea" ? OVER_BED : 0),
            f: [0, ux, uy, 0],
            s: Math.max(0, bed - terrainNodeZ(ni, nj)),
            h: 0,
            sea: pool.kind === "sea" ? 1 : 0,
          }
        } else v = river(ni, nj, x, y)
        nodes.set(key, v)
      }
      return v
    }
    const hex = pool.kind === "sea" ? PALETTE.seaShallow : PALETTE.waterShallow
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        if (wet[(clampCell(j, LAST.j) - r0) * cols + clampCell(i, LAST.i) - c0] === 0) continue
        const sw = node(i, j),
          se = node(i + 1, j),
          ne = node(i + 1, j + 1),
          nw = node(i, j + 1)
        const x = hm.x0 + i * hm.cell,
          y = hm.y0 + j * hm.cell,
          x1 = x + hm.cell,
          y1 = y + hm.cell
        into.waterQuad(
          [x, sw.y, -y],
          [x1, se.y, -y],
          [x1, ne.y, -y1],
          [x, nw.y, -y1],
          hex,
          [sw.f, se.f, ne.f, nw.f],
          {
            still: [sw.s, se.s, ne.s, nw.s],
            held: [sw.h, se.h, ne.h, nw.h],
            sea: [sw.sea, se.sea, ne.sea, nw.sea],
          },
        )
      }
  }
}
