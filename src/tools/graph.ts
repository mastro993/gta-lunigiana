// Road graph from shared vertex ids (clip points get their own nodes), edges densified to <= 25 m.
import { isMotorRoad, isTraffic } from "../sim/map/kinds.ts"
import type { RoadF } from "./features.ts"
import { arcLengths, type P, pointAt, r1, type V } from "./geometry.ts"
import { simplifyLine } from "./rail-match.ts"

const MAX_EDGE = 25
/** Dead ends on the play area's outline stop this far (m) back along the road: past the road-exit caps (4 m in) with room for a car's nose. */
const EXIT = 8
/**
 * How far off a road's line an edge may run, m: a bend's curve has a vertex every metre or two (`curveRoads`), and a driver sees no
 * farther than the edge after its own (src/sim/systems/traffic.ts), so an edge runs on past the curve's vertices that lie this near it.
 * It ends at every vertex of OSM's: the houses give way to OSM's straights too (`clipBuildings`), so a lane that fits a narrow street
 * runs there. Ending at only those of them it must to keep this near the line, it left one pinch too narrow for a bus, and the SR445
 * beyond it, 17 km, with none.
 */
const CHORD = 0.5
/** Two points this close (m) can round to one 0.1 m node (a cell's diagonal is 0.14 m): a node is never made so near a vertex. */
const CELL = 0.15

/** The polyline with each end on the outline (a clip point: no id) pulled EXIT m back along it. */
const trimExits = (pts: ReadonlyArray<V>): ReadonlyArray<V> => {
  const head = (q: ReadonlyArray<V>): Array<V> => {
    const s = arcLengths(q)
    if (q[0]!.id !== undefined || s.at(-1)! < 2 * EXIT) return [...q]
    const p = pointAt(q, s, EXIT)
    let i = 1
    while (s[i]! <= EXIT) i++
    // A trim that ends this close before the next vertex ends at it, else its node would be that vertex's twin.
    return s[i]! - EXIT < CELL ? q.slice(i) : [{ x: p.x, y: p.y }, ...q.slice(i)]
  }
  return head(head(pts).reverse()).reverse()
}

/** The polyline less the curve's vertices (`V.curve`) it keeps within CHORD m of with none. */
const chords = (pts: ReadonlyArray<V>): ReadonlyArray<V> => {
  const out: Array<V> = [pts[0]!]
  let from = 0
  for (let i = 1; i < pts.length; i++) {
    if (i < pts.length - 1 && pts[i]!.curve === true) continue
    const run = pts.slice(from, i + 1),
      kept = new Set(
        simplifyLine(
          run.map((v): P => [v.x, v.y]),
          CHORD,
        ).map(([x, y]) => `${x},${y}`),
      )
    out.push(...run.slice(1, -1).filter((v) => kept.has(`${v.x},${v.y}`)), pts[i]!)
    from = i
  }
  return out
}

interface GraphOut {
  readonly xy: Array<number>
  readonly edges: Array<number>
  readonly traffic: Array<number>
  readonly walk: Array<number>
  /** Node degree over all edges. */
  readonly degree: Array<number>
  /** The node of each vertex id the graph has one for (OSM's, the conflation's `ctr:` and `culvert:` ones, or a pier's `pier:` cut at the water's edge); clip and split points are keyed `clip:`/`mid:`. */
  readonly ids: ReadonlyMap<string, number>
}

/** Edge indices of the largest connected component among `ids`. */
const largest = (
  nodes: number,
  edges: ReadonlyArray<number>,
  ids: ReadonlyArray<number>,
): Array<number> => {
  const parent = Array.from({ length: nodes }, (_, i) => i)
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!
    return i
  }
  for (const e of ids) parent[find(edges[3 * e]!)] = find(edges[3 * e + 1]!)
  const size = new Map<number, number>()
  for (const e of ids) size.set(find(edges[3 * e]!), (size.get(find(edges[3 * e]!)) ?? 0) + 1)
  const [root] = [...size].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] ?? [-1]
  return ids.filter((e) => find(edges[3 * e]!) === root)
}

/**
 * Drops edges hanging off a dead end (`end` is its dead-end node) while `drop` says so, repeatedly.
 * Each pass counts the nodes' degrees in one array the passes share, not a `Map` for each: a spur
 * many edges long takes as many passes, and Lunigiana's 307,390 nodes in a map each, garbage until
 * V8 next collects, left the heap 70 MB fuller at the end of the graph's stage.
 */
