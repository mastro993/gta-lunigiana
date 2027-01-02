// The map build's long stage: everything from the pinned inputs to the map cut into its tiles, but
// the tables the game's own code bakes from it. The phases (docs/map.md, "Pipeline") run one after
// another, each a function whose intermediates go out of scope when it returns: the sources
// (build-sources.ts), the terrain (build-terrain.ts), the railway, walls, trees, graph and spawns on
// it (build-world.ts), then the map put together (assemble-map.ts), cut into tiles (tile-map.ts) and
// written into a directory for the stages after it (cut-files.ts). Run by build-map.ts, which gives
// node the flags this stage's memory needs: node src/tools/build-cut.ts --region <key> --out <dir>.
import { join } from "node:path"
import { parseArgs } from "node:util"

import { WALL, wallsSaying } from "../sim/map/wall-list.ts"
import { assembleMap } from "./assemble-map.ts"
import { readSources } from "./build-sources.ts"
import { finishTerrain, profileTerrain } from "./build-terrain.ts"
import { buildWorld } from "./build-world.ts"
import { collect } from "./collect.ts"
import { writeCut } from "./cut-files.ts"
import { printRail, railSummary } from "./rail-report.ts"
import { REGION } from "./region.ts"
import { cutMap } from "./tile-map.ts"

const ROOT = join(import.meta.dirname, "../..")
if (REGION.ownTerrain && !REGION.ownOsm)
  throw new Error(
    `--region ${REGION.key} has terrain of its own and no OSM, and builds no map: its map tests read its inputs (terrain-seams.map-test.ts, and sarzana.map-test.ts Liguria's)`,
  )
const { out } = parseArgs({
  options: { region: { type: "string" }, out: { type: "string" } },
}).values
if (out === undefined) throw new Error("build-cut: --out names the directory the cut goes in")
const t0 = performance.now()
// Each stage's end: seconds from the start and the process's resident memory then, and a full
// collection (`collect`): the stage's arrays go back to the system before the next stage's stand
// beside them, not when V8 next collects.
const lap = (label: string) => {
  console.log(
    `${label.padEnd(10)} ${((performance.now() - t0) / 1000).toFixed(2).padStart(6)} s ${(process.memoryUsage.rss() / 1e6).toFixed(0).padStart(5)} MB`,
  )
  collect()
}

/**
 * The sources and the terrain's profiles on them. The DTM (`dem`), which only these two read, lives
 * in this function's frame alone: a value a running function holds is never collected, so it goes
 * when this returns, before the tile pass and the catchments.
 */
const sourcesAndProfiles = async () => {
  const { dem, uncarved, terrainSources: sources, ...src } = await readSources(ROOT, lap)
  collect()
  return { src, profiled: profileTerrain(src, dem, await uncarved, lap), sources }
}

/**
 * The sources and the finished terrain. The profiles and the uncarved grid (a file the tile pass
 * reads and the catchments take whole and fill) live in this function's frame alone, so they go when
 * it returns, before the world phase.
 */
const sourcesAndTerrain = async () => {
  const { src, profiled, sources } = await sourcesAndProfiles()
  collect()
  return { src, terrain: finishTerrain(src, profiled, lap), sources }
}

/**
 * The map put together, and what the report prints about the build. The sources, the terrain and
 * the world live in this function's frame alone, so they go before the cut: the finished grid
 * (Lunigiana's 45 million nodes, 362 MB), the features' vertex objects and what lies beyond the play
 * area.
 */
const assembled = async () => {
  const { src, terrain, sources } = await sourcesAndTerrain()
  collect()
  const world = await buildWorld(src, terrain, lap)
  const built = assembleMap(src, terrain, await terrain.water, world)
  lap("map")
  return {
    built,
    report: {
      sources,
      rail: src.railReport,
      running: src.rail.length,
      extra: src.extra.length,
      bed: terrain.bed,
      carriageways: terrain.carriageways,
      decks: terrain.decks,
      parapets: world.parapets,
      bores: world.bores,
      underDecks: world.underDecks,
      supports: world.supportsReport,
      lines: world.lines,
      platforms: world.platforms,
      clear: world.clearReport,
      offTrack: src.offTrack,
      blockedCells: world.blockedCells,
      walls: Object.fromEntries(
        Object.entries(WALL).map(([name, bit]) => [
          name,
          wallsSaying(built.walls.flags, bit).length,
        ]),
      ),
      trees: built.trees.reduce((n, part) => n + part.ids.length, 0),
    },
  }
}

