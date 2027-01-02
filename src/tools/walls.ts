// Collision walls: outlines of the blocked 4 m cells in the play area (steep ground, and apart the
// water's edge: the lines' beds and the lakes', river polygons' and the sea's cells; marching
// squares, simplified, <= 16 m pieces) plus building edges, barriers, the play area's outline and
// road-exit caps. Flat (ax, ay, bx, by) arrays.
import { fillPolygon } from "../sim/collide.ts"
import type { Area, Barrier } from "../sim/map/index.ts"
import {
  BORE_KERB,
  ENCLOSURE_HEIGHTS,
  HIDES_FROM,
  isBored,
  isDrivable,
  isWaterArea,
  UNDERPASS,
} from "../sim/map/kinds.ts"
import { WALL, type WallList } from "../sim/map/wall-list.ts"
import type { BoreWalls } from "./bore-walls.ts"
import { collect, release } from "./collect.ts"
import { exitCaps } from "./exit-caps.ts"
import type { BuildingF, RoadF, WaterF } from "./features.ts"
import { FloatList } from "./float-list.ts"
import { ringBox } from "./geometry.ts"
import { gridTiles } from "./grid-tiles.ts"
import { ARCH, houseArches, houseWalls, type Level, levelled } from "./house-walls.ts"
import { inPlay, OUTLINE } from "./play-area.ts"
import { segIndex } from "./spatial-index.ts"
import { anchorNode, type DmGrid, steepness, steepnessAt } from "./terrain.ts"
import {
  append,
  boundary,
  opened,
  pushOutline,
  pushPolyline,
  pushSplit,
  runs,
} from "./wall-pieces.ts"

/** The steepest ground (°) a walker climbs off a road: a steeper cell is a `walk` wall. */
export const WALK_SLOPE = 35
const DRIVE_SLOPE = 25
/** Wall simplification tolerance, m; road buffers below are widened by it so walls never reach w/2. */
const SLACK = 1.5

/**
 * The barriers that stop vehicles alone: a guard rail, which a walker steps over, and a breakwater's
 * or a groyne's outline (shore.ts), its rocks too steep to drive up and walkable.
 */
const DRIVE_ONLY: ReadonlySet<string> = new Set(["guard_rail", "breakwater"])

/** What the walls of barrier `b` say (`WALL`): whom they stop and, an enclosure's, what they are. */
const saidOf = ({ kind, height }: Barrier): number => {
  if (DRIVE_ONLY.has(kind)) return WALL.drive
  const both = WALL.walk | WALL.drive
  if (kind === "fence") return both | WALL.fence
  if (kind !== "wall" && kind !== "hedge") return both
  const low = (height ?? ENCLOSURE_HEIGHTS[kind]) < HIDES_FROM ? WALL.low : 0
  return both | low | (kind === "hedge" ? WALL.hedge : 0)
}

/**
 * Cliffs and walls with an opening wherever a road comes within w/2 of them, through a building's
 * passage too (left closed there, a hedge across 1221619186 ended the drive under a house). OSM
 * draws cliffs across the paths that climb through them and garden walls up to the road's
 * centreline; the way itself is open (a gap, a gate, steps cut in the rock). Original vertices are
 * kept; each opening ends at the last free sample. A guard rail runs along its road, often inside
 * its w/2 as OSM draws it, so it opens only where a drivable road's middle min(w/2, ARCH) reaches
 * it: a track OSM draws leaving its road past the rail's end, which stops 0.7 m short of the
 * track's centreline; so does a breakwater's outline, which a path onto it leaves walled for
 * vehicles. A city wall opens as a house does (`houseWalls`), only where the middle min(w/2, ARCH) of
 * a road, path or steps reaches it, a building passage's too: streets run along a town's walls with
 * the wall inside their w/2 (96 of the 107 m of 527211371 at Santo Stefano di Magra), and opened over w/2
 * those walls were gone. Bored tunnels open nothing here: a bore opens them only at its level, as `barrierWalls`
 * reads the ground they stand on (a bridge's parapets do open where the road runs on into one:
 * parapets.ts).
 */
