// The map build's phase on the finished terrain: the railway (lines, platforms, stations), the
// collision walls, the trees, the road graph, the level-crossing boxes and verges, and the spawns.
// The clearance indexes the spawns and the graph's dead ends are checked against go out of scope
// here.
import { isDrivable } from "../sim/map/kinds.ts"
import { WALL } from "../sim/map/wall-list.ts"
import { boreWalls } from "./bore-walls.ts"
import { gridGround, levelOn } from "./build-ground.ts"
import type { Sources } from "./build-sources.ts"
import type { Terrain } from "./build-terrain.ts"
import { lifted } from "./chains.ts"
import { collect } from "./collect.ts"
import { deckWalls } from "./deck-walls.ts"
import { endSteps } from "./end-steps.ts"
import { floorsOf } from "./floors.ts"
import { flatLine, r1, toLocal } from "./geometry.ts"
import { buildGraph } from "./graph.ts"
import { liftEnds } from "./lift-ends.ts"
import { parapets } from "./parapets.ts"
import { passageEdges } from "./passage-edges.ts"
import { onOutline } from "./play-area.ts"
import { aside, share } from "./programs.ts"
import { clearVerges, onTrack } from "./rail-clear.ts"
import { railDeckWays, trackBeds } from "./rail-decks.ts"
import { crossingBoxes, layRailway, toRailLines } from "./railway.ts"
import { REGION } from "./region.ts"
import {
  clearance,
  KERB_SHARE,
  parkedSpots,
  playerSpawn,
  regionPoi,
  startNear,
  wallIndex,
} from "./spawns.ts"
import { supportsOf } from "./supports.ts"
import { sampleGrid } from "./terrain.ts"
import { type TreeFeatures, type TreeList, treeNeeds } from "./trees.ts"
import { trunkIndex } from "./trunk-index.ts"
import { buildWalls, type Levelled } from "./walls.ts"
import { inWater } from "./water-areas.ts"

/** Room for a car to stop and turn (map.map-test.ts asks the same of every traffic dead end). */
const TURN = 2.3
/** How far from a traffic edge's line a drive wall may stand, m: the check's (`map.map-test.ts`). */
const CAR_REACH = 1

/** Processes that scatter the trees: enough to end before the walls this one raises meanwhile, at 0.8 GB each. */
const SCATTERERS = 3

/** The region's trees, scattered by processes beside this one (scatter-trees.ts): a part for each tile, in the region's order. */
const scatterBeside = async (features: TreeFeatures): Promise<ReadonlyArray<TreeList>> => {
  const of = Math.min(SCATTERERS, REGION.tiles.length),
    needs = share(treeNeeds(features))
  const answers = await Promise.all(
    Array.from({ length: of }, (_, k) => aside("scatter-trees.ts", needs, [String(k), String(of)])),
  )
  const shares = answers.map((answer) => answer.ints())
  // Each share holds, for each of its tiles in turn, the trees and then their ids.
  return REGION.tiles.map((_, k): TreeList => {
    const ints = shares[k % of]!,
      n = 2 * Math.floor(k / of)
    return { trees: ints[n]!, ids: ints[n + 1]! }
  })
}

/**
 * Whether the wall of an index says any of `mask`'s bits in `flags`, or, past the flagged list, is one
 * that `past` counts. Out here, as a function made in `solid` would hold all that `solid` does, the
 * ground among it, for as long as the clearances live.
 */
const saying =
  (flags: ArrayLike<number>, mask: number, past: boolean) =>
  (k: number): boolean =>
    k < flags.length ? (flags[k]! & mask) !== 0 : past