const pruneSpurs = (
  nodes: number,
  edges: ReadonlyArray<number>,
  ids: ReadonlyArray<number>,
  drop: (e: number, end: number) => boolean,
): Array<number> => {
  let kept = [...ids]
  const deg = new Int32Array(nodes)
  for (;;) {
    deg.fill(0)
    for (const e of kept) {
      deg[edges[3 * e]!]!++
      deg[edges[3 * e + 1]!]!++
    }
    const next = kept.filter(
      (e) => ![edges[3 * e]!, edges[3 * e + 1]!].some((n) => deg[n] === 1 && drop(e, n)),
    )
    if (next.length === kept.length) return kept
    kept = next
  }
}

/**
 * The road graph. Traffic drops tunnel spurs and dead-end tips where `roomy(x, y, road)` is false
 * (no room for a car to stop and turn on road `road`, its index: lanes that end between houses);
 * traffic and walkers both drop dead-end tips where `onRail(x, y, road)` is true (on the running
 * track: a driveway OSM ends 2.39 m from the Lucca–Aulla line by Aulla station). It has a node at each vertex of a
 * road but the curves' (`chords`).
 */
export const buildGraph = (
  roads: ReadonlyArray<RoadF>,
  roomy: (x: number, y: number, road: number) => boolean,
  onRail: (x: number, y: number, road: number) => boolean = () => false,
  clear: (x: number, y: number, road: number) => boolean = () => true,
): GraphOut => {
  const ids = new Map<string, number>()
  const xy: Array<number> = [],
    edges: Array<number> = []
  const node = (key: string, x: number, y: number) => {
    let id = ids.get(key)
    if (id === undefined) {
      id = xy.length / 2
      ids.set(key, id)
      xy.push(r1(x), r1(y))
    }
    return id
  }
  roads.forEach((r, ri) => {
    let prev = -1
    const exits = trimExits(r.pts)
    chords(exits).forEach((p, k) => {
      const cur = node(p.id ?? `clip:${ri}:${k}`, p.x, p.y)
      if (prev >= 0 && prev !== cur) {
        const ax = xy[2 * prev]!,
          ay = xy[2 * prev + 1]!,
          bx = xy[2 * cur]!,
          by = xy[2 * cur + 1]!
        const n = Math.ceil(Math.hypot(bx - ax, by - ay) / MAX_EDGE)
        let a = prev
        for (let s = 1; s < n; s++) {
          const mid = node(
            `mid:${ri}:${k}:${s}`,
            ax + ((bx - ax) * s) / n,
            ay + ((by - ay) * s) / n,
          )
          edges.push(a, mid, ri)
          a = mid
        }
        edges.push(a, cur, ri)
      }
      prev = cur
    })
  })
  const nodes = xy.length / 2,
    all = Array.from({ length: edges.length / 3 }, (_, e) => e)
  const road = (e: number) => roads[edges[3 * e + 2]!]!
  const free = (e: number) => {
    const ax = xy[2 * edges[3 * e]!]!,
      ay = xy[2 * edges[3 * e]! + 1]!,
      bx = xy[2 * edges[3 * e + 1]!]!,
      by = xy[2 * edges[3 * e + 1]! + 1]!,
      n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)))
    for (let s = 0; s <= n; s++)
      if (!clear(ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n, edges[3 * e + 2]!))
        return false
    return true
  }
  const drivable = all.filter((e) => isTraffic(road(e).cls) && !road(e).private && free(e))
  const railed = (e: number, n: number) => onRail(xy[2 * n]!, xy[2 * n + 1]!, edges[3 * e + 2]!)
  const traffic = largest(
    nodes,
    edges,
    pruneSpurs(
      nodes,
      edges,
      drivable,
      (e, n) =>
        road(e).tunnel === true ||
        !roomy(xy[2 * n]!, xy[2 * n + 1]!, edges[3 * e + 2]!) ||
        railed(e, n),
    ),
  )
  const walk = largest(
    nodes,
    edges,
    pruneSpurs(
      nodes,
      edges,
      all.filter((e) => road(e).tunnel !== true && !isMotorRoad(road(e))),
      railed,
    ),
  )
  const degree = Array.from({ length: nodes }, () => 0)
  for (const e of all) {
    degree[edges[3 * e]!]!++
    degree[edges[3 * e + 1]!]!++
  }
  return { xy, edges, traffic, walk, degree, ids }
}