export const openBarriers = (
  barriers: ReadonlyArray<Barrier>,
  roads: ReadonlyArray<RoadF>,
): Array<Barrier> => {
  const middle = (r: RoadF) => Math.min(r.w / 2, ARCH)
  /** The roads `holds` takes, each segment reaching `half` of it, indexed when a barrier first asks. */
  const index = (holds: (r: RoadF) => boolean, half: (r: RoadF) => number) => {
    let segs: ReturnType<typeof segIndex<null>> | undefined
    return () => {
      if (segs !== undefined) return segs
      segs = segIndex<null>()
      for (const r of roads) if (holds(r)) segs.addLine(r.pts, half(r), null)
      return segs
    }
  }
  const ways = index(
      (r) => !isBored(r),
      (r) => r.w / 2,
    ),
    lanes = index((r) => r.tunnel !== true && isDrivable(r.cls), middle),
    arches = index((r) => !isBored(r), middle)
  return barriers.flatMap((b) => {
    const open = (b.kind === "city_wall" ? arches : DRIVE_ONLY.has(b.kind) ? lanes : ways)()
    return opened([b], (x, y) => open.covers(x, y))
  })
}

/**
 * A road tunnel's bore as the barriers meet it: its road's index in the map's roads, the half-width
 * of its carriageway and of the middle a vehicle keeps to (min(w/2, ARCH), 0 on a way no vehicle
 * drives), m, and its clear height, m (its `maxheight`, else UNDERPASS).
 */
interface Bore {
  readonly road: number
  readonly half: number
  readonly lane: number
  readonly clear: number
}

/** The road tunnels' bores (no building passage) of `roads`, each segment reaching its carriageway and BORE_KERB either side, where its traffic goes. */
export const boresOf = (roads: ReadonlyArray<RoadF>) => {
  const bores = segIndex<Bore>()
  roads.forEach((r, road) => {
    if (isBored(r))
      bores.addLine(r.pts, r.w / 2 + BORE_KERB, {
        road,
        half: r.w / 2,
        lane: isDrivable(r.cls) ? Math.min(r.w / 2, ARCH) : 0,
        clear: r.maxheight ?? UNDERPASS,
      })
  })
  return bores
}

/**
 * Barrier `barrier`'s walls, flat (ax, ay, bx, by) in pieces of at most 16 m, and each one's level,
 * m a.s.l. (NaN for one that stands at every level), as the road tunnels' `bores` meet it: where a
 * bore passes at the level of the `terrain` the barrier stands on (under the bore's clear height over
 * its road, `level`), it opens the barrier as a road at grade does (`openBarriers`: a wall or a cliff
 * over its w/2, a guard rail or a breakwater over its middle min(w/2, ARCH) on a drivable way only);
 * where one passes the clear height or more under that terrain, the barrier within its carriageway
 * and BORE_KERB, where its traffic goes, takes the terrain's level along it (`levelled`), as a house's
 * walls over a bore deep under it do (`houseWalls`), so it stops anyone on the ground there and
 * nothing in the bore; the rest stands at every level. Walled at every level, the jersey barrier
 * 887066016 between the underpasses of Via Alcide De Gasperi and the container terminal's service
 * road at (−17097, −1238) stopped the traffic in the unclassified road's bore 1352409570 5.3 m
 * under it, and the concrete wall 887046364, drawn from 2.4 m inside that bore's north mouth on its
 * floor up the cutting, stood 0.95 m off its centreline. Opened over the bore's middle 1.2 m alone,
 * that wall's end stood 1.37 m off it, in the northbound lane; levelled along its whole 16 m piece
 * over the bore, the jersey barrier took the railway embankment's 18.1 m 10.6 m off the bore, over
 * the underpass roads at 16.0 and 16.3 m beside it.
 */
