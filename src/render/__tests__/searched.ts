// The check water.test.ts (a sample), water-searched.map-test.ts (all of Lunigiana) and
// water-searched-cesena.map-test.ts run on the chunks a river polygon's water is drawn in: where
// `poolWater` asks a node only the reaches near its square of nodes, it draws to the bit what a
// search of every reach of the polygon gives at that node. It reads the map's grid as it loads: a
// process that provides another map imports it after that.
import assert from "node:assert/strict"
import { isDeepStrictEqual } from "node:util"

import { fillPolygon, segDist2 } from "../../sim/collide.ts"
import { type Area, MAP } from "../../sim/map/index.ts"
import { anchorOf } from "../../sim/map/kinds.ts"
import { heldBySea } from "../../sim/water/channel.ts"
import { poolsIn } from "../../sim/water/rivers.ts"
import { APRON, chunkCells, chunkOf } from "../chunks.ts"
import { yOf } from "../ground.ts"
import { seaShare } from "../sky/water-shader.ts"
import { OVER_BED } from "../water.ts"
import { boxOf, centreOf, type Corner, drawn, LAST } from "./pools.ts"

type Pool = ReturnType<typeof poolsIn>[number]

const hm = MAP.heightmap,
  anchor = anchorOf(hm)

/** Every cell of the grid `rings` hold in the block of `cols` × `rows` cells from cell (c0, r0). */
const filled = (
  rings: Pool["rings"],
  c0: number,
  r0: number,
  cols: number,
  rows: number,
  at: (i: number, j: number) => void,
): void =>
  fillPolygon(
    rings,
    anchor.x,
    anchor.y,
    hm.cell,
    { c0: c0 - anchor.i, r0: r0 - anchor.j, cols, rows },
    (k) => at(c0 + (k % cols), r0 + Math.floor(k / cols)),
  )

/** The chunks `area`'s water is drawn in: those of its cells, and in the apron those past its edge cells. */
const chunksOver = (area: Area): Set<number> => {
  const [x0, y0, x1, y1] = boxOf(area),
    cell = (v: number, from: number, last: number) =>
      Math.min(last, Math.max(0, Math.floor((v - from) / hm.cell)))
  const c0 = cell(x0, hm.x0, LAST.i),
    r0 = cell(y0, hm.y0, LAST.j)
  const past = (c: number, last: number) =>
    c > 0 && c < last ? [0] : [0, 0.5, 1].map((k) => (c > 0 ? 1 : -1) * k * APRON * hm.cell)
  const out = new Set<number>()
  filled(
    area.rings,
    c0,
    r0,
    cell(x1, hm.x0, LAST.i) - c0 + 1,
    cell(y1, hm.y0, LAST.j) - r0 + 1,
    (i, j) => {
      const { x, y } = centreOf(i, j)
      for (const dx of past(i, LAST.i))
        for (const dy of past(j, LAST.j)) out.add(chunkOf(x + dx, y + dy))
    },
  )
  return out
}

/** The nearest of `reaches` to (x, y) by a search of them all, the first on a tie, and its bed there. */
const searched = (reaches: Pool["reaches"], x: number, y: number) => {
  let r = reaches[0]!,
    t = 0,
    best = Infinity,
    ties = 0
  for (const reach of reaches) {
    const near = segDist2(x, y, reach.ax, reach.ay, reach.bx, reach.by)
    if (near.d2 === best) ties++
    if (near.d2 < best) [r, t, best, ties] = [reach, near.t, near.d2, 0]
  }
  return { r, t, bed: r.bedA + (r.bedB - r.bedA) * t, ties }
}

/** The reaches of `pool`'s own waterway: the piece whose bed lies deepest, the first on a tie. */
const courseOf = ({ reaches }: Pool): Pool["reaches"] => {
  const lowest = (r: (typeof reaches)[number]) => Math.min(r.bedA, r.bedB),
    deepest = reaches.reduce((least, r) => Math.min(least, lowest(r)), Infinity),
    { piece } = reaches.find((r) => lowest(r) === deepest)!
  return reaches.filter((r) => r.piece === piece)
}

/** What `assertSearched` compared: its chunks, its nodes, and those with two reaches as near. */
export interface Searched {
  chunks: number
  nodes: number
  ties: number
}

/** Asserts that chunk `key` draws its river polygons' water, quad for quad, as a search of every reach gives it at each node, adding what it compared to `sum`. */
export const assertSearched = (key: number, sum: Searched): void => {
  const { i0, j0, i1, j1 } = chunkCells(key),
    clamp = (c: number, last: number) => Math.min(last, Math.max(0, c))
  const c0 = clamp(i0, LAST.i),
    r0 = clamp(j0, LAST.j),
    cols = clamp(i1 - 1, LAST.i) - c0 + 1,
    rows = clamp(j1 - 1, LAST.j) - r0 + 1
  const box = [c0, r0, c0 + cols, r0 + rows].map(
    (c, k) => (k % 2 === 0 ? hm.x0 : hm.y0) + c * hm.cell,
  ) as [number, number, number, number]
  const rivers = poolsIn(...box).filter((p) => p.level === undefined),
    quads = drawn(key)
  const expected = rivers.flatMap((pool) => {
    const wet = new Set<string>(),
      nodes = new Map<string, Omit<Corner, "i" | "j" | "color">>(),
      course = courseOf(pool)
    filled(pool.rings, c0, r0, cols, rows, (i, j) => wet.add(`${i},${j}`))
    const node = (i: number, j: number) => {
      const ni = clamp(i, hm.cols - 1),
        nj = clamp(j, hm.rows - 1),
        at = `${ni},${nj}`
      let v = nodes.get(at)
      if (v === undefined) {
        const x = hm.x0 + ni * hm.cell,
          y = hm.y0 + nj * hm.cell,
          { r, t, bed, ties } = searched(pool.reaches, x, y)
        sum.nodes++
        if (ties > 0) sum.ties++
        v = {
          h: yOf(bed) + OVER_BED,
          stage: r.stageA + (r.stageB - r.stageA) * t,
          flow: [r.ux, r.uy, r.speedA + (r.speedB - r.speedA) * t],
          still: 0,
          held: heldBySea(bed),
          sea: seaShare(heldBySea(searched(course, x, y).bed)),
        }
        nodes.set(at, v)
      }
      return { i, j, ...v }
    }
    const out: Array<ReadonlyArray<ReturnType<typeof node>>> = []
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++)
        if (wet.has(`${clamp(i, LAST.i)},${clamp(j, LAST.j)}`))
          out.push([node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)])
    return out
  })
  if (expected.length === 0) return
  sum.chunks++
  // A chunk draws its still water first, then its river polygons, in the map's order.
  const river = quads.slice(quads.length - expected.length).map(({ corners }) =>
    corners.map(({ i, j, h, stage, flow, still, held, sea }) => ({
      i,
      j,
      h,
      stage,
      flow,
      still,
      held,
      sea,
    })),
  )
  if (!isDeepStrictEqual(river, expected))
    assert.deepEqual(river, expected, `chunk ${key}: the river water a search of every reach gives`)
}

/** `assertSearched` over every chunk the river polygons among `areas`, a whole map's, are drawn in, and what it compared. */
export const assertEverySearched = (areas: ReadonlyArray<Area>): Searched => {
  const sum: Searched = { chunks: 0, nodes: 0, ties: 0 },
    keys = new Set(areas.flatMap((a) => (a.waters === undefined ? [] : [...chunksOver(a)])))
  for (const key of keys) assertSearched(key, sum)
  return sum
}
