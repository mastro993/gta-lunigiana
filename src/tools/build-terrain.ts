// The map build's terrain phase, in two steps. `profileTerrain`, the one that reads the DTM: the
// water's surfaces, the road and rail profiles (their claims on the grid recorded), the water kept
// under the decks and the lines on them; the profiles go out of scope when it
// returns, and the DTM when the function in build-cut.ts that holds it returns. `finishTerrain`: the
// grid built tile by tile (build-grid.ts), the paths on it, the perched water dropped, and the
// catchments on the uncarved grid, in a process beside the phases after it (drain-land.ts).
import { inRings } from "../sim/collide.ts"
import type { Area, Water } from "../sim/map/index.ts"
import { reachOf, TRACK } from "../sim/map/kinds.ts"
import { type GridInput, tileByTile, type UncarvedGrid } from "./build-grid.ts"
import { gridGround } from "./build-ground.ts"
import type { Sources } from "./build-sources.ts"
import { jointAt, withJoints } from "./carriageway-lid.ts"
import type { catchments, Inflow } from "./catchment.ts"
import { chainsOf, insideNodes, lifted, type Linear } from "./chains.ts"
import { railSlab, roadSlab } from "./deck-ground.ts"
import type { Dem } from "./dtm.ts"
import { flatLine, r1, r2, ringBox, type V } from "./geometry.ts"
import { boreEnds, footwaysNear } from "./grid-claims.ts"
import { OFF_MAP } from "./off-map.ts"
import { shippedLevel } from "./path-approaches.ts"
import { pathPass, waterTopOf } from "./path-pass.ts"
import { inPlay, onOutline } from "./play-area.ts"
import { resample } from "./profile-fit.ts"
import { EXTRA_RANK, makeProfiler, RAIL_PASS, ROAD_PASSES } from "./profiles.ts"
import { type Answer, aside, share } from "./programs.ts"
import { extraLevels, RAIL_TOL } from "./rail-bed.ts"
import { HEADING_SPAN, MAX_TURN } from "./rail-graph.ts"
import { railLevels } from "./rail-levels.ts"
import { continuations } from "./rail-runouts.ts"
import { railTwins, twinBounds } from "./rail-twins.ts"
import { REGION } from "./region.ts"
import { roadLevels } from "./road-levels.ts"
import { roadLinks, roadPasses } from "./road-passes.ts"
import { PIER_DECK } from "./shore.ts"
import { gridLattice } from "./terrain.ts"
import { inAreas, stillLevel, waterAreas, waterLevel } from "./water-areas.ts"
import { flowWidths, polygonWidth } from "./water-span.ts"
import {
  BRIDGE_CLEAR,
  capUnderDecks,
  crossedBy,
  dropPerched,
  trackNear,
  waterLine,
  waterProfiles,
  type Over,
} from "./water.ts"

/** The finished terrain and what is read from it. */
export type Terrain = ReturnType<typeof finishTerrain>

/** Everything of the terrain that reads the DTM: the profiles, the lines on them and the uncarved grid. */
export type Profiled = ReturnType<typeof profileTerrain>

/** The tile pass's input in a holder `finishTerrain` empties once the pass has read it (`takeTile`). */
const holder = (tile: GridInput): { tile: GridInput | undefined } => ({ tile })

/** The tile pass's input, which `held` no longer holds: the claims, slabs and rail bed it keeps go with the pass. */
const takeTile = (held: { tile: GridInput | undefined }): GridInput => {
  const { tile } = held
  held.tile = undefined
  return tile!
}

/** Whether a node lies beyond the play area, off its outline: where a run-out may write the grid. */
const beyond = (x: number, y: number) => !inPlay(x, y)

/**
 * Profiles the lines of `src` on `dem` (the uncarved DTM), whose grid is `uncarved`; `lap` marks the
 * end of each stage. What it returns holds no reference to `dem`, so the DTM can go before the tile
 * pass.
 */