export const barrierWalls = (
  barrier: Barrier,
  bores: ReturnType<typeof boresOf>,
  level: Level,
  terrain: (x: number, y: number) => number,
): { readonly walls: Array<number>; readonly levels: Array<number> } => {
  const driveOnly = DRIVE_ONLY.has(barrier.kind)
  /** -1 where a bore on the barrier's level opens it at (x, y), 1 where one passes deep under it, else 0. */
  const classOf = (x: number, y: number): number => {
    let open = false,
      deep = false,
      ground = Number.NaN
    bores.within(x, y, ({ data }, d2) => {
      if (Number.isNaN(ground)) ground = terrain(x, y)
      const opens = driveOnly ? data.lane : data.half
      if (ground - level(data.road, x, y) >= data.clear) deep = true
      else if (d2 < opens * opens) open = true
    })
    return open ? -1 : deep ? 1 : 0
  }
  const walls: Array<number> = [],
    levels: Array<number> = []
  for (const { cls, pts } of runs(barrier.pts, classOf)) {
    const pieces: Array<number> = []
    pushPolyline(pieces, pts, false)
    for (let w = 0; w < pieces.length; w += 4) {
      const [ax, ay, bx, by] = [pieces[w]!, pieces[w + 1]!, pieces[w + 2]!, pieces[w + 3]!]
      for (const [px, py, qx, qy, z] of cls === 1
        ? levelled(ax, ay, bx, by, terrain)
        : [[ax, ay, bx, by, Number.NaN] as const]) {
        walls.push(px, py, qx, qy)
        levels.push(z)
      }
    }
  }
  return { walls, levels }
}

interface Walls {
  /**
   * Every wall the map stores: what stops anyone on foot (buildings, steep ground, barriers, bore
   * walls, the play area's outline), what stops a vehicle (those, slopes over 25°, guard rails,
   * breakwaters, parapets, bore walls and road-exit caps; water is no wall), one that stops both
   * once, and last the water's edge (the lines' beds, the lakes, river polygons and the sea), which
   * people and animals keep to by choice (none where a road crosses). A wall's level is a parapet's
   * deck's top, a bore wall's tunnel's floor, the ground's for a wall under a deck and for a house's
   * or a barrier's over a bore deep under it: it stops only a body whose ground stands within
   * ONE_LEVEL of it; NaN for every other wall, which stops anyone.
   */
  readonly list: WallList & { readonly flat: Float64Array }
  /** The water's edge for vehicles (open where a drivable road crosses): kept clear by traffic's dead ends and the spawns, never stored. */
  readonly driveShore: Float64Array
  readonly walkCells: number
  readonly shoreCells: number
  readonly driveCells: number
}

/** A grid cell's blocked kinds, a bit each: steep for walkers, water for walkers, steep for cars, water for cars. */
const WALK = 1,
  SHORE = 2,
  DRIVE = 4,
  DRIVE_SHORE = 8

/** Walls with a level: flat (ax, ay, bx, by) pieces and each one's level, m a.s.l. */
export interface Levelled {
  readonly walls: ReadonlyArray<number>
  readonly levels: ReadonlyArray<number>
}

/**
 * The grid's cells that block, and how many of each kind. In a function of its own: its indexes of the roads, the water and the
 * banks go when it returns, before the walls' list, where the cut's memory peaks.
 */