/** The railway, walls, trees, graph and spawns on `terrain`; `lap` marks the end of each stage. */
export const buildWorld = async (src: Sources, terrain: Terrain, lap: (label: string) => void) => {
  const { allRail, roads, water, buildings, barriers, pois, areas } = src
  const { grid, railLines, roadLines, levels } = terrain
  const at = (x: number, y: number) => sampleGrid(grid, x, y)
  // ---- the railway: lines over the running track, the platforms beside them, the stations ----
  // A line's terminal: a dead end on the play area's outline, where the track runs on beyond it, or
  // a terminus inside the map where OSM's train routes end; a line runs where those routes run.
  const { shipped, lines, kinds, platforms, stations } = layRailway(
    railLines,
    (x, y) => onOutline(x, y),
    src.routeEnds,
    src.trainRoutes,
    {
      polygons: src.platforms,
      roads: roads.flatMap((r) =>
        isDrivable(r.cls) && !lifted(r) ? [{ pts: flatLine(r.pts), w: r.w }] : [],
      ),
      crossings: src.railCrossings,
      terrain: at,
    },
    pois,
  )
  const platformAreas = platforms.map((p) => {
    areas.push({ kind: p.walkway ? "paved" : "platform", rings: p.rings }) // a walkway is a paved strip
    return areas.length - 1
  })
  // The trees read the sources and the platforms just laid alone: other processes scatter them, a
  // share of the tiles each, while this one raises the walls.
  const scattered = scatterBeside({
    areas,
    roads,
    buildings,
    water,
    rail: allRail,
    beyond: src.beyond,
  })
  lap("railway")

  // ---- collision, trees, graph ----
  // Spawns and traffic's dead ends keep off the water as well. They stand on the ground, but a dead
  // end on its road's surface (a deck's, where its parapets stand).
  const levelled = (levels: ArrayLike<number>) => ({ levels, ground: at })
  /**
   * The walls, trees and graph, in a function of their own: the ground over the finished terrain
   * (108 MB of the build's heap with the roads' segments in buckets, which a running function holds
   * until it returns), what the decks' parapets and walls lie on, goes when this returns, before the
   * verges and the spawns.
   */
  const solid = async () => {
    // The roads and, after them, the rail bridges' decks; the game's ground over the finished
    // terrain, both and the platforms just laid.
    const railDecks = railDeckWays(railLines),
      ways = [...roads, ...railDecks.roads],
      wayLines = [...roadLines, ...railDecks.lines],
      ground = gridGround(grid, ways, [...roadLines, ...railDecks.ground], platforms),
      level = levelOn(ground),
      bedAt = trackBeds(railLines)
    /** What a bridge's deck goes on onto beside it: a platform, or a rail bridge's the next track's bed. */
    const beside = (way: number, x: number, y: number) =>
      ground.platformTop(x, y) ?? (way < roads.length ? undefined : bedAt(x, y))
    // The buildings' floors, which the shipped map carries, and the tunnels' levels on the ground: a
    // bore opens a house's walls only where it passes the house at its level.
    const floors = floorsOf(grid, terrain.floors, buildings)
    /** The walls, and what the report prints of them. The decks' and the bores' own lists go when this returns. */
    const raised = () => {
      const decks = parapets(ways, level, beside),
        bores = boreWalls(roads, level, ground.terrainZ),
        under = deckWalls(ground, ways, wayLines),
        lifts = liftEnds(roads, level, ground.terrainZ),
        steps = endSteps(ground, roads, roadLines),
        passages = passageEdges(ground, roads, roadLines),
        standing = supportsOf(
          ground,
          ways,
          wayLines,
          railLines.flatMap(({ r, pts, z }) => (lifted(r) ? [] : [{ pts, z }])),
          buildings,
        )
      /** The walls of all of `lists`, in turn. */
      const joined = (...lists: ReadonlyArray<Levelled>): Levelled => ({
        walls: lists.flatMap(({ walls }) => walls),
        levels: lists.flatMap(({ levels }) => levels),
      })
      // The lifts' ends and the bridges' supports stop walkers and vehicles alike, the steps round the decks' ends and the walls
      // along the passages' floors walkers alone.
      const decked = {
        walk: joined(under.walk, lifts, steps, passages, standing.walls),
        drive: joined(under.drive, lifts, standing.walls),
      }
      return {
        walls: buildWalls(grid, ways, water, buildings, barriers, areas, decks, bores, decked, {
          floors,
          level,
          terrain: ground.terrainZ,
        }),
        parapetsReport: { walls: decks.levels.length, over: decks.over },
        boresReport: { walls: bores.levels.length },
        underReport: under.report,
        supports: standing.supports,
        supportsReport: { walls: standing.walls.levels.length, bridges: standing.supports.size },
      }
    }
    const { walls, ...reports } = raised()
    lap("walls")
    const trees = await scattered
    lap("trees")
    const trunks = trunkIndex(trees.map((part) => part.trees))
    const { flat, flags, levels: wallLevels } = walls.list
    // The vehicles' water's edge after the list's walls: it stops the drive checks alone.
    const wallsAt = wallIndex([flat, walls.driveShore]),
      walkClear = clearance(
        wallsAt,
        trunks,
        levelled(wallLevels),
        saying(flags, WALL.walk | WALL.shore, false),
      ),
      driveClear = clearance(wallsAt, trunks, levelled(wallLevels), saying(flags, WALL.drive, true))
    collect()
    // At-grade running track: no dead end of the graph on it, nor a lane or verge beside it.
    const track = railLines.flatMap(({ r, pts, z }, i) =>
      kinds[i] === undefined && !lifted(r) ? [{ pts, z }] : [],
    )
    const standsOnTrack = onTrack(track)
    const graph = buildGraph(
      roads,
      (x, y, road) => driveClear.circle(x, y, TURN, level(road, x, y)),
      (x, y, road) => standsOnTrack(x, y, level(road, x, y)),
      (x, y, road) => driveClear.circle(x, y, CAR_REACH, level(road, x, y)),
    )
    return {
      walls,
      trees,
      floors,
      walkClear,
      driveClear,
      track,
      graph,
      railDeckOf: railDecks.of,
      ...reports,
    }
  }
  const {
    walls,
    trees,
    floors,
    walkClear,
    driveClear,
    track,
    graph,
    parapetsReport,
    boresReport,
    underReport,
    supports,
    supportsReport,
    railDeckOf,
  } = await solid()
  // Level crossings: boxes of crossing nodes on one road; then no verge or lane beside the running track.
  const crossingNodes = levels.map(({ road, piece, v, vertex }) => ({
    road,
    node: graph.ids.get(v.id!)!,
    x: r1(v.x),
    y: r1(v.y),
    piece,
    vertex,
    end: roads[road]!.pts[0]!.id === v.id || roads[road]!.pts.at(-1)!.id === v.id,
  }))
  const levelCrossings = crossingBoxes(crossingNodes, lines, shipped)
  const { verges, report: clearReport } = clearVerges({
    graph,
    roads: roads.map((r, i) => ({
      cls: r.cls,
      w: r.w,
      ...(r.oneway ? { oneway: true } : {}),
      ...roadLines[i]!,
    })),
    track,
    boxes: levelCrossings.map((c) => ({
      road: c.road,
      at: c.nodes.map((n) => [graph.xy[2 * n]!, graph.xy[2 * n + 1]!] as const),
    })),
    platforms: platforms.map((p) => p.rings),
    mappedPlatforms: src.platforms.map((p) => p.rings),
  })
  collect()
  const lunigiana = REGION.id === "lunigiana"
  const station = regionPoi(pois, lunigiana ? 1813987803 : 827592490, REGION),
    carabinieri = regionPoi(pois, lunigiana ? 14183344901 : 806564311, REGION)
  // Via Roversano on the east approach of Ponte Vecchio, where there's a usable kerb.
  const [x, y] = toLocal(44.1332, 12.23478)
  const approach = lunigiana ? undefined : { x, y }
  const start = startNear(graph, roads, lunigiana ? carabinieri : undefined, approach)
  if (start === undefined) throw new Error(`--region ${REGION.key} has no connected traffic roads`)
  const player = playerSpawn(
    roads,
    walkClear,
    driveClear,
    approach ?? start.at,
    buildings,
    inWater(areas),
    start.road,
  )
  collect()
  const junctions = graph.degree.flatMap((d, n) =>
    d >= 3 ? [[graph.xy[2 * n]!, graph.xy[2 * n + 1]!] as const] : [],
  )
  const parked = parkedSpots({
    roads,
    buildings,
    areas,
    junctions,
    walk: walkClear,
    drive: driveClear,
    avoid: player,
    station,
    police: carabinieri,
    rail: railLines.flatMap(({ r, pts }, i) =>
      lifted(r) ? [] : [{ pts, running: kinds[i] === undefined }],
    ),
    crossings: crossingNodes.map(({ x, y }) => [x, y] as const),
    share: KERB_SHARE[REGION.id],
  })
  lap("spawns")
  return {
    walls: walls.list,
    blockedCells: { walk: walls.walkCells, shore: walls.shoreCells, drive: walls.driveCells },
    trees,
    graph: { xy: graph.xy, edges: graph.edges, traffic: graph.traffic, walk: graph.walk },
    verges,
    clearReport,
    spawns: {
      player,
      parked,
      ...(carabinieri === undefined ? {} : { police: { x: carabinieri.x, y: carabinieri.y } }),
    },
    railway: {
      lines: toRailLines(lines, shipped, terrain.runOuts),
      stations,
      crossings: levelCrossings,
      platforms: platforms.map((p, i) => ({
        area: platformAreas[i]!,
        ...(p.walkway ? { walkway: true } : {}),
        ...(p.name === undefined ? {} : { name: p.name }),
        axis: p.axis,
        top: p.top,
      })),
    },
    /** The parapets' walls, and the bridges whose parapets close over a road on another level, for the build's report. */
    parapets: parapetsReport,
    /** The road tunnels' bore walls, for the build's report. */
    bores: boresReport,
    /** The walls under the decks, walk and drive, and the decks they wall, for the build's report. */
    underDecks: underReport,
    /** The bridges' supports (`supportsOf`): the roads' by their index, the rail bridges' by theirs in the shipped rail. */
    supports: {
      roads: supports,
      rail: new Map(railDeckOf.map((rail, k) => [rail, supports.get(roads.length + k)])),
    },
    /** The walls round the supports' feet, and the bridge pieces that have any, for the build's report. */
    supportsReport,
    /** Each building's floor (`floorsOf`). */
    floors,
    /** Each rail piece's kind (none on a line). */
    kinds,
    /** The lines and platforms as laid, for the build's report. */
    lines,
    platforms,
  }
}
