// The map build's terrain phase, in two steps. `profileTerrain`, the one that reads the DTM: the
// water's surfaces, the road and rail profiles (their claims on the grid recorded), the water kept
// under the decks, the lines on them and the uncarved grid; the profiles go out of scope when it
// returns, and the DTM when the function in build-map.ts that holds it returns. `finishTerrain`: the
// grid built tile by tile (build-grid.ts), the paths on it, the catchments on the uncarved grid and
// the perched water dropped.
import { inRings } from "../sim/collide.ts"
import type { Area, Water } from "../sim/map/index.ts"
import { reachOf, TRACK } from "../sim/map/kinds.ts"
import { tileByTile, uncarvedGrid } from "./build-grid.ts"
import { gridGround } from "./build-ground.ts"
import type { Sources } from "./build-sources.ts"
import { catchments } from "./catchment.ts"
import { chainsOf, insideNodes, lifted, type Linear, type Link } from "./chains.ts"
import { collect } from "./collect.ts"
import { railSlab, roadSlab } from "./deck-ground.ts"
import type { Dem } from "./dtm.ts"
import type { RoadF } from "./features.ts"
import {
  along,
  arcLengths,
  boxesMeet,
  crossings,
  endsUnder,
  flatLine,
  lineBox,
  r1,
  ringBox,
  type V,
} from "./geometry.ts"
import { boreEnds, footwaysNear } from "./grid-claims.ts"
import type { Limit } from "./junction-reach.ts"
import { pathPass, waterTopOf } from "./path-pass.ts"
import { inPlay, onOutline } from "./play-area.ts"
import { resample } from "./profile-fit.ts"
import { EXTRA_RANK, makeProfiler, RAIL_PASS, ROAD_PASSES } from "./profiles.ts"
import { extraLevels, RAIL_TOL } from "./rail-bed.ts"
import { HEADING_SPAN, MAX_TURN } from "./rail-graph.ts"
import { railLevels } from "./rail-levels.ts"
import { continuations } from "./rail-runouts.ts"
import { railTwins, twinBounds } from "./rail-twins.ts"
import { roadLevels } from "./road-levels.ts"
import { PIER_DECK } from "./shore.ts"
import { inAreas, stillLevel, waterAreas, waterLevel } from "./water-areas.ts"
import { flowWidths, polygonWidth } from "./water-span.ts"
import {
  BRIDGE_CLEAR,
  capUnderDecks,
  dropPerched,
  trackNear,
  waterLine,
  waterProfiles,
  type Crossed,
} from "./water.ts"