const blockCells = (
  g: DmGrid,
  roads: ReadonlyArray<RoadF>,
  water: ReadonlyArray<WaterF>,
  areas: ReadonlyArray<Area>,
) => {
  // The lakes' and river polygons' cells are water too: those whose centre each fills, as the
  // land cover paints them; and the sea's, but where the ground at a cell's centre stands over its
  // level: a breakwater or a pier's deck raised in it (shore.ts) is dry land.
  const pools = areas
    .filter((a) => isWaterArea(a.kind))
    .map((a) => ({
      rings: a.rings,
      box: ringBox(a.rings[0]!),
      dryOver: a.kind === "sea" ? a.level : undefined,
    }))
  const [ai, aj] = anchorNode(g)
  const wet = segIndex<null>(),
    banks = segIndex<null>()
  for (const w of water) {
    wet.addLine(w.pts, Math.max(w.w / 2, 2), null)
    // Carved banks of the larger streams are steep by construction and stay open: the way out of the water.
    if (w.w >= 4) banks.addLine(w.pts, w.bed + 2 * g.cell, null)
  }
  // So are a river polygon's, carved to its river's floor; a lake's bed only shelves, as does a
  // river polygon's whose river the map does not hold (still water).
  for (const a of areas)
    if (a.waters !== undefined)
      for (const ring of a.rings) banks.addLine([...ring, ring[0]!, ring[1]!], 2 * g.cell, null)
  // Road buffers are measured from cell centres; walls sit midway between centres (half a cell) and may
  // move SLACK when simplified, so pad the buffers by both to keep every wall at least w/2 from the centreline.
  const pad = g.cell / 2 + SLACK
  const near = segIndex<RoadF>()
  for (const r of roads) near.addLine(r.pts, Math.max(r.w / 2, 1.5) + 1.5 + pad, r) // tunnels too: they are short underpasses here
  const cw = g.cols - 1,
    ch = g.rows - 1
  // Each cell's blocked kinds, a bit each (WALK, SHORE, DRIVE, DRIVE_SHORE): a byte a cell for all
  // four, not one for each (on Lunigiana's grid with Bagnone's part a byte a cell is 73 MB, which
  // macOS's allocator keeps resident once freed, through the trees, the spawns and the cut).
  const blocked = new Uint8Array(cw * ch)
  let walkCells = 0,
    shoreCells = 0,
    driveCells = 0
  const walkSteep = steepnessAt(WALK_SLOPE, g.cell),
    driveSteep = steepnessAt(DRIVE_SLOPE, g.cell)
  // Tile by tile: a tile's cells, and the ring of cells around them that the majority filter reads.
  // The listed tiles alone: an unlisted one's cells lie outside the play area, where none is
  // blocked, and its nodes, which the ring and the slopes beside it read, are the edge's
  // (`extendEdges` in grid-tiles.ts).
  for (const { span } of gridTiles(g)) {
    const ci0 = span.i0,
      ci1 = span.i0 + span.cols - 1,
      cj0 = span.j0,
      cj1 = span.j0 + span.rows - 1
    const ri0 = Math.max(0, ci0 - 1),
      rj0 = Math.max(0, cj0 - 1),
      rw = Math.min(cw, ci1 + 1) - ri0,
      rh = Math.min(ch, cj1 + 1) - rj0
    // Steep cells, but the carved banks: 1 over WALK_SLOPE and 16 over DRIVE_SLOPE, so that a sum
    // over nine cells counts both.
    const raw = new Uint8Array(rw * rh)
    for (let j = rj0; j < rj0 + rh; j++)
      for (let i = ri0; i < ri0 + rw; i++) {
        const steep = steepness(g, i, j)
        if (
          steep > driveSteep &&
          !banks.covers(g.x0 + (i + 0.5) * g.cell, g.y0 + (j + 0.5) * g.cell)
        )
          raw[(j - rj0) * rw + i - ri0] = (steep > walkSteep ? 1 : 0) + 16
      }
    const inArea = new Uint8Array((ci1 - ci0) * (cj1 - cj0))
    /** The ground at the centre of the block's cell k, m: on the diagonal the terrain splits it along. */
    const centreZ = (k: number) => {
      const i = ci0 + (k % (ci1 - ci0)),
        j = cj0 + Math.floor(k / (ci1 - ci0))
      return (g.dm[j * g.cols + i]! / 10 + g.dm[(j + 1) * g.cols + i + 1]! / 10) / 2
    }
    for (const { rings, box, dryOver } of pools)
      if (
        box[2] >= g.x0 + ci0 * g.cell &&
        box[0] <= g.x0 + ci1 * g.cell &&
        box[3] >= g.y0 + cj0 * g.cell &&
        box[1] <= g.y0 + cj1 * g.cell
      )
        fillPolygon(
          rings,
          g.ax,
          g.ay,
          g.cell,
          { c0: ci0 - ai, r0: cj0 - aj, cols: ci1 - ci0, rows: cj1 - cj0 },
          (k) => {
            if (dryOver === undefined || centreZ(k) <= dryOver) inArea[k] = 1
          },
        )
    /** Per column of `raw`, the sum of the three rows round the row at hand. */
    const three = new Uint8Array(rw)
    for (let j = cj0; j < cj1; j++) {
      const south = (Math.max(0, j - 1) - rj0) * rw,
        row = (j - rj0) * rw,
        north = (Math.min(ch - 1, j + 1) - rj0) * rw
      for (let c = 0; c < rw; c++) three[c] = raw[south + c]! + raw[row + c]! + raw[north + c]!
      for (let i = ci0; i < ci1; i++) {
        // Majority-filtered (3x3, clamped to the grid) so the walls follow slopes, not single-cell bumps.
        const steep =
          three[Math.max(0, i - 1) - ri0]! + three[i - ri0]! + three[Math.min(cw - 1, i + 1) - ri0]!
        const steepWalk = (steep & 15) >= 5,
          steepDrive = steep >> 4 >= 5
        const k = j * cw + i,
          x = g.x0 + (i + 0.5) * g.cell,
          y = g.y0 + (j + 0.5) * g.cell
        const water = wet.covers(x, y) || inArea[(j - cj0) * (ci1 - ci0) + i - ci0] === 1
        // Outside the play area the outline walls stop everyone: its cells stay open.
        if ((!water && !steepDrive && !steepWalk) || !inPlay(x, y)) continue
        let walkRoad = false,
          driveRoad = false,
          driveCrossing = false
        near.within(x, y, (s, d2) => {
          const d = Math.sqrt(d2),
            r = s.data
          if (d < Math.max(r.w / 2, 1.5) + pad) walkRoad = true // every class is walkable; paths keep >= 1.5 m
          if (isDrivable(r.cls)) {
            if (d < r.w / 2 + 1.5 + pad) driveRoad = true
            if (d < r.w / 2 + pad) driveCrossing = true // bridge deck or ford
          }
        })
        const walkCell = !walkRoad && steepWalk,
          shoreCell = !walkRoad && water && !walkCell,
          driveCell = steepDrive && !driveRoad
        if (walkCell) walkCells++
        if (shoreCell) shoreCells++
        if (driveCell) driveCells++
        blocked[k] =
          (walkCell ? WALK : 0) |
          (shoreCell ? SHORE : 0) |
          (driveCell ? DRIVE : 0) |
          (water && !driveCrossing && !driveCell ? DRIVE_SHORE : 0)
      }
    }
  }
  return { blocked, walkCells, shoreCells, driveCells }
}