/** The map cut into tiles, and what the report prints about the build; every other intermediate is gone once it returns. */
const cutBuilt = async () => {
  const { built, report } = await assembled()
  collect()
  const cut = cutMap(built, REGION.file)
  lap("cut")
  return { cut, report }
}

const { cut, report } = await cutBuilt()
writeCut(cut, out)
lap("save")
const map = cut.global()

printRail(report.rail, report.platforms)

/** Steepest vertex-to-vertex grade per road class (bridges included), over steps of >= 4 m. */
const grades: Record<string, string> = {}
for (const r of cut.whole.roads)
  for (let i = 1, j = 0; i < r.z.length; i++) {
    const ds = Math.hypot(r.pts[2 * i]! - r.pts[2 * j]!, r.pts[2 * i + 1]! - r.pts[2 * j + 1]!)
    if (ds < 4) continue
    const g = Math.abs(r.z[i]! - r.z[j]!) / ds
    if (g > parseFloat(grades[r.cls] ?? "0") / 100)
      grades[r.cls] = `${(g * 100).toFixed(1)}% (${r.id})`
    j = i
  }
console.log({
  // the most memory this process held at once, the build's largest (docs/map.md, "The build's memory")
  peak: `${((process.resourceUsage().maxRSS * 1024) / 1e9).toFixed(2)} GB`,
  // the play area's terrain by source (fetch-rt's chain), km²
  ...(report.sources === undefined
    ? {}
    : {
        terrain: Object.fromEntries(
          Object.entries(report.sources).map(([name, km2]) => [name, `${km2.toFixed(2)} km²`]),
        ),
      }),
  roads: map.vectors.counts.roads,
  buildings: map.vectors.counts.buildings,
  water: map.vectors.counts.water,
  rail: map.rail.length,
  ...railSummary({
    report: report.rail,
    running: report.running,
    extra: report.extra,
    bed: report.bed,
    lines: report.lines,
    stations: map.railway.stations,
    crossings: map.railway.crossings,
    verges: report.clear,
    roadName: (i) => map.roads[i]!.name ?? String(map.roads[i]!.id),
    roadId: (i) => map.roads[i]!.id,
  }),
  // the roads moved off the track beside them (road-off-track.ts): OSM id, how far and where it stood
  offTrack: report.offTrack.map(
    (m) => `${m.road}: ${m.moved.toFixed(2)} m from (${m.at.map((v) => v.toFixed(0)).join(", ")})`,
  ),
  // the terrain lowered under the at-grade roads' carriageways (carriageway-lid.ts): nodes, and the deepest cut, m
  carriageways: {
    nodes: report.carriageways.nodes,
    deepest: +report.carriageways.deepest.toFixed(2),
  },
  // the terrain lowered under the bridges' decks (deck-ground.ts): nodes, and the deepest cut, m
  decks: { nodes: report.decks.nodes, deepest: +report.decks.deepest.toFixed(2) },
  // the bridges' parapets (parapets.ts): their walls, and the bridges whose parapets close over a road on another level
  parapets: report.parapets,
  // the road tunnels' bore walls (bore-walls.ts): their walls
  bores: report.bores,
  // the walls under the bridges' decks (deck-walls.ts): walk and drive walls, and the decks they wall
  underDecks: report.underDecks,
  // the walls round the bridges' supports (supports.ts), and the bridge pieces that have any
  supports: report.supports,
  areas: map.vectors.counts.areas,
  barriers: map.vectors.counts.barriers,
  // the walls by what they say (wall-list.ts): one that stops people and vehicles counts in both
  walls: report.walls,
  blockedCells: report.blockedCells,
  nodes: map.graph.xy.length / 2,
  edges: map.graph.edges.length / 3,
  traffic: map.graph.traffic.length,
  walk: map.graph.walk.length,
  trees: report.trees,
  parked: map.spawns.parked.length,
  player: map.spawns.player,
  grades,
})