/**
 * Catchments beyond the map's grid that drain into it, km², each at the point on the grid's edge
 * (the box's, or a notch's: tiles no part lists) where its stream comes in (OSM's crossing): what a
 * D8 brings across the edge down the stream and the streams that join it before the play area, the
 * grid's own ground that leaves it across an edge and comes back included, as the map's catchments
 * drain that ground out and add none of it back (catchment.ts). A stream over 1 km² is listed.
 * Across the notch north of y 14000 beyond Bagnone's tiles (x −14000…−4000, issue #22) and the notch
 * east of x 6000 south of y 2000, on the MS 10 m DTM, every stream OSM maps that reaches the play
 * area so: the Fiume Magra 418.2, 120 m from OSM's crossing, with the Torrente Bagnone, which
 * leaves the play area at x −13500 and meets it in the notch at (−14849, 14198), so its 58.7 km²
 * leave the grid at x −14000 and come back with the Magra. The Fosso Carpineto 1.7: 1.0 at its
 * crossing and the Fosso dei Panni's 0.4 and rivulets' 0.3, which join it before the play area's
 * edge at x 5700. Comano's part (issue #23) fills the notch from x −4000 to 10000 up to y 24000, so
 * the Torrente Taverone's 55.2 at (−2435, 14000) and the Torrente Rosaro's 9.5 at (4879, 14000),
 * which came in across it, are the grid's own ground now and their entries are gone (an entry off
 * the grid's edge adds nothing, so a stale one would claim area the map's own ground holds). The part's new
 * edges, y 24000 for x −4000…10000 and x 10000 for y 14000…24000, bring in no stream over 1 km²:
 * 10 streams OSM maps cross them and all 10 flow out (the Torrente Liocca, the Rio dei Frasconi,
 * the Torrente Enza, the Torrente Cedra, the Andrella, the Secchia, the Torrente Biola, the Rio
 * Torbido, the Rio de Vinduri and an unnamed one: they run down the Po's side of the ridge, which
 * is Toscana's border), and a D8 on the ground of the tiles and of Emilia-Romagna's DTM 5x5 beyond
 * them (3 km north, 2.8 km east), the streams burned 10 m, brings at most 0.40 km² across them, at
 * (10005, 17565), against the 1 km² listed; the same D8 gathers the Taverone's 33.8 and the
 * Rosaro's 7.1 at their own crossings of y 14000, as the entries' 33.7 and 7.1. Everything else
 * that comes in leaves the grid again (the Fosso di Cuccarello winds across x −14000 at y
 * 22940…24068, the Fosso dei Bovi's 1.4 at x −19299 joins the Torrente Geriola, which goes back
 * across y 14000) or reaches the play area down rivulets under 1 km² (the Torrente Caprio's 0.8
 * across the box's north edge at y 26000, the most): all are left out. A D8 on the same DTM gives
 * the Magra 422.4 km² where it comes into the play area at y 13000 (Bagnone's seam), the
 * Rosaro 14.5 at y 13000, the Carpineto 2.3 at x 5700, the Taverone 86.7 at (−12205, 7165) and the
 * Magra 930.5 at y 3900, where it left the play area before Sarzana's part.
 * West of the west edge (x −23100, Sarzana's part, issue #20), on Liguria's DTM ed. 2023 averaged
 * from 5 to 10 m (the MS 10 m DTM over the Vara's 9.6–11.2 km² in Zeri), OSM's rivers and streams
 * burned 10 m into it, two D8s on grids 5 m apart agreeing to 0.1 km²: of the 566.4 km² that come in,
 * the Fiume Vara brings 547.6 at its crossing, 2–3 m from OSM's, and 552.4 with the 4.7 km² of the
 * box's own ground west of the divide above Calice al Cornoviglio, which leave the box across the
 * edge at y 6100–10700 and come back down the Vara (the Autorità di bacino del Magra's PGRA, 2016,
 * gives the Vara about 600 km² at the Magra; the D8 605.6). The Durasca brings 9.3, and a stream OSM
 * does not map, crossing at y −29 and joining it 1.5 km inside, 1.7, so the Durasca brings both;
 * its D8 crossing lies 204 m north of OSM's, where OSM's line leaves the valley floor (69 m on the
 * edge) for its south side (110 m). The Fosso di Cambertano brings 2.3 (its D8 crossing 45 m north of
 * OSM's, which climbs a 13 m hump) and the Gorda 1.1 (within 5 m). The Torrente Dorgia's 1.8,
 * across the edge at y −3396, never reach the play area (it runs down La Spezia's side to the
 * gulf), and the other 2.5 km² come down rivulets under 1 km² each (the Fosso dei Gatti's 0.8, which
 * leaves again across the north edge, the most): all are left out. Across the south edge (y −8500)
 * 3.7 km² come in, none down a stream over 1 km² that OSM maps (1.4 at x −17201 meets no OSM water
 * in its first 1.7 km, 1.0 at x −13647 meets the Magra 208 m inside, the Canale dei Sardi brings
 * 0.3), and across the tiles' south edge at y −8000 east of x −10000 0.6 km², 0.4 at most at a
 * point, every stream OSM maps there flowing out; all are left out.
 * The coast's part (issue #21) adds the grid's east edge, x −4000 for y −16000…−8000 (the tiles past
 * its rectangle at x −4600, none listed), and its west edge, x −16000 for y −16000…−10000, and
 * brings the Magra across the old south edge: the Overpass API (2026-12-09) maps 5 streams across
 * the east edge, one coming in, the Torrente Carrione at (−4000, −10596), which meets the sea at
 * (−5128, −12379), 1.07 km from the play area's outline at its nearest, where it crosses the edge:
 * it enters no play, as the Torrente Dorgia's, and the 3 unnamed streams and the Fosso di Valenza
 * flow out (y −8967, −9052, −9317 and −8512); and 5 across the west edge, all flowing out
 * (y −10164, −10335 and the tunnels at −10987, −11161, −11485). None brings a km² into play.
 */