/**
 * The walls on grid `g` (`Walls`): the bridges' `parapets` (parapets.ts) stop vehicles, the
 * road tunnels' bore walls `bores` (bore-walls.ts) vehicles and, at their levels `onFoot`, people,
 * and the walls `under` the decks (deck-walls.ts), with those at the lifts and at the steps round
 * the decks' ends, come last but the water's edge.
 */
export const buildWalls = (
  g: DmGrid,
  roads: ReadonlyArray<RoadF>,
  water: ReadonlyArray<WaterF>,
  buildings: ReadonlyArray<BuildingF>,
  barriers: ReadonlyArray<Barrier>,
  areas: ReadonlyArray<Area>,
  parapets: Levelled,
  bores: BoreWalls,
  under: { readonly walk: Levelled; readonly drive: Levelled },
  heights: {
    /** Each building's floor, m a.s.l. (`floorsOf` in floors.ts). */
    readonly floors: ReadonlyArray<number>
    /** Road `road`'s level at its point nearest (x, y), m a.s.l. (`levelOn` in build-ground.ts). */
    readonly level: (road: number, x: number, y: number) => number
    /** The terrain's level at (x, y), m a.s.l. */
    readonly terrain: (x: number, y: number) => number
  },
): Walls => {
  const { blocked, walkCells, shoreCells, driveCells } = blockCells(g, roads, water, areas)
  collect()
  // Lists of chunks (`FloatList`): 30 million values as pushed arrays took 0.45 GB of heap, and
  // another 0.24 GB beside them while they were copied into the typed arrays the walls ship as.
  const flat = new FloatList(),
    driveShore = new FloatList()
  // The walls that have a level, by wall; and the flags of each run of walls pushed, by where it ends.
  const levelled = new Map<number, number>(),
    runsOf: Array<{ readonly end: number; readonly flags: number }> = []
  /** Flags the walls pushed since the last call. */
  const flag = (flags: number) => runsOf.push({ end: flat.length / 4, flags })
  /** Adds `walls` to the list, each with its level, as what `flags` say. */
  const stand = ({ walls, levels }: Levelled, flags: number) => {
    levels.forEach((z, w) => {
      if (!Number.isNaN(z)) levelled.set(flat.length / 4 + w, z)
    })
    append(flat, walls)
    flag(flags)
  }
  const both = WALL.walk | WALL.drive
  boundary(g, blocked, [flat], SLACK, WALK)
  flag(WALL.walk)
  boundary(g, blocked, [flat], SLACK, DRIVE)
  flag(WALL.drive)
  boundary(g, blocked, [driveShore], SLACK, DRIVE_SHORE)
  // Nothing more is added to the vehicles' water's edge: its list goes to its array now.
  const driveShoreWalls = driveShore.toFloat64Array()
  // The houses' walls, and the levels of those over a bore deep under them.
  const arches = houseArches(roads)
  buildings.forEach((b, i) =>
    stand(
      houseWalls(b, arches, heights.floors[i] ?? Number.NaN, heights.level, heights.terrain),
      both,
    ),
  )
  // The barriers' walls, and the levels of those over a bore deep under them.
  const over = boresOf(roads)
  for (const b of barriers) stand(barrierWalls(b, over, heights.level, heights.terrain), saidOf(b))
  stand(parapets, WALL.drive)
  stand(bores, WALL.drive)
  stand({ walls: bores.walls, levels: bores.onFoot }, WALL.walk)
  pushOutline([flat], OUTLINE)
  flag(both)
  // Road-block caps a few metres inside the outline where drivable roads leave the play area.
  for (const cap of exitCaps(roads)) pushSplit(flat, ...cap)
  flag(WALL.drive)
  stand(under.walk, WALL.walk)
  stand(under.drive, WALL.drive)
  // Last, so that every kind's broad phase answers the water's edge after its other walls.
  boundary(g, blocked, [flat], SLACK, SHORE)
  flag(WALL.shore)
  // The last trace read them, and the list with its flags and levels is where the cut's memory peaks.
  release(blocked)
  const flags = new Uint8Array(flat.length / 4),
    levels = new Float64Array(flags.length).fill(Number.NaN)
  let from = 0
  for (const run of runsOf) {
    flags.fill(run.flags, from, run.end)
    from = run.end
  }
  for (const [w, z] of levelled) levels[w] = z
  // The list's chunks go before anything else is made: they are what the collection frees.
  const list = { flat: flat.toFloat64Array(), flags, levels }
  collect()
  return { list, driveShore: driveShoreWalls, walkCells, shoreCells, driveCells }
}
