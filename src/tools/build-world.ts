// The map build's phase on the finished terrain: the railway (lines, platforms, stations), the
// collision walls, the trees, the road graph, the level-crossing boxes and verges, and the spawns.
// The clearance indexes the spawns and the graph's dead ends are checked against go out of scope
// here.
import { isDrivable } from "../sim/map/kinds.ts"
import { boreWalls } from "./bore-walls.ts"
import { gridGround, levelOn } from "./build-ground.ts"
import type { Sources } from "./build-sources.ts"
import type { Terrain } from "./build-terrain.ts"
import { canopyOf } from "./canopy.ts"
import { lifted } from "./chains.ts"
import { collect } from "./collect.ts"
import { deckWalls } from "./deck-walls.ts"
import { endSteps } from "./end-steps.ts"
import { floorsOf } from "./floors.ts"
import { flatLine, r1, toLocal } from "./geometry.ts"
import { buildGraph } from "./graph.ts"
import { liftEnds } from "./lift-ends.ts"
import { parapets } from "./parapets.ts"
import { onOutline } from "./play-area.ts"
import { clearVerges, onTrack } from "./rail-clear.ts"
import { crossingBoxes, layRailway, toRailLines } from "./railway.ts"
import { REGION } from "./region.ts"
import { clearance, KERB_SHARE, parkedSpots, playerSpawn, regionPoi, startNear } from "./spawns.ts"
import { sampleGrid } from "./terrain.ts"
import { scatterTrees } from "./trees.ts"
import { trunkIndex } from "./trunk-index.ts"
import { buildWalls, type Levelled } from "./walls.ts"
import { inWater } from "./water-areas.ts"

/** Room for a car to stop and turn (map.map-test.ts asks the same of every traffic dead end). */
const TURN = 2.3
/** How far from a traffic edge's line a drive wall may stand, m: the check's (`map.map-test.ts`). */
const CAR_REACH = 1

/** The railway, walls, trees, graph and spawns on `terrain`; `lap` marks the end of each stage. */
export const buildWorld = (src: Sources, terrain: Terrain, lap: (label: string) => void) => {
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
  const solid = () => {
    // The game's ground over the finished terrain, the shipped roads and the platforms just laid.
    const ground = gridGround(grid, roads, roadLines, platforms),
      level = levelOn(ground)
    const decks = parapets(roads, level),
      bores = boreWalls(roads, level, ground.terrainZ),
      under = deckWalls(ground, roads, roadLines),
      lifts = liftEnds(roads, level, ground.terrainZ),
      steps = endSteps(ground, roads, roadLines)
    // The buildings' floors, which the shipped map carries, and the tunnels' levels on the ground: a
    // bore opens a house's walls only where it passes the house at its level.
    const floors = floorsOf(grid, terrain.floors, buildings)
    const onLevels = {
      walls: [...decks.walls, ...bores.walls],
      levels: [...decks.levels, ...bores.levels],
    }
    /** The walls of all of `lists`, in turn. */
    const joined = (...lists: ReadonlyArray<Levelled>): Levelled => ({
      walls: lists.flatMap(({ walls }) => walls),
      levels: lists.flatMap(({ levels }) => levels),
    })
    // The lifts' ends stop walkers and vehicles alike, the steps round the decks' ends walkers alone.
    const decked = { walk: joined(under.walk, lifts, steps), drive: joined(under.drive, lifts) }
    const walls = buildWalls(grid, roads, water, buildings, barriers, areas, onLevels, decked, {
      floors,
      level,
      terrain: ground.terrainZ,
    })
    lap("walls")
    const trees = scatterTrees(
      { areas, roads, buildings, water, rail: allRail, beyond: src.beyond },
      REGION,
      canopyOf(REGION),
    )
    lap("trees")
    const trunks = trunkIndex(trees.map((part) => part.trees))
    const walkClear = clearance([walls.walk, walls.shore], trunks, levelled(walls.levels.walk)),
      driveClear = clearance([walls.drive, walls.driveShore], trunks, levelled(walls.levels.drive))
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
      parapetsReport: { walls: decks.levels.length, over: decks.over },
      boresReport: { walls: bores.levels.length },
      underReport: under.report,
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
  } = solid()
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
    walls: { walk: walls.walk, shore: walls.shore, drive: walls.drive, levels: walls.levels },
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
    /** Each building's floor (`floorsOf`). */
    floors,
    /** Each rail piece's kind (none on a line). */
    kinds,
    /** The lines and platforms as laid, for the build's report. */
    lines,
    platforms,
  }
}