export const OFF_MAP: ReadonlyArray<{
  readonly name: string
  readonly at: readonly [number, number]
  readonly km2: number
}> = [
  { name: "Fiume Magra", at: [-14776, 14000], km2: 418.2 },
  { name: "Fosso Carpineto", at: [6000, 1062], km2: 1.7 },
  { name: "Fiume Vara", at: [-23100, 4103], km2: 552.4 },
  { name: "Durasca", at: [-23100, -1360], km2: 11.0 },
  { name: "Fosso di Cambertano", at: [-23100, 3261], km2: 2.3 },
  { name: "Gorda", at: [-23100, 1430], km2: 1.1 },
]

/** The finished terrain and what is read from it. */
export type Terrain = ReturnType<typeof finishTerrain>

/** Everything of the terrain that reads the DTM: the profiles, the lines on them and the uncarved grid. */
export type Profiled = ReturnType<typeof profileTerrain>

/** The most times a road pass is fitted again in another order (`unmet`): the chains it makes wait may leave others short in turn. */
const MAX_REFITS = 3

/** Whether a node lies beyond the play area, off its outline: where a run-out may write the grid. */
const beyond = (x: number, y: number) => !inPlay(x, y)

/**
 * Profiles the lines of `src` on `dem` (the uncarved DTM) and samples the uncarved grid from it;
 * `lap` marks the end of each stage. What it returns holds no reference to `dem`, so the DTM can go
 * before the tile pass.
 */
