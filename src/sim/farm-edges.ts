/**
 * Farm edges (GLOSSARY: Farm edge): the traffic edges a tractor works by, which the build bakes into
 * `MAP.farmEdges` (`bakeFarmEdges`) because the land cover they are read from is in the tiles, which
 * the game holds only near the player. A farm edge is paved (asphalt, as its tyres read its OSM
 * surface: `roadSurface`), no motor road (`isMotorRoad`), and within `REACH` of a field, a vineyard
 * or an olive grove: some 4 m cell of that cover has its centre within `REACH` of the edge's
 * centreline. The map has no orchard cover (the build draws an orchard as an olive grove or not at
 * all), so the spec's orchards are the olive groves.
 *
 * @module farm-edges
 */
import { type Bits, newBits, setBit } from "./bits.ts"
import { distanceToSegment } from "./collide.ts"
import { midpointOf } from "./edges.ts"
import { roadOf } from "./lanes.ts"
import { type Cover, coverIndexAt, coverName } from "./map/cover.ts"
import { graph, MAP } from "./map/index.ts"
import { anchorOf, byTile, isMotorRoad } from "./map/kinds.ts"
import { roadSurface } from "./map/surface.ts"

/** How near a field's cell centre an edge runs to be a farm edge, m. */
const REACH = 100
/** The covers a tractor works. */
const FIELDS: ReadonlySet<Cover> = new Set(["farmland", "vineyard", "olive"])
/** The side of a block of cells the bake indexes the fields' cells by, in cells (100 m). */
const BLOCK = 25

const { cell } = MAP.heightmap,
  { x: AX, y: AY, i: AI, j: AJ } = anchorOf(MAP.heightmap),
  COLS = MAP.heightmap.cols - 1,
  ROWS = MAP.heightmap.rows - 1,
  BLOCK_COLS = Math.ceil(COLS / BLOCK)

/** Whether `edge` is paved and no motor road: a road a tractor drives to its fields. */
const tractorRoad = (edge: number): boolean => {
  const road = roadOf(edge)
  return !isMotorRoad(road) && roadSurface(road) === "asphalt"
}

/**
 * The traffic edges' farm bits (`Bits`): number k is set where the k-th traffic edge
 * (`graph.trafficEdges`) is a farm edge. Reads the tiles' cover, the edges tile by tile (`byTile`),
 * each block of cells once.
 */
export const bakeFarmEdges = (): Bits => {
  const { trafficEdges } = graph,
    bits = newBits(trafficEdges.length),
    blocks = new Map<number, Uint16Array>()
  /** The cells of block (bi, bj) whose cover is a field, each its index in the block. */
  const fieldsIn = (bi: number, bj: number): Uint16Array => {
    const key = bj * BLOCK_COLS + bi
    let found = blocks.get(key)
    if (found === undefined) {
      const at: Array<number> = []
      for (let j = bj * BLOCK; j < Math.min(ROWS, (bj + 1) * BLOCK); j++)
        for (let i = bi * BLOCK; i < Math.min(COLS, (bi + 1) * BLOCK); i++)
          if (FIELDS.has(coverName(coverIndexAt(i, j))))
            at.push((j - bj * BLOCK) * BLOCK + i - bi * BLOCK)
      blocks.set(key, (found = Uint16Array.from(at)))
    }
    return found
  }
  const nearFields = (edge: number): boolean => {
    const ax = graph.nodeX(graph.edgeA(edge)),
      ay = graph.nodeY(graph.edgeA(edge)),
      bx = graph.nodeX(graph.edgeB(edge)),
      by = graph.nodeY(graph.edgeB(edge))
    const block = (v: number, a: number, ai: number, cells: number) =>
      Math.min(
        Math.ceil(cells / BLOCK) - 1,
        Math.max(0, Math.floor((Math.floor((v - a) / cell) + ai) / BLOCK)),
      )
    const bi0 = block(Math.min(ax, bx) - REACH, AX, AI, COLS),
      bi1 = block(Math.max(ax, bx) + REACH, AX, AI, COLS),
      bj0 = block(Math.min(ay, by) - REACH, AY, AJ, ROWS),
      bj1 = block(Math.max(ay, by) + REACH, AY, AJ, ROWS)
    for (let bj = bj0; bj <= bj1; bj++)
      for (let bi = bi0; bi <= bi1; bi++)
        for (const c of fieldsIn(bi, bj)) {
          const x = AX + (bi * BLOCK + (c % BLOCK) - AI + 0.5) * cell,
            y = AY + (bj * BLOCK + Math.floor(c / BLOCK) - AJ + 0.5) * cell
          if (distanceToSegment(ax, ay, bx, by, x, y) <= REACH) return true
        }
    return false
  }
  for (const k of byTile(trafficEdges.length, (k) => midpointOf(trafficEdges[k]!))) {
    const edge = trafficEdges[k]!
    if (tractorRoad(edge) && nearFields(edge)) setBit(bits, k)
  }
  return bits
}