export const profileTerrain = (
  src: Sources,
  dem: Dem,
  uncarved: UncarvedGrid,
  lap: (label: string) => void,
) => {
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
  // The roads a junction keeps within reach of the levels past it along (junction-reach.ts).
  const reach = roadLinks(roads)
  // Where each road and rail bridge's deck ends: a line meeting it there runs on under it.
  const bridgeEnds = new Set(
    [...roads, ...allRail].flatMap((l) =>
      l.bridge === true ? [l.pts[0]!.id, l.pts.at(-1)!.id].filter((id) => id !== undefined) : [],
    ),
  )
  const profiler = makeProfiler(
    ground,
    reach.links,
    bridgeEnds,
    boreEnds(roads, new Set(ROAD_PASSES.flatMap(({ classes }) => classes))),
    footwaysNear(roads),
  )
  const { profile, claim, claims, grown, nodeZ, zOf, denseOf, zAt } = profiler

  const { railRoad, levels, roadBounds, railBounds, roadLimits } = railLevels({
    allRail,
    roads,
    water,
    wp,
    ground,
    zAt,
  })
  // The rail goes first (its grade limit is the strictest; roads dip under it and meet it at level
  // crossings), then roads by class (road-passes.ts). Ranks decide grid cells: the main roads beat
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
  roadPasses({ roads, ground, reach, profiler, rail: { roadBounds, roadLimits }, overpasses })
  // The paths' and steps' bridges and tunnels and the piers, after every road, and the paths and
  // steps at grade leading from them (path-pass.ts).
  const levelAt = waterLevel(wet.carved, water, wp0)
  const { pierZ, approaches, falls } = pathPass({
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

  // What crosses the water at a level of its own: no tunnel, which passes under it, and no path at
  // grade, which follows the terrain.
  const over: Array<Over> = []
  for (const [l, w] of [
    ...roads.map((r) => [r, r.w] as const),
    ...allRail.map((r) => [r, 4] as const),
  ]) {
    if (l.tunnel === true || (!lifted(l) && !zOf.has(l))) continue
    const line = { pts: l.pts, z: zOf.get(l) ?? pierZ.get(l)!, w }
    // A pier's deck stands PIER_DECK over its water's level (`pierDeck`): capped a bridge's
    // BRIDGE_CLEAR under it, the water would fall 1.5 m under that level, and on downstream.
    over.push(
      l.bridge === true ? { ...line, clear: pierZ.has(l) ? PIER_DECK : BRIDGE_CLEAR } : line,
    )
  }
  const crossed = crossedBy(water, over)
  capUnderDecks(water, wp, crossed)
  lap("decks")

  /** Per-vertex elevation: the profile, a pier's deck, or `terrain` (paths and steps at grade). */
  const zLine = (l: Linear, terrain: (x: number, y: number) => number): Array<number> =>
    (zOf.get(l) ?? pierZ.get(l) ?? l.pts.map((v) => terrain(v.x, v.y))).map(r1)
  const roadOf = new Map<Linear, number>(roads.map((r, i) => [r, i]))
  /** The level crossings' nodes, which a road and the rail share, and so one level, the rail's. */
  const onRail = new Set<string | undefined>(levels.map(({ v }) => v.id!))
  /** Output polyline and z: profiled pieces carry their extra bend samples, and a road's z is to the centimetre (`r2`) but at a level crossing. */
  const lineOut = (l: Linear, terrain: (x: number, y: number) => number) => {
    const d = denseOf.get(l)
    return d === undefined
      ? { pts: flatLine(l.pts), z: zLine(l, terrain) }
      : {
          pts: flatLine(d.pts),
          z: d.z.map((z, k) => (roadOf.has(l) && !onRail.has(d.pts[k]!.id) ? r2(z) : r1(z))),
        }
  }
  // Every rail piece is profiled, so its line reads no terrain; nor does any bridge.
  const unread = (what: string) => () => {
    throw new Error(`${what} has no profile`)
  }
  const railLines = allRail.map((r) => ({ r, ...lineOut(r, unread(`rail ${r.id}`)) }))
  // Where an at-grade road goes on as a bridge or a tunnel: the lifted roads' ends.
  const joint = jointAt(roads.filter(lifted).map((r) => lineOut(r, unread(`road ${r.id}`)).pts))
  const pieceOf = new Map(allRail.map((r, i) => [r, i]))
  // The water beyond the play area runs on from where its outline cuts the play area's: burned,
  // never read. Unsettled: the running minimum would carry a notch's drawn-on edge downstream.
  const beyondWater = src.beyond.water.map((w) =>
    resample(w.pts, 2, (x, y) => ground(x, y) - w.depth / 2),
  )
  // The culverts the water leaves out are burned as well, in the play area and beyond it: the water
  // goes on through them (`extractCulverts`).
  const culvertWater = src.culverts.map((w) =>
    resample(w.pts, 2, (x, y) => ground(x, y) - w.depth / 2),
  )
  return {
    uncarved,
    /** The water's surfaces as first settled and as kept under the decks, which the catchments and the water lines read. */
    wp0,
    wp,
    /**
     * What the tile pass reads besides the uncarved grid (build-grid.ts), which only the tile pass
     * reads: `finishTerrain` takes it (`takeTile`), so what it holds (the claims, the slabs, the rail
     * bed) goes before the catchments.
     */
    held: holder({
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
      // The at-grade roads, the terrain kept off their carriageways; paths and steps follow it.
      carriageways: roads.flatMap((r) =>
        lifted(r) || r.cls === "path" || r.cls === "steps" || !(denseOf.has(r) || zOf.has(r))
          ? []
          : [withJoints({ ...lineOut(r, unread(`road ${r.id}`)), w: r.w }, joint)],
      ),
    }),
    crossed,
    still: stillLevel(wet.carved),
    // Each stream OFF_MAP brings in comes in down its water, in play or beyond it.
    inflows: OFF_MAP[REGION.id].map(({ name, at: [x, y], km2 }) => ({
      x,
      y,
      km2,
      along: [
        ...wp0.filter((_, i) => water[i]!.name === name),
        ...beyondWater.filter((_, i) => src.beyond.water[i]!.name === name),
      ],
    })),
    beyond: [...beyondWater, ...culvertWater],
    railLines,
    /** Each terminal's run-out by its point (`x,y` as shipped), walked away from it. */
    runOuts: new Map(runOuts.map((o) => [o.at, o.pieces])),
    /** Each road's line, but a path's on the ground (no profile, not lifted), which the finished grid's drawn mesh gives. */
    roadLines: roads.map((r) =>
      denseOf.has(r) || zOf.has(r) || lifted(r) ? lineOut(r, unread(`road ${r.id}`)) : undefined,
    ),
    /** The approaches' lines by road (path-approaches.ts), their z undefined where the finished grid's drawn mesh gives it. */
    approaches: approaches.lines,
    /** The least level over a bore of each node the approaches left on the ground there (`shippedLevel`). */
    leastAt: approaches.leastAt,
    /** The least level of each node near a bridge's end a path at grade leads off it by (`endFalls`). */
    falls,
    /** The level crossings: the road and rail piece sharing a vertex (with its index in the piece's output polyline). */
    levels: levels.map(({ rl, rd, v }) => ({
      road: roadOf.get(rd)!,
      piece: pieceOf.get(rl)!,
      v,
      vertex: (denseOf.get(rl)?.pts ?? rl.pts).findIndex((u) => u.id === v.id),
    })),
  }
}

/** What the catchments' process is given beside the uncarved grid's file: that file's lattice and written runs, and `catchments`' arguments. */
export interface Drainage {
  readonly lattice: ReturnType<typeof gridLattice>
  readonly written: Uint8Array
  readonly wp: Parameters<typeof catchments>[1]
  readonly streams: Parameters<typeof catchments>[2]
  readonly land: Uint32Array
  readonly inflows: ReadonlyArray<Inflow>
  readonly beyond: Parameters<typeof catchments>[5]
}

/** The river polygons round each piece of water, by its index, each with its width at a point. */
type Polygons = Map<
  number,
  Array<{ readonly rings: Area["rings"]; readonly width: (x: number, y: number) => number }>
>

/**
 * The water's lines as shipped on the profiles `wp`, with the catchments `draining` answers. In a
 * function of its own: until they end its promise holds what this is given, where one made in
 * `finishTerrain` held every value a closure there reads, the profiles and the perched samples too.
 */
const waterLines = async (
  water: Sources["water"],
  wp: Profiled["wp"],
  inPolygons: Polygons,
  nearTrack: ReturnType<typeof trackNear>,
  draining: Promise<Answer>,
): Promise<Array<Omit<Water, "floor">>> => {
  const drained = (await draining).value() as ReturnType<typeof catchments>
  return water.map((w, i): Omit<Water, "floor"> => {
    const polygons = inPolygons.get(i) ?? []
    const line = waterLine(
      w.pts,
      wp[i]!,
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
  })
}

/**
 * The terrain of `src` finished on `profiled` (`profileTerrain`): the grid built tile by tile, the
 * paths on it and the perched water dropped; `lap` marks the end of each stage. The catchments run
 * beside the phases after this one (drain-land.ts), so the water's lines, which carry them, come
 * with `water`'s promise.
 */
export const finishTerrain = (src: Sources, profiled: Profiled, lap: (label: string) => void) => {
  const { water, roads } = src
  const { uncarved, wp0, wp, crossed } = profiled
  const inPolygons: Polygons = new Map()
  for (const a of src.areas) {
    if (a.kind !== "river" || a.waters === undefined) continue
    const polygon = { rings: a.rings, width: polygonWidth(a.rings) }
    for (const i of a.waters) inPolygons.set(i, [...(inPolygons.get(i) ?? []), polygon])
  }
  const grid = tileByTile(uncarved, takeTile(profiled.held))
  const nearTrack = trackNear(
    profiled.railLines.map(({ r, pts }) => ({ pts, tunnel: r.tunnel === true })),
  )
  lap("grid")
  const drainage: Drainage = {
    lattice: gridLattice(),
    written: uncarved.written(),
    wp: wp0,
    streams: water.map(({ pts, w, name }) => ({ ids: pts.map((v) => v.id), w, name })),
    // The sea's nodes are outlets, as a notch's are: the rivers and the canals drain into it.
    land: grid.land,
    inflows: profiled.inflows,
    beyond: profiled.beyond,
  }
  const draining = aside("drain-land.ts", share(drainage), [], uncarved.fd)
  uncarved.close()
  dropPerched(water, wp, crossed, grid.perched, profiled.still)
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
      // At the point as shipped (`flatLine`), where the game reads the mesh under it, but no farther
      // under the ground than a path off a bridge's end falls.
      const onGrid = (v: V) =>
        r1(Math.max(onMesh(r1(v.x), r1(v.y)), profiled.falls.get(v.id ?? "") ?? -Infinity))
      const a = profiled.approaches.get(roads[i]!)
      if (a !== undefined)
        return {
          pts: flatLine(a.pts),
          z: a.pts.map((v, k) => r1(shippedLevel(a, k, onGrid(v), profiled.leastAt))),
        }
      return line ?? { pts: flatLine(roads[i]!.pts), z: roads[i]!.pts.map(onGrid) }
    }),
    bed: grid.bed,
    carriageways: grid.carriageways,
    decks: grid.decks,
    levels: profiled.levels,
    water: waterLines(water, wp, inPolygons, nearTrack, draining),
  }
}
