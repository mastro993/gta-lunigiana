// The map build's first phase: the pinned inputs in data/raw (OSM, the surveys of the ground, the
// DTM, the land cover; Regione Toscana's and each part's Regione Liguria's, its beaches and its sea
// floor's isobaths among them) read into features, the shore and the sea from OSM's coastline among
// them, the sea's floor from the isobaths, the rail conflated onto
// the CTR, and the districts fitted, so the OSM and the surveys go out of scope before the terrain
// is built.
import { existsSync } from "node:fs"
import { join } from "node:path"

import type { Area, Barrier } from "../sim/map/index.ts"
import { isWaterArea, TILE } from "../sim/map/kinds.ts"
import { nameFromAddresses } from "./addresses.ts"
import { aroundBeaches } from "./beach-coast.ts"
import { uncarvedGrid } from "./build-grid.ts"
import { extractBuildings } from "./building-features.ts"
import { readCensus } from "./census.ts"
import { lifted } from "./chains.ts"
import { cityWalls } from "./city-walls.ts"
import { coastIndex, coastLines, seaAreas, shoreLines } from "./coast.ts"
import { collect } from "./collect.ts"
import { conflateRail } from "./conflate.ts"
import { readCtrRail, splitIn } from "./ctr-rail.ts"
import { fitRoads, pavedAreas } from "./ctr.ts"
import { extractCulverts } from "./culverts.ts"
import { readDatedFootprints, stoodIn1954 } from "./dated-footprints.ts"
import { deckSidewalks } from "./deck-sidewalks.ts"
import { fitDistricts } from "./districts.ts"
import { type Dem, loadDtm, loadGeoDtm, sourceAreas } from "./dtm.ts"
import { enclosures } from "./enclosures.ts"
import {
  extractAreas,
  extractBarriers,
  extractGoneRail,
  extractBusStops,
  extractPois,
  extractRail,
  extractRoads,
  extractWater,
} from "./features.ts"
import { centroid, flatLine, pointInRing, r1, type V } from "./geometry.ts"
import { inListed } from "./grid-tiles.ts"
import { clipBuildings } from "./house-walls.ts"
import { indoorEnds } from "./indoor-ends.ts"
import { builtNear, extractLifts, liftCuts, liftLines } from "./lifts.ts"
import { FOREST_EDITIONS, ligFolders } from "./liguria.ts"
import { readManifest } from "./manifest.ts"
import { readOsms } from "./osm.ts"
import { extractPistes } from "./pistes.ts"
import { platformLines } from "./platform-lines.ts"
import { clipBeyond, heldInPlay, inPlay, onOutline } from "./play-area.ts"
import { underRail } from "./rail-crossings.ts"
import { railDeckRoads } from "./rail-decks.ts"
import { routeEnds, trainRoutes } from "./rail-routes.ts"
import { onLine } from "./railway.ts"
import { readReach } from "./reach.ts"
import {
  REGION,
  RER_LAND_USE,
  censusPath,
  dtmDir,
  inputParts,
  osmFiles,
  type Rect,
  sedimiFile,
  ucsFile,
  ucsParts,
} from "./region.ts"
import { curveRoads } from "./road-curves.ts"
import { moveOffTrack } from "./road-off-track.ts"
import { seaFloor } from "./sea-floor.ts"
import { extractShore, holedSea, offBeaches, splitPiers } from "./shore.ts"
import { NO_SURVEY, readSurveys } from "./surveys.ts"
import { EMILIA_ROMAGNA, readIsobaths, readPolygons, readUcs } from "./ucs.ts"
import { openBarriers } from "./walls.ts"
import { holdsCell, inAreas } from "./water-areas.ts"

/** Whether two water areas draw the same water: either's centroid lies in the other's outer ring. */
const overlap = (a: Area, b: Area): boolean => {
  const [ax, ay] = centroid(a.rings[0]!),
    [bx, by] = centroid(b.rings[0]!)
  return pointInRing(ax, ay, b.rings[0]!) || pointInRing(bx, by, a.rings[0]!)
}

/** Each listed tile's square cut to the region's bounds: the boxes the sea is closed over (`seaAreas`). */
const tileBoxes = (): Array<Rect> => {
  const { minX, minY, maxX, maxY } = REGION.bounds
  return REGION.tiles.map(({ i, j }) => [
    Math.max(minX, i * TILE),
    Math.max(minY, j * TILE),
    Math.min(maxX, (i + 1) * TILE),
    Math.min(maxY, (j + 1) * TILE),
  ])
}

/** The features every later phase reads (the DTM apart: only the terrain reads it; and the report's terrain sources). */
export type Sources = Omit<
  Awaited<ReturnType<typeof readSources>>,
  "dem" | "terrainSources" | "uncarved"
