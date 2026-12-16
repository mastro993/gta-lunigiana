/**
 * Lookups over the map graph's edges as straight chords: the distance to an edge's centreline, its
 * midpoint, which networks it is in, and grids that find the nearest edge or the edges around a point
 * without scanning the whole map. Static, derived once from `graph`; a chord is read from its two
 * nodes when asked, never stored (an object per edge for the chords and another for the midpoints
 * kept 18 MB of the heap on Lunigiana). Kept apart from `route` so that modules `route` reads (the
 * residents along each walk edge) can use them without an import cycle.
 *
 * @module edges
 */
import { distanceToSegment, staticGrid } from "./collide.ts"
import { ANCHOR, graph } from "./map/index.ts"

/** Distance from (x, y) to the centreline of `edge`. */
export const distanceToEdge = (edge: number, x: number, y: number): number => {
  const a = graph.edgeA(edge),
    b = graph.edgeB(edge)
  return distanceToSegment(graph.nodeX(a), graph.nodeY(a), graph.nodeX(b), graph.nodeY(b), x, y)
}

/** The midpoint of `edge`'s centreline. */
export const midpointOf = (edge: number): { readonly x: number; readonly y: number } => {
  const a = graph.edgeA(edge),
    b = graph.edgeB(edge)
  return { x: (graph.nodeX(a) + graph.nodeX(b)) / 2, y: (graph.nodeY(a) + graph.nodeY(b)) / 2 }
}

/** Per graph edge, 1 where `edges` holds it: a set of edges at a byte each (three `Set`s of them kept 4-5 MB of the heap on Lunigiana). */
const flagsOf = (edges: ReadonlyArray<number>): Uint8Array => {
  const flags = new Uint8Array(graph.edgeCount)
  for (const e of edges) flags[e] = 1
  return flags
}
const trafficFlags = flagsOf(graph.trafficEdges),
  walkFlags = flagsOf(graph.walkEdges)

/** Whether AI traffic may drive `edge`: one of `graph.trafficEdges`. */
export const isTrafficEdge = (edge: number): boolean => trafficFlags[edge] === 1
/** Whether people walk `edge`: one of `graph.walkEdges`. */
export const isWalkEdge = (edge: number): boolean => walkFlags[edge] === 1

/** Grid cell of `edgeIndex`, m (edges are at most ~25 m). */
const EDGE_CELL = 32

/** Whether an edge is among some edges. */
type Keep = (edge: number) => boolean

/** The queries over a set of graph edges (`edgeIndex`). */
export interface EdgeQueries {
  /** The edge whose centreline is nearest (x, y). */
  nearest(x: number, y: number): number
  /** The edges whose midpoint is `min` to `max` m from (x, y), in an array reused by the next call. */
  around(x: number, y: number, range: readonly [min: number, max: number]): ReadonlyArray<number>
  /**
   * The same queries over the edges of this set that `member` says are in, a cheap test (a flag, a road's
   * class), asked of every edge the grid visits: the edges of a network among every edge.
   */
  view(member: Keep): EdgeQueries
  /**
   * The same queries over the edges of this set that `keep` holds, a test that may work something out
   * (`peopledIndex`), asked of the edges in range only. Both give the answers, in the order, of an index
   * of those edges alone, on this grid.
   */
  where(keep: Keep): EdgeQueries
}

/**
 * Lookups over a fixed set of graph edges (every edge when none is given) through a grid of their
 * chords, so that no query scans the whole map. `nearest`: the edge whose centreline is nearest
 * (x, y), the first of `edges` on a tie. `around`: the edges whose midpoint is `min` to `max` m from
 * (x, y), in a fixed order (the grid's cells, counted from the region's anchor, then `edges`' order),
 * in an array reused by the next call: Populate picks from it, so a part joining far off must not
 * reorder it. `view` and `where` give the same queries over some of its edges, in the same order and
 * with the same answers as an index of those edges alone, on this grid: a grid is a cell index over
 * the whole map's box however few edges it holds (4-5 MB), so each network is a view of the one grid
 * of every edge, and a view of a view asks both tests.
 */
export const edgeIndex = (edges?: ReadonlyArray<number>): EdgeQueries => {
  const edgeAt = (k: number): number => (edges === undefined ? k : edges[k]!)
  const grid = staticGrid(
    edges === undefined ? graph.edgeCount : edges.length,
    (k) => {
      const a = graph.edgeA(edgeAt(k)),
        b = graph.edgeB(edgeAt(k)),
        ax = graph.nodeX(a),
        ay = graph.nodeY(a),
        bx = graph.nodeX(b),
        by = graph.nodeY(b)
      return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)]
    },
    EDGE_CELL,
    ANCHOR,
  )
  const queries = (member?: Keep, keep?: Keep): EdgeQueries => {
    const found: Array<number> = []
    return {
      nearest: (x, y) => {
        let best = 0,
          distance = Number.MAX_VALUE
        const visit = (k: number) => {
          const edge = edgeAt(k)
          if (member !== undefined && !member(edge)) return
          const d = distanceToEdge(edge, x, y)
          // `keep` last: it may work something out (`peopledIndex`), so only a nearer edge asks it.
          if ((d < distance || (d === distance && k < best)) && (keep === undefined || keep(edge)))
            [best, distance] = [k, d]
        }
        // An edge outside the box is farther than r: once one inside is within r, it is the nearest.
        for (let r = EDGE_CELL; r < 1e6; r *= 2) {
          grid(x - r, y - r, x + r, y + r, visit)
          if (distance <= r) break
        }
        return edgeAt(best)
      },
      around: (x, y, [min, max]) => {
        found.length = 0
        grid(x - max, y - max, x + max, y + max, (k) => {
          const edge = edgeAt(k)
          if (member !== undefined && !member(edge)) return
          // `midpointOf`'s arithmetic, with no point built per edge.
          const a = graph.edgeA(edge),
            b = graph.edgeB(edge),
            d2 =
              ((graph.nodeX(a) + graph.nodeX(b)) / 2 - x) ** 2 +
              ((graph.nodeY(a) + graph.nodeY(b)) / 2 - y) ** 2
          // `keep` last: it may work something out (`peopledIndex`), so only the edges in the band ask it.
          if (d2 >= min * min && d2 <= max * max && (keep === undefined || keep(edge)))
            found.push(edge)
        })
        return found
      },
      view: (more) =>
        queries(member === undefined ? more : (edge) => member(edge) && more(edge), keep),
      where: (more) =>
        queries(member, keep === undefined ? more : (edge) => keep(edge) && more(edge)),
    }
  }
  return queries()
}

/** Lookups on every edge: one grid, which every network's lookups (`view`) are views of. */
export const everyEdge = edgeIndex()
/** Lookups on the whole traffic network. */
export const trafficIndex = everyEdge.view(isTrafficEdge)
/** Lookups on the whole walk network. */
export const walkIndex = everyEdge.view(isWalkEdge)