export const profileTerrain = (src: Sources, dem: Dem, lap: (label: string) => void) => {
  const { rail, extra, allRail, roads, water } = src
  const ground = dem.at
  // ---- the vectors: water surfaces, road and rail profiles (their claims on the grid recorded),
  // the water kept under the decks; then the grid, one tile at a time ----
  // No water stands under the sea, and the rivers reaching it meet it at its level.
  const wp = waterProfiles(
    water,
    ground,
    inAreas(src.areas, (k) => k === "sea"),
  )
  // The water as first settled: the beds are carved under it and the catchments read along it.
  const wp0 = wp.map((p) => ({ ...p, z: Float64Array.from(p.z) }))
  // The lakes' levels and the river polygons' waterways, into the areas in their places (a
  // platform's area is its index there), and the sea on its floor.
  const wet = waterAreas(src.areas, water, wp0, dem, src.seaFloor)
  wet.areas.forEach((a, i) => (src.areas[i] = a))
  // Every road a pass profiles, at the steepest grade its fit draws: a junction keeps within reach
  // of the junctions set before along the roads not yet fitted, and of the rail's clearance over
  // them (`railUnder`, set once the rail's levels are; junction-reach.ts).
  const railUnder = new Map<Linear, Array<Limit>>()
  const links = ROAD_PASSES.flatMap(({ classes, grade, relax }) =>
    roads
      .filter((r) => (classes as ReadonlyArray<string>).includes(r.cls))
      .map((piece) => ({ piece, grade: relax * grade, limits: () => railUnder.get(piece) ?? [] })),
  )
  // Where each road and rail bridge's deck ends: a line meeting it there runs on under it.
  const bridgeEnds = new Set(
    [...roads, ...allRail].flatMap((l) =>
      l.bridge === true ? [l.pts[0]!.id, l.pts.at(-1)!.id].filter((id) => id !== undefined) : [],
    ),
  )
  const profiler = makeProfiler(
    ground,
    links,
    bridgeEnds,
    boreEnds(roads, new Set(ROAD_PASSES.flatMap(({ classes }) => classes))),
    footwaysNear(roads),
  )
  const { profile, claim, claims, grown, nodeZ, zOf, denseOf, zAt, save, restore } = profiler

  const { railRoad, levels, roadBounds, railBounds } = railLevels({
    allRail,
    roads,
    water,
    wp,
    ground,
    zAt,
  })
  const ofClass = (cls: ReadonlyArray<string>) => roads.filter((r) => cls.includes(r.cls))
  // The rail goes first (its grade limit is the strictest; roads dip under it and meet it at level
  // crossings), then roads by class (ROAD_PASSES). Ranks decide grid cells: the main roads beat
  // the rail, and the rail beats the rest.
  // A track runs on through its switches as one chain, the way a train runs on (rail-graph.ts); only
  // the track that diverges ends there. A switch in a tunnel or on a bridge is no portal or
  // abutment: its chains run on at their level. A track beside one fitted before it keeps to its
  // level (rail-twins.ts).
  const inside = insideNodes(rail),
    twins = railTwins(rail)
  for (const ch of grown(chainsOf(rail, { turn: MAX_TURN, span: HEADING_SPAN })))
    profile(ch, { w: 4, ...RAIL_PASS, tol: RAIL_TOL, inside: (id) => inside.has(id) }, [
      ...railBounds(ch),
      ...twinBounds(twins, ch, (l) => denseOf.get(l)),
    ])
  // The tracks only the CTR has lie level with the line; a road crossing one is pinned to it there.
  const extraZ = extraLevels(
    extra,
    rail.map((piece) => ({ piece, dense: denseOf.get(piece)! })),
    nodeZ,
  )
  for (const [piece, { z, dense }] of extraZ) {
    zOf.set(piece, z)
    denseOf.set(piece, dense)
  }
  // Each terminal's track on beyond the play area (rail-runouts.ts), profiled as the rail is from
  // the terminal's level as shipped; it writes the grid beyond the play area alone, which keeps what
  // its own lines wrote.
  const runOuts = continuations(allRail, src.beyond.rail, (x, y) => onOutline(x, y)).map(
    ({ piece, end, chain }) => {
      const z = zOf.get(allRail[piece]!)!
      profile(
        chain.map((item) => ({ item, rev: false })),
        {
          w: 4,
          ...RAIL_PASS,
          tol: RAIL_TOL,
          start: r1(end === 0 ? z[0]! : z.at(-1)!),
          writes: beyond,
        },
      )
      const at = chain[0]!.pts[0]!
      return {
        at: `${r1(at.x)},${r1(at.y)}`,
        pieces: chain.map((item) => {
          const d = denseOf.get(item)!
          return {
            pts: flatLine(d.pts),
            z: d.z.map(r1),
            ...(item.bridge ? { bridge: true as const } : {}),
            ...(item.tunnel ? { tunnel: true as const } : {}),
          }
        }),
      }
    },
  )
  // A road crossing another on two levels keeps the clearance under it (road-levels.ts).
  const overpasses = roadLevels({ roads, ground, fitted: (l) => zOf.has(l), zAt })
  for (const { rl, rd, c, clear } of railRoad)
    railUnder.set(rd, [
      ...(railUnder.get(rd) ?? []),
      { s: c.sb, z: zAt(rl, c.sa) - clear, kind: "max" },
    ])
  for (const { classes, rank, grade, half, relax } of ROAD_PASSES) {
    const chains = chainsOf(ofClass(classes)),
      before = save()
    // The longest chain first (`grown`); where that leaves a bridge short over a road fitted after
    // it (`unmet`), the pass is fitted again from where it began, the bridges rising over that road.
    for (let round = 0; ; round++) {
      const order = new Map<ReadonlyArray<Link<RoadF>>, number>()
      for (const ch of grown(chains)) {
        order.set(ch, order.size)
        profile(ch, { w: (r) => r.w, rank, grade, half, relax, mouths: true, reach: true }, [
          ...roadBounds(ch),
          ...overpasses.bounds(ch),
        ])
      }
      const short = overpasses.unmet(chains, (ch) => order.get(ch)!)
      if (short.length === 0 || round === MAX_REFITS) break
      for (const ch of short) overpasses.rise(ch)
      restore(before)
    }
  }
  // The paths' and steps' bridges and tunnels and the piers, after every road, and the paths and
  // steps at grade leading from them (path-pass.ts).
  const levelAt = waterLevel(wet.carved, water, wp0)
  const { pierZ, approaches } = pathPass({
    roads,
    ground,
    bridgeEnds,
    profiler,
    zAt,
    rail: { railRoad, roadBounds },
    overpasses,
    levelAt,
    waterTop: waterTopOf(water, wp0, levelAt),
  })
  // The extra tracks take only the cells no road took.
  for (const [piece, { profile: p }] of extraZ)
    if (piece.bridge !== true) claim(p, 4, EXTRA_RANK, () => false)
  lap("roads")

  /** A deck's z at its vertices or dense samples: its profile, or a pier's. */
  const deckZ = (l: Linear) => zOf.get(l) ?? pierZ.get(l)!
  const crossed: Array<Crossed> = []
  const waterBox = water.map((w) => lineBox(w.pts))
  for (const [l, lw] of [
    ...roads.map((r) => [r, r.w] as const),
    ...allRail.map((r) => [r, 4] as const),
  ]) {
    if (l.tunnel === true || (!lifted(l) && !zOf.has(l))) continue // tunnels pass under; paths follow the terrain
    const z = deckZ(l),
      s = arcLengths(l.pts),
      box = lineBox(l.pts)
    water.forEach((w, wi) => {
      // How far from a deck's centreline a water's end lies under it: the deck's half-width and the
      // water's bed's reach.
      const under = l.bridge === true ? lw / 2 + reachOf(w) : 0
      const [x0, y0, x1, y1] = box
      if (!boxesMeet(waterBox[wi]!, [x0 - under, y0 - under, x1 + under, y1 + under])) return
      const met = crossings(w.pts, l.pts)
      // A water ending under a deck keeps its clearance there too: where the build drops the culvert
      // OSM maps on under it (features.ts), the ditch 864556128 by Piano di Vezzano started
      // 2.7 m off the centreline of Via Pratolino's bridge (878660856), 0.65 m under its deck, and
      // a spate stood on its verge.
      if (under > 0)
        for (const e of endsUnder(w.pts, l.pts, under))
          if (!met.some((c) => Math.abs(c.sa - e.sa) <= lw / 2 + 2)) met.push(e)
      for (const c of met)
        crossed.push({
          water: wi,
          at: c.sa,
          half: lw / 2 + (l.bridge === true ? 2 : 1),
          deck: along(s, z, c.sb),
          // A pier's deck stands PIER_DECK over its water's level (`pierDeck`): capped a bridge's
          // BRIDGE_CLEAR under it, the water would fall 1.5 m under that level, and on downstream.
          ...(l.bridge === true ? { clear: pierZ.has(l) ? PIER_DECK : BRIDGE_CLEAR } : {}),
        })
    })
  }
  capUnderDecks(water, wp, crossed)
  lap("decks")

  /** Per-vertex elevation: the profile, a pier's deck, or `terrain` (paths and steps at grade). */
  const zLine = (l: Linear, terrain: (x: number, y: number) => number): Array<number> =>
    (zOf.get(l) ?? pierZ.get(l) ?? l.pts.map((v) => terrain(v.x, v.y))).map(r1)
  /** Output polyline and z: profiled pieces carry their extra bend samples. */
  const lineOut = (l: Linear, terrain: (x: number, y: number) => number) => {
    const d = denseOf.get(l)
    return d === undefined
      ? { pts: flatLine(l.pts), z: zLine(l, terrain) }
      : { pts: flatLine(d.pts), z: d.z.map(r1) }
  }
  // Every rail piece is profiled, so its line reads no terrain; nor does any bridge.
  const unread = (what: string) => () => {
    throw new Error(`${what} has no profile`)
  }
  const railLines = allRail.map((r) => ({ r, ...lineOut(r, unread(`rail ${r.id}`)) }))
  const pieceOf = new Map(allRail.map((r, i) => [r, i])),
    roadOf = new Map(roads.map((r, i) => [r, i]))
  const uncarved = uncarvedGrid(dem)
  // The water beyond the play area runs on from where its outline cuts the play area's: burned,
  // never read. Unsettled: the running minimum would carry a notch's drawn-on edge downstream.
  const beyondWater = src.beyond.water.map((w) =>
    resample(w.pts, 2, (x, y) => ground(x, y) - w.depth / 2),
  )
  return {
    uncarved,
    /** What the tile pass reads besides the uncarved grid (build-grid.ts). */
    input: {
      water,
      wp0,
      wp,
      areas: wet.carved,
      raised: src.raised.map((r) => ({ ...r, box: ringBox(r.rings[0]!) })),
      beaches: src.beaches.map((b) => ({ ...b, box: ringBox(b.rings[0]!) })),
      shoreDistance: src.shoreDistance,
      claims,
      approaches: new Set([...approaches.claims, ...approaches.mouths]),
      // Under a deck: its carriageway and a metre either side.
      decks: roads.filter((r) => r.bridge === true).map((r) => ({ pts: r.pts, half: r.w / 2 + 1 })),
      // The ground under every deck's slab, as shipped.
      slabs: [
        ...roads
          .filter((r) => r.bridge === true)
          .map((r) => roadSlab(r, lineOut(r, unread(`bridge ${r.id}`)))),
        ...railLines.filter(({ r }) => r.bridge === true).map(railSlab),
      ],
      // The rail bed: no terrain over an at-grade rail centreline, except at the level crossings; a
      // run-out's beyond the play area.
      rail: [
        ...railLines.filter(({ r }) => !lifted(r)),
        ...runOuts.flatMap((o) =>
          o.pieces.flatMap((p) =>
            p.bridge || p.tunnel ? [] : [{ pts: p.pts, z: p.z, writes: beyond }],
          ),
        ),
      ],
      levels: levels.map(({ v }) => [v.x, v.y] as const),
    },
    crossed,
    still: stillLevel(wet.carved),
    // Each stream OFF_MAP brings in comes in down its water, in play or beyond it.
    inflows: OFF_MAP.map(({ name, at: [x, y], km2 }) => ({
      x,
      y,
      km2,
      along: [
        ...wp0.filter((_, i) => water[i]!.name === name),
        ...beyondWater.filter((_, i) => src.beyond.water[i]!.name === name),
      ],
    })),
    beyond: beyondWater,
    railLines,
    /** Each terminal's run-out by its point (`x,y` as shipped), walked away from it. */
    runOuts: new Map(runOuts.map((o) => [o.at, o.pieces])),
    /** Each road's line, but a path's on the ground (no profile, not lifted), which the finished grid's drawn mesh gives. */
    roadLines: roads.map((r) =>
      denseOf.has(r) || zOf.has(r) || lifted(r) ? lineOut(r, unread(`road ${r.id}`)) : undefined,
    ),
    /** The approaches' lines by road (path-approaches.ts), their z undefined where the finished grid's drawn mesh gives it. */
    approaches: approaches.lines,
    /** The level crossings: the road and rail piece sharing a vertex (with its index in the piece's output polyline). */
    levels: levels.map(({ rl, rd, v }) => ({
      road: roadOf.get(rd)!,
      piece: pieceOf.get(rl)!,
      v,
      vertex: (denseOf.get(rl)?.pts ?? rl.pts).findIndex((u) => u.id === v.id),
    })),
  }
}

