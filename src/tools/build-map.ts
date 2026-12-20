// Builds src/sim/map/monzone.bin and its tiles (src/sim/map/monzone/<i>_<j>.bin) from data/raw:
// OSM (fetch-osm.ts) and the Regione Toscana CTR 1:2000, LiDAR DTM and land cover (data/raw/rt,
// written by fetch-rt.ts). Run: node src/tools/build-map.ts  (pnpm map), from any directory;
// `--region <key>` builds another region (region.ts), a test region into test-maps/. Output is
// deterministic: gunzipped, the same bytes on every machine, arm64 and x64 alike, and the same build
// hash; gzipped, the same files with the same Node build (another zlib or OS writes other compressed
// bytes). The build's trigonometry is Ritmo's `Ops`, as V8's `Math` rounds differently on arm64 and
// x64 (docs/map.md).
//
// The phases (docs/map.md, "Pipeline") run one after another, each a function whose intermediates
// go out of scope when it returns: the sources (build-sources.ts), the terrain (build-terrain.ts),
// the railway, walls, trees, graph and spawns on it (build-world.ts), then the map put together,
// cut into tiles, baked and written (build-output.ts), the full map's overview painted from its
// vectors into `<file>/overview.png` beside the tiles (overview.ts), and last the map stamp,
// `<file>/stamp.json`: the commit the build started on, whether its map inputs had uncommitted
// changes at its start or end or a commit made between them moved one, and the build hash
// (map-stamp.ts).
import { join } from "node:path"
import { setFlagsFromString } from "node:v8"

import { assembleMap, writeMap } from "./build-output.ts"
import { readSources } from "./build-sources.ts"
import { finishTerrain, profileTerrain } from "./build-terrain.ts"
import { buildWorld } from "./build-world.ts"
import { collect } from "./collect.ts"
import { stampAcross, stampNow, writeStamp } from "./map-stamp.ts"
import { writeOverview } from "./overview.ts"
import { printRail, railSummary } from "./rail-report.ts"
import { mapDir, REGION } from "./region.ts"
import { cutMap } from "./tile-map.ts"

const ROOT = join(import.meta.dirname, "../..")
if (REGION.ownTerrain && !REGION.ownOsm)
  throw new Error(
    `--region ${REGION.key} has terrain of its own and no OSM, and builds no map: its map tests read its inputs (terrain-seams.map-test.ts, and sarzana.map-test.ts Liguria's)`,
  )
// The JS heap grows by a fifth of what a full collection leaves before the next one, not by V8's
// own factor (up to fourfold): the garbage of a stage's short-lived indexes and fields took the
// heap, and the resident set with it, 0.6-0.9 GB past what was live (docs/map.md, "Pipeline").
// `pnpm map` and `pnpm maps` give it on node's command line, V8's supported way; set here too for a
// build run as `node src/tools/build-map.ts`, though V8 may ignore a flag set once it has started.
// They give two more the same way, which no code here can set: `--max-semi-space-size=16` (V8's young
// generation, 134 MB resident at its default) and, for macOS, `MallocLargeCache=0` (its allocator
// keeps the last 64 or so freed blocks of a megabyte or more resident): 0.5 GB of the peak (docs/map.md).
setFlagsFromString("--heap-growing-percent=20")
const start = stampNow(ROOT)
const t0 = performance.now()
// Each stage's end: seconds from the start and the process's resident memory then, and a full
// collection (`collect`): the stage's arrays go back to the system before the next stage's stand
// beside them, not when the heap next grows by a fifth.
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
  const { dem, terrainSources: sources, ...src } = await readSources(ROOT, lap)
  collect()
  return { src, profiled: profileTerrain(src, dem, lap), sources }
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
  const world = buildWorld(src, terrain, lap)
  const built = assembleMap(src, terrain, world)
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
      lines: world.lines,
      platforms: world.platforms,
      clear: world.clearReport,
      offTrack: src.offTrack,
      blockedCells: world.blockedCells,
      shoreWalls: built.walls.shore.length / 4,
      trees: built.trees.reduce((n, part) => n + part.ids.length, 0),
    },
  }
}

/** The map cut into tiles, the vectors the overview paints, and what the report prints about the build; every other intermediate is gone once it returns. */
const cutBuilt = async () => {
  const { built, report } = await assembled()
  collect()
  const cut = cutMap(built, REGION.file)
  lap("cut")
  return {
    cut,
    overview: {
      bounds: built.bounds,
      layers: {
        outline: built.outline,
        areas: built.areas,
        water: built.water,
        rail: built.rail,
        roads: built.roads,
        buildings: built.buildings,
      },
    },
    report,
  }
}

const { cut, overview, report } = await cutBuilt()
const dir = join(ROOT, mapDir(REGION))
const written = await writeMap(cut, join(dir, `${REGION.file}.bin`), join(dir, REGION.file), lap)
const map = written.global
// After the tiles: writing them empties their directory first.
const overviewBytes = writeOverview(
  join(dir, REGION.file, "overview.png"),
  overview.layers,
  overview.bounds,
)
lap("overview")
writeStamp(join(dir, REGION.file), { ...stampAcross(ROOT, start, stampNow(ROOT)), hash: map.hash })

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
const kb = (bytes: number) => `${(bytes / 1024).toFixed(0)} KB`,
  jsonKb = (v: unknown) => kb(JSON.stringify(v).length)
console.log({
  hash: map.hash,
  tiles: written.tiles,
  bytes: written.bytes,
  largestTile: written.largest,
  overview: kb(overviewBytes),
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
  areas: map.vectors.counts.areas,
  barriers: map.vectors.counts.barriers,
  wallsWalk: map.walls.counts.walk,
  wallsShore: report.shoreWalls,
  wallsDrive: map.walls.counts.drive,
  blockedCells: report.blockedCells,
  nodes: map.graph.xy.length / 2,
  edges: map.graph.edges.length / 3,
  traffic: map.graph.traffic.length,
  walk: map.graph.walk.length,
  trees: report.trees,
  parked: map.spawns.parked.length,
  player: map.spawns.player,
  grades,
  // the files' parts before gzip (the global JSON line and its sections, the tiles' lines and sections summed, and each layer of the tiles' vectors, its JSON on their lines and its coordinates), and the JSON line's two biggest fields
  sizes: {
    ...Object.fromEntries(Object.entries(written.sizes).map(([part, n]) => [part, kb(n)])),
    roads: jsonKb(map.roads),
    pois: jsonKb(map.pois),
  },
})