>

/**
 * The uncarved terrain without the source of its cells, and each source's share of the play area
 * (`sourceAreas`), which is all the codes are read for: it is the first thing read, so the codes
 * (260 MB of Lunigiana's with Pontremoli's part, a byte a cell) are gone before the OSM extracts
 * and the surveys fill the heap, not beside them.
 */
const readTerrain = async (root: string, lunigiana: boolean) => {
  const dem = lunigiana
    ? loadDtm(join(root, dtmDir(REGION)), REGION)
    : await loadGeoDtm(join(root, "data/raw/cesena/dtm.tif"))
  return {
    dem: { at: dem.at, grid: dem.grid } satisfies Dem,
    // Sampled by other threads while this one reads the sources and profiles the lines.
    uncarved: uncarvedGrid(dem.shared!),
    terrainSources:
      dem.source === undefined ? undefined : sourceAreas(dem.source, REGION.bounds, inPlay),
  }
}

/** Reads the region's inputs under `root` into features; `lap` marks the end of each stage. */
export const readSources = async (root: string, lap: (label: string) => void) => {
  const lunigiana = REGION.id === "lunigiana"
  const { dem, terrainSources, uncarved } = await readTerrain(root, lunigiana)
  /** Each part's Regione Liguria sources (fetch-lig), where it has some. */
  const lig = ligFolders(root, REGION.parts)
  // Every part's extract, merged by id (fetch-osm writes one a part).
  const osm = readOsms(osmFiles(REGION).map((file) => join(root, file)))
  // Liguria's beaches (Spiagge), where a part's sources hold them; the shore; and the sea, closed
  // from OSM's coastline, led round the beaches it cuts through, over each listed tile (none where
  // the extracts hold no coastline), the breakwaters off the beach cut out of it.
  const ligFiles = (name: string) =>
    lig.map((dir) => join(dir, name)).filter((file) => existsSync(file))
  const beaches = readPolygons(ligFiles("spiagge.json.gz"))
  const shore = extractShore(osm, beaches)
  const coast = aroundBeaches(coastLines(osm), beaches),
    sea = holedSea(seaAreas(coast, tileBoxes()), shore.raised)
  const { survey, ctr2019 } = lunigiana
    ? readSurveys(join(root, "data/raw/rt"), lig, undefined, readReach())
    : { survey: NO_SURVEY, ctr2019: NO_SURVEY }
  const ctrRail = lunigiana
    ? readCtrRail(join(root, "data/raw/rt/ctr"))
    : { tracks: [], bridges: [], tunnels: [], platforms: [], crossings: [] }
  // The level crossings the play area holds: the rail and roads are cut at its outline, so one
  // beyond it would hold no level-crossing node.
  const crossings = heldInPlay(ctrRail.crossings)
  // A culvert under a CTR rail bridge runs in the open, under its span: OSM maps the Canale di
  // Campiglia's pass under the line by Gassano as one (way 865496237), under the CTR's 6.7 m bridge,
  // its channel open under it on the 2010 and 2023 orthophotos.
  const bridges = ctrRail.bridges.map((b) => b.rings)
  const openCulvert = (pts: ReadonlyArray<V>) => splitIn(pts, bridges).some((run) => run.inside)
  // OSM's rail on the CTR's surveyed tracks, plus the tracks only the CTR has but where OSM maps
  // the rails gone; level-crossing nodes slide along their roads with it, and what its bridges span
  // stays under them (water widths depend on the way's mean ground, so the terrain is loaded first).
  // A road OSM lays under the track with no tunnel tag runs under it (`underRail`), a path beside a
  // bridge on its layer is a bridge too (`deckSidewalks`), and a path's bridge or bore ending at a
  // lift or a door ends there on a level of its own (`indoorEnds`).
  const osmRail = extractRail(osm)
  const conflated = conflateRail(
    osmRail,
    underRail(indoorEnds(osm, deckSidewalks(extractRoads(osm))), osmRail),
    extractWater(osm, dem.at, undefined, openCulvert),
    { ...ctrRail, crossings },
    lunigiana ? undefined : { drop: new Set(), reserved: new Set(), swap: new Map() },
    extractGoneRail(osm),
  )
  const { rail, extra, water, moves, report } = conflated
  lap("rail")
  // Widths are measured across OSM's own line, then the bends of the roads a car drives become curves.
  fitRoads(conflated.roads, survey.roadAreas, survey.mapped)
  nameFromAddresses(osm, conflated.roads)
  const roads = curveRoads(conflated.roads, [...rail, ...extra, ...water], inPlay)
  // A water area holding no cell of the grid holds no water the game draws or carves, and the game
  // would read still water over the ground under it: a 6.0 m² pool under a path's bridge at the
  // Mulini Bozzo Luero (OSM 1032984030, round (−15432, 1585)), 0.8 m deep. Left out before any other
  // water is read against it.
  const drawable = (a: Area) => !isWaterArea(a.kind) || holdsCell(a.rings)
  // Lunigiana's orchards with no trees tag are olive groves low down (`extractAreas`).
  const osmAreas = [
      ...extractAreas(osm, lunigiana ? dem.at : undefined),
      // The ski pistes, each downhill way widened to its cut (`extractPistes`).
      ...extractPistes(osm),
      // And the cut under each drawn lift, the woods cleared along its line (`liftCuts`).
      ...liftCuts(liftLines(osm, inPlay)),
    ].filter(drawable),
    drawnWater = [...osmAreas, ...sea].filter((a) => isWaterArea(a.kind))
  // The sea's floor rises to the shore, the coastline less where it closes a river or a lake across
  // its mouth, from Liguria's survey of it (its isobaths, where a part's sources hold them).
  const shoreline = coastIndex(
    shoreLines(
      coast,
      inAreas(osmAreas, (k) => k === "river" || k === "lake"),
    ),
  )
  const floor = seaFloor(shoreline, readIsobaths(ligFiles("isobaths.json.gz")))
  const [tipi2025, tipi2010] = FOREST_EDITIONS.map(({ file }) => readPolygons(ligFiles(file)))
  const areas: Array<Area> = [
    ...osmAreas.filter((a) => a.kind !== "platform"),
    // Rock, pastures and quarries OSM lacks above the woods, the rivers' gravel, the woods by type
    // (they refine OSM's, and fill only ground no OSM area claims: `FILL` in sim/map/raster.ts),
    // the olive groves and vineyards OSM lacks on the hills, and the water bodies OSM and the sea
    // lack (OSM's own draws the same water finer, with its level); Liguria's gravel but on its
    // beaches, whose material Spiagge gives.
    ...(lunigiana
      ? [
          ...readUcs(ucsParts(REGION).map((part) => join(root, ucsFile(part)))),
          ...offBeaches(readUcs(lig.map((dir) => join(dir, "uds.json.gz"))), beaches),
        ].filter((a) => !isWaterArea(a.kind) || !drawnWater.some((o) => overlap(a, o)))
      : // Cesena's fields, orchards, vines, olives, meadows, woods and badlands, which OSM maps little of.
        readUcs([join(root, RER_LAND_USE)], undefined, EMILIA_ROMAGNA)),
    ...pavedAreas(survey.roadAreas),
    // The beaches, the piers' decks and the breakwaters, and the sea over them.
    ...shore.areas,
    ...sea,
  ].filter(drawable)
  // The piers last, as OSM maps them (no survey maps a pier's deck), decks over the water alone.
  roads.push(
    ...splitPiers(
      shore.piers,
      areas.filter((a) => isWaterArea(a.kind)),
    ),
  )
  // The platforms: the 2019 CTR's where its sheets map the ground (the only survey whose rail is
  // read), OSM's elsewhere, cut cell by cell at the sheets' edges (Aulla Lunigiana's run 330 m on
  // south of 24C60's, where no 2019 sheet maps the ground); those the play area holds, as one
  // beyond it would stand by the stub of rail its outline leaves.
  const platforms = heldInPlay([
    ...ctrRail.platforms,
    ...osmAreas
      .filter((a) => a.kind === "platform")
      .map((a, i) => ({ src: `OSM platform ${i}`, rings: a.rings, leftTo: ctr2019.mapped })),
    // And those OSM draws as lines, a band about each (`platformLines`): Sarzana's and Arcola's.
    ...platformLines(
      osm,
      osmAreas.flatMap((a) => (a.kind === "platform" ? [a.rings] : [])),
    ).map((rings, i) => ({
      src: `OSM platform line ${i}`,
      rings,
      leftTo: ctr2019.mapped,
    })),
  ])
  // A road OSM draws too near the track beside it for a car to pass a train is moved off it, before
  // anything stands on the road or its terrain is cored (`moveOffTrack`).
  const allRail = [...rail, ...extra],
    ends = routeEnds(osm),
    routes = trainRoutes(osm),
    running = onLine(
      allRail.map((r) => ({ r, pts: flatLine(r.pts) })),
      (x, y) => onOutline(x, y),
      ends,
      routes,
    )
  const runs = allRail.filter((r, i) => running[i]! && !lifted(r)),
    track = runs.map((r) => flatLine(r.pts))
  const offTrack = moveOffTrack(
    roads,
    runs,
    allRail.filter(lifted),
    platforms.map((p) => p.rings),
    dem.at,
  )
  collect()
  const { held, beyond: buildingsBeyond } = extractBuildings(osm, survey)
  // Each building's age, where Regione Toscana's dated footprints say it, read off its whole outline.
  const stood = stoodIn1954(
    readDatedFootprints(
      inputParts(REGION).flatMap((part) =>
        readManifest(part.key).sedimi ? [join(root, sedimiFile(part))] : [],
      ),
    ),
  )
  const dated = held.map((b) => {
    const old = stood(b)
    return old === undefined ? b : { ...b, evidence: { ...b.evidence, old } }
  })
  // They give way to OSM's straights as well as to the curves: a house's corner 1.26 m off the curve, no longer cut back from the
  // straight beside it, left the one road into Monzone too narrow for a truck.
  const buildings = clipBuildings(dated, [...roads, ...conflated.roads])
  collect()
  // A wall or a fence under a rail bridge opens under its deck, as under a road's: it would stop
  // whoever is on the deck, standing at every level.
  const railDecks = railDeckRoads(allRail)
  const barriers: Array<Barrier> = [
    ...openBarriers([...extractBarriers(osm), ...shore.barriers], [...roads, ...railDecks]),
    ...cityWalls(osm, roads),
    ...enclosures(osm, survey.enclosures ?? [], {
      roads,
      buildings,
      track: [...track, ...railDecks.map((r) => flatLine(r.pts))],
    }),
  ]
  collect()
  // Stops and the Equi foot crossing stand where the rail took their nodes.
  const pois = extractPois(osm).map((p) => {
    const to = p.kind.startsWith("area:") ? undefined : moves.get(String(p.id))
    return to === undefined ? p : { ...p, x: r1(to.x), y: r1(to.y) }
  })
  // The aerialways, those with both ends in play, a station left off where a building stands by it.
  const lifts = extractLifts(osm, {
    inside: (x, y) => inPlay(x, y),
    built: builtNear(buildings.map((b) => b.outer)),
  })
  const districts = fitDistricts(osm, buildings)
  // What the map leaves out beyond the play area, in the built terrain's box: the trees keep off its
  // roads (as wide as the surveys map them), water, rail and buildings there as they do in play, and
  // the catchments burn its water, so a river the outline cuts drains on down it (catchment.ts).
  const beyond = {
    roads: extractRoads(osm, clipBeyond),
    water: extractWater(osm, dem.at, clipBeyond, openCulvert, inListed()),
    rail: extractRail(osm, clipBeyond),
    buildings: buildingsBeyond,
  }
  fitRoads(beyond.roads, survey.roadAreas, survey.mapped)
  // The culverts left out of the water, which the catchments burn all the same.
  const culverts = extractCulverts(osm, dem.at, openCulvert)
  lap("features")
  return {
    /** The uncarved terrain (the LiDAR DTM, or Cesena's GeoTIFF), without the source of its cells, and the grid sampled from it. */
    dem,
    uncarved,
    /** Each terrain source's share of the play area, km² (`sourceAreas`), where the DTM says. */
    terrainSources,
    rail,
    extra,
    allRail,
    roads,
    water,
    railReport: report,
    /** The roads moved off the track beside them (`moveOffTrack`). */
    offTrack,
    buildings,
    /** What the census of 2011 counted of each section's homes: Liguria's or Emilia-Romagna's (census.ts). */
    census: readCensus(join(root, censusPath(REGION))),
    barriers,
    pois,
    busStops: extractBusStops(osm),
    lifts,
    areas,
    /** Liguria's forest types, its edition of 2025's polygons and of 2010's (forest-types.ts). */
    forestTypes: { ed2025: tipi2025!, ed2010: tipi2010! },
    platforms,
    railCrossings: crossings.map((c) => c.rings),
    /** Where OSM's train routes end, and the ways they reach those stops along (`routeEnds`): the lines' termini in play. */
    routeEnds: ends,
    /** The ways each of OSM's train routes runs, in its running order (`trainRoutes`): the lines in play run them. */
    trainRoutes: routes,
    districts,
    /** The ground raised under the piers' decks and the breakwaters (shore.ts). */
    raised: shore.raised,
    /** Every sand and pebble area, the beaches' and the land cover's. */
    beaches: areas.flatMap((a) =>
      a.kind === "sand" || a.kind === "pebble" ? [{ rings: a.rings, sand: a.kind === "sand" }] : [],
    ),
    /** The sea's floor at a point (sea-floor.ts). */
    seaFloor: floor,
    /** How far (x, y) lies from the shore, m, or `cap` when farther (`CoastIndex.distance`). */
    shoreDistance: shoreline.distance,
    /** The roads, water, rail and buildings beyond the play area, for the trees, and its water for the catchments. */
    beyond,
    /** The culverts the water leaves out, for the catchments alone (`extractCulverts`). */
    culverts,
  }
}