/**
 * The terrain of `src` finished on `profiled` (`profileTerrain`): the grid built tile by tile, the
 * paths on it, the catchments on the uncarved grid (which they overwrite) and the perched water
 * dropped; `lap` marks the end of each stage.
 */
export const finishTerrain = (src: Sources, profiled: Profiled, lap: (label: string) => void) => {
  const { water, roads } = src
  const { uncarved, input, crossed } = profiled
  // Each river polygon's width where its waterways run in it (`flowWidths`), by waterway.
  const inPolygons = new Map<
    number,
    Array<{ rings: Area["rings"]; width: (x: number, y: number) => number }>
  >()
  for (const a of src.areas) {
    if (a.kind !== "river" || a.waters === undefined) continue
    const polygon = { rings: a.rings, width: polygonWidth(a.rings) }
    for (const i of a.waters) inPolygons.set(i, [...(inPolygons.get(i) ?? []), polygon])
  }
  const grid = tileByTile(uncarved, input)
  const nearTrack = trackNear(
    profiled.railLines.map(({ r, pts }) => ({ pts, tunnel: r.tunnel === true })),
  )
  lap("grid")
  collect() // the tile pass's windows and scratch, before the catchments' arrays
  const drained = catchments(
    uncarved,
    input.wp0,
    water.map((w) => w.pts.map((v) => v.id)),
    // The sea's nodes are outlets, as a notch's are: the rivers and the canals drain into it.
    grid.listed,
    profiled.inflows,
    profiled.beyond,
  )
  dropPerched(water, input.wp, crossed, grid.perched, profiled.still)
  lap("water")
  // A path or steps at grade follows the terrain as the game draws it, each cell split along its
  // south-west to north-east diagonal (`terrainZ`): read bilinearly, a vertex in a cell with a node
  // far off the others took that node's share where the drawn mesh does not, and the footways
  // beside Sarzana's service tunnel 376037643, whose mouths' hold sinks a corner of their cells to
  // the bore's floor, lay 0.92 and 0.96 m under the mesh there and climbed 1.2 m in a metre out of it.
  const { terrainZ: onMesh } = gridGround(grid.grid)
  return {
    grid: grid.grid,
    floors: grid.floors,
    railLines: profiled.railLines,
    runOuts: profiled.runOuts,
    roadLines: profiled.roadLines.map((line, i) => {
      // At the point as shipped (`flatLine`), where the game reads the mesh under it.
      const onGrid = (v: V) => r1(onMesh(r1(v.x), r1(v.y)))
      const a = profiled.approaches.get(roads[i]!)
      if (a !== undefined)
        return { pts: flatLine(a.pts), z: a.pts.map((v, k) => r1(a.z[k] ?? onGrid(v))) }
      return line ?? { pts: flatLine(roads[i]!.pts), z: roads[i]!.pts.map(onGrid) }
    }),
    bed: grid.bed,
    decks: grid.decks,
    levels: profiled.levels,
    water: water.map((w, i): Omit<Water, "floor"> => {
      const polygons = inPolygons.get(i) ?? []
      const line = waterLine(
        w.pts,
        input.wp[i]!,
        drained[i],
        (x, y) => nearTrack(x, y, TRACK + reachOf(w)),
        (x, y) => polygons.some((p) => inRings(p.rings, x, y)),
      )
      const pts = flatLine(line.pts),
        span = flowWidths(pts, w.w, polygons)
      return {
        id: w.id,
        kind: w.kind,
        ...(w.name === undefined ? {} : { name: w.name }),
        w: w.w,
        bed: w.bed,
        depth: w.depth,
        pts,
        z: line.z.map(r1),
        area: line.keep.map((k) => Math.round(drained[i]![k]! * 100) / 100),
        ...(span === undefined ? {} : { span }),
      }
    }),
  }
}
