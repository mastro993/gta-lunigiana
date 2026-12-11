/**
 * How many people live where, from the map's buildings: each home's residents from its floor area,
 * summed around a point (how many people are out near the player) and around each walk edge (where
 * they walk). A sum reads the buildings of the tiles round it (`buildingsIn`) and adds them in the
 * whole map's order, so its bits never depend on which tiles are in memory: a walk edge's sum is
 * worked out on first use, where the edge is read near the player (`residentsAlong`), and kept in a
 * memo. The build still bakes them (`MAP.derived.residents`) until the file drops them. Static data
 * shared by every runtime.
 *
 * @module population/density
 */
import { isWalkEdge, midpointOf, walkIndex } from "../edges.ts"
import { type Building, byTile, graph } from "../map/index.ts"
import { buildingsIn } from "../map/vectors.ts"

/** Building kinds people live in: the surveys' houses (kind `house`) and the OSM tags for homes ("yes" is an untagged OSM building, nearly always a house). */
const HOMES: ReadonlySet<string> = new Set([
  "house",
  "residential",
  "yes",
  "apartments",
  "detached",
  "semidetached_house",
  "terrace",
  "farm",
  "bungalow",
])
/** Storey height, m: the eave height over this is the number of floors (at least 1, at most `MAX_FLOORS`). */
const STOREY = 3
const MAX_FLOORS = 5
/**
 * Gross floor area per resident, m²: ISTAT's 2023 average occupied dwelling is 101 m² for 2.25 people (45 m² each, usable
 * area), and walls and stairs take about a fifth of the gross.
 */
const GROSS_PER_RESIDENT = 56
/**
 * Share of homes lived in: an estimate, since many village houses in the Apuan valleys are holiday homes or empty. At 0.3 the
 * homes of the Valle del Lucido (part lucido) hold about 3,250 residents.
 */
const LIVED_IN = 0.3

/** Residents of `building`, as float32: 0 for anything that is not a home, and for ruins. */
export const residentsOf = (b: Building): number => {
  if (!HOMES.has(b.kind) || b.ruins === true || b.style === "ruin") return 0
  let twice = 0
  for (let k = 0, n = b.outer.length; k < n; k += 2)
    twice += b.outer[k]! * b.outer[(k + 3) % n]! - b.outer[(k + 2) % n]! * b.outer[k + 1]!
  let area = Math.abs(twice) / 2
  for (const hole of b.holes ?? []) {
    let h = 0
    for (let k = 0, n = hole.length; k < n; k += 2)
      h += hole[k]! * hole[(k + 3) % n]! - hole[(k + 2) % n]! * hole[k + 1]!
    area -= Math.abs(h) / 2
  }
  const floors = Math.min(MAX_FLOORS, Math.max(1, Math.round(b.h / STOREY)))
  return Math.fround((Math.max(0, area) * floors * LIVED_IN) / GROSS_PER_RESIDENT)
}

/** The centre of `building`: the mean of its outer ring's vertices. */
export const buildingCentre = ({ outer }: Building): { readonly x: number; readonly y: number } => {
  let x = 0,
    y = 0
  const n = outer.length / 2
  for (let k = 0; k < outer.length; k += 2) [x, y] = [x + outer[k]!, y + outer[k + 1]!]
  return { x: x / n, y: y / n }
}

/** Residents of the homes whose centre is within `r` m of (x, y), added in the whole map's order (`buildingsIn`). */
export const residentsNear = (x: number, y: number, r: number): number => {
  let sum = 0
  buildingsIn(x - r, y - r, x + r, y + r, (_, building) => {
    const centre = buildingCentre(building),
      dx = centre.x - x,
      dy = centre.y - y
    if (dx * dx + dy * dy <= r * r) sum += residentsOf(building)
  })
  return sum
}

/** Walk edges count the residents within this many metres of their midpoint. */
export const EDGE_REACH = 60
/**
 * A walk edge with fewer residents than this nearby (a lone house or two) never gets a spawn, and walkers seldom turn into one
 * (`WALK_FLOOR` in route.ts): an isolated street stays empty.
 */
export const PEOPLED = 6

/** The residents within `EDGE_REACH` m of the midpoint of `edge`, as float32: what the build bakes and `residentsAlong` keeps. */
const sumAround = (edge: number): number => {
  const m = midpointOf(edge)
  return Math.fround(residentsNear(m.x, m.y, EDGE_REACH))
}

/**
 * Per walk edge (`graph.walkEdges` order), the residents within `EDGE_REACH` m of its midpoint, as
 * float32, for the build to bake (`MAP.derived.residents`): what `residentsAlong` works out when asked.
 */
export const bakeResidents = (): Array<number> => {
  const out: Array<number> = Array.from({ length: graph.walkEdges.length })
  // Tile by tile (each edge's sum is its own): the build keeps only a few tiles in memory.
  for (const k of byTile(out.length, (k) => midpointOf(graph.walkEdges[k]!)))
    out[k] = sumAround(graph.walkEdges[k]!)
  return out
}

/** `residentsAlong` of every edge, filled in on first use: -1 until then (a count is never negative). */
const edgeResidents = new Float32Array(graph.edgeCount).fill(-1)
/**
 * Residents within `EDGE_REACH` m of the midpoint of walk edge `edge` (0 for any other edge), worked out
 * on first use from the buildings of the tiles round it, as the build bakes them (float32), and kept.
 * A read where those tiles are not in memory throws and keeps nothing.
 */
export const residentsAlong = (edge: number): number => {
  if (!isWalkEdge(edge)) return 0
  if (edgeResidents[edge]! < 0) edgeResidents[edge] = sumAround(edge)
  return edgeResidents[edge]!
}
/** Lookups over the walk edges people walk: those with at least `PEOPLED` residents nearby. */
export const peopledIndex = walkIndex.where((e) => residentsAlong(e) >= PEOPLED)
