/**
 * Farm edges (GLOSSARY: Farm edge): the traffic edges a tractor works by. A farm edge is paved
 * (asphalt, as its tyres read its OSM surface: `roadSurface`), no motor road (`isMotorRoad`), and
 * within `REACH` of a field, a vineyard or an olive grove: some 4 m cell of that cover has its
 * centre within `REACH` of the edge's centreline. The map has no orchard cover (the build draws an
 * orchard as an olive grove, as vines where Emilia-Romagna's land use maps it, or not at all).
 *
 * The answer reads the land cover, which lies in the tiles the game holds only near the player, and
 * only the cells within `REACH` of the edge's box, so it is worked out where it is asked
 * (`isFarmEdge` in `./route.ts` keeps it, as `residentsAlong` does) and stored in no map file
 * (docs/adr/0009-per-place-tables-worked-out-or-in-the-tiles.md).
 *
 * @module farm-edges
 */
import { distanceToSegment } from "./collide.ts"
import { roadOf } from "./lanes.ts"
import { type Cover, coverIndexAt, coverName } from "./map/cover.ts"
import { graph, MAP } from "./map/index.ts"
import { anchorOf, isMotorRoad } from "./map/kinds.ts"
import { roadSurface } from "./map/surface.ts"

/** How near a field's cell centre an edge runs to be a farm edge, m. */
const REACH = 100
/** The covers a tractor works. */
const FIELDS: ReadonlySet<Cover> = new Set(["farmland", "vineyard", "olive"])

const { cell } = MAP.heightmap,
  { x: AX, y: AY, i: AI, j: AJ } = anchorOf(MAP.heightmap),
  COLS = MAP.heightmap.cols - 1,
  ROWS = MAP.heightmap.rows - 1

/** Whether `edge` is paved and no motor road: a road a tractor drives to its fields. */
const tractorRoad = (edge: number): boolean => {
  const road = roadOf(edge)
  return !isMotorRoad(road) && roadSurface(road) === "asphalt"
}

/** Whether some cell of a field, a vineyard or an olive grove has its centre within `REACH` of `edge`'s centreline. */
const nearFields = (edge: number): boolean => {
  const ax = graph.nodeX(graph.edgeA(edge)),
    ay = graph.nodeY(graph.edgeA(edge)),
    bx = graph.nodeX(graph.edgeB(edge)),
    by = graph.nodeY(graph.edgeB(edge))
  /** The cell holding coordinate `v` of the lattice anchored at `a` (cell `ai`), clamped to the `cells` the map has. */
  const at = (v: number, a: number, ai: number, cells: number) =>
    Math.min(cells - 1, Math.max(0, Math.floor((v - a) / cell) + ai))
  const i0 = at(Math.min(ax, bx) - REACH, AX, AI, COLS),
    i1 = at(Math.max(ax, bx) + REACH, AX, AI, COLS),
    j0 = at(Math.min(ay, by) - REACH, AY, AJ, ROWS),
    j1 = at(Math.max(ay, by) + REACH, AY, AJ, ROWS)
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      if (!FIELDS.has(coverName(coverIndexAt(i, j)))) continue
      const x = AX + (i - AI + 0.5) * cell,
        y = AY + (j - AJ + 0.5) * cell
      if (distanceToSegment(ax, ay, bx, by, x, y) <= REACH) return true
    }
  return false
}

/**
 * Whether traffic edge `edge` is a farm edge, worked out from the road and the land cover of the
 * tiles round it. Reads only the cells within `REACH` of the edge's box, so a read near the player
 * stays inside the tiles the host keeps; a read where they are not in memory throws.
 */
export const worksFarm = (edge: number): boolean => tractorRoad(edge) && nearFields(edge)
