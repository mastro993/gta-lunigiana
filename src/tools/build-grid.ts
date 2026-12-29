// The terrain grid, built one listed 2 km tile at a time: each tile's window of nodes starts from
// the uncarved grid (`uncarvedGrid`, the LiDAR averaged round each node, sampled whole first, into a
// file, so the DTM can go before this pass), the lakes, river polygons and the sea are carved (water-areas.ts),
// the piers' decks and the breakwaters raised over them (shore.ts) and the beds under the water as
// first settled (none through a breakwater), the road and rail claims written in the build's order
// (never on the water), the river polygons (their gravel bars raised now) and the beds (outside the
// road cores and the breakwaters) carved again under the water kept below the decks, the terrain
// under each water sample read for the perched check, the grid rounded to 0.1 m and the rail bed
// levelled. Each of those writes a node from that node alone (its own value, position, owner and
// the vectors), so a window needs no halo, and a node two tiles share comes out the same in both:
// the pass checks it. The nodes the paths' approaches' claims reach are worked again without those
// claims, for the buildings' floors (`floors`). A tile of the bounds' box the region leaves off its
// list (an L's notch) is never worked: no terrain is read there. Once every tile is written, the
// terrain is brought under the at-grade roads' carriageways (carriageway-lid.ts), which reads a
// node's neighbours, and the ground under the decks is lowered (deck-ground.ts), where a deck
// stands clear of the ground reads the ground along it: both on the whole grid, across the tiles.
import { Worker } from "node:worker_threads"

import {
  type Carriageway,
  JOINT_REACH,
  carriagewayJoints,
  lidCarriageways,
} from "./carriageway-lid.ts"
import { landBits } from "./catchment.ts"
import { deckGround, loweredReport, type Slab, slabNodes } from "./deck-ground.ts"
import { type DoubleFile, doubleFile } from "./double-file.ts"
import type { Dem, SharedDem } from "./dtm.ts"
import type { WaterF } from "./features.ts"
import { crossings, type V } from "./geometry.ts"
import { type Claim, replayClaims } from "./grid-claims.ts"
import { cellTile, extendEdges, gridTiles } from "./grid-tiles.ts"
import type { Profile } from "./profile-fit.ts"
import { PATH_PASS, ROAD_RANKS } from "./profiles.ts"
import { programPath } from "./programs.ts"
import { BED_CLEAR, type BedLine, bedLimits, bedReport, railBed } from "./rail-bed.ts"
import { segIndex } from "./spatial-index.ts"
import {
  anchorNode,
  cellOf,
  decimetre,
  type DmGrid,
  gridLattice,
  sampleGrid,
  slotOf,
  type Grid,
  type Span,
  windowBuffer,
} from "./terrain.ts"
import {
  carveAreas,
  floorBeaches,
  lakeEdges,
  raiseAreas,
  seaNodes,
  waterNodes,
  type CarvedArea,
} from "./water-areas.ts"
import { carveAll } from "./water.ts"

/**
 * A tile window's first carving: the water areas (the sea to its floor: `carveAreas`), the beaches
 * lifted to the waterline (`floorBeaches`), the piers' decks and the breakwaters raised over them,
 * then the beds under the water as first settled, none through what was raised; the nodes raised,
 * by their index in `win.z`.
 */
export const firstCarving = (
  win: Grid,
  areas: ReadonlyArray<CarvedArea>,
  raised: Parameters<typeof raiseAreas>[1],
  water: ReadonlyArray<WaterF>,
  wp0: ReadonlyArray<Profile>,
  beaches: Parameters<typeof floorBeaches>[1] = [],
  shoreDistance: Parameters<typeof floorBeaches>[3] = () => Infinity,
): Uint8Array => {
  carveAreas(win, areas, water, wp0, false)
  floorBeaches(win, beaches, areas, shoreDistance)
  const rock = raiseAreas(win, raised)
  carveAll(win, water, wp0, (k) => rock[k] === 1)
  return rock
}

/** What the tile pass reads besides the uncarved grid. */
export interface GridInput {
  readonly water: ReadonlyArray<WaterF>
  /** The water's surfaces as first settled, and as kept under the decks (`capUnderDecks`). */
  readonly wp0: ReadonlyArray<Profile>
  readonly wp: ReadonlyArray<Profile>
  /** The lakes and river polygons, and the sea. */
  readonly areas: ReadonlyArray<CarvedArea>
  /** The ground raised under the piers' decks and the breakwaters (shore.ts), each with its box. */
  readonly raised: Parameters<typeof raiseAreas>[1]
  /** The beaches (shore.ts), each with its box: their ground stands at the waterline at least. */
  readonly beaches: Parameters<typeof floorBeaches>[1]
  /** The distance from the shore (src/tools/coast.ts), which `floorBeaches` reads. */
  readonly shoreDistance: Parameters<typeof floorBeaches>[3]
  /** The road and rail profiles' claims, in the order they were made. */
  readonly claims: ReadonlyArray<Claim>
  /** Those of them the paths' approaches made (path-approaches.ts), which the buildings' floors never read. */
  readonly approaches: ReadonlySet<Claim>
  /** The road bridges: each centreline, and how far either side of it its deck reaches, m. */
  readonly decks: ReadonlyArray<{ readonly pts: ReadonlyArray<V>; readonly half: number }>
  /** The road and rail bridges' slabs as shipped, which the ground is lowered under. */
  readonly slabs: ReadonlyArray<Slab>
  /** The at-grade rail as shipped (the run-outs' beyond the play area alone), and the level crossings' nodes. */
  readonly rail: ReadonlyArray<BedLine>
  readonly levels: ReadonlyArray<readonly [number, number]>
  /** The at-grade roads as shipped, but the paths and steps, which follow the terrain. */
  readonly carriageways: ReadonlyArray<Carriageway>
}

/**
 * The uncarved grid, held in a file rather than in memory (`uncarvedGrid`): the tile pass reads its
 * rows (`read`: the nodes from whole-grid node `n` on, row-major, a node no listed tile holds, an
 * L's notch, 0) and the catchments' process takes it whole (drain-land.ts).
 */
export type UncarvedGrid = DoubleFile

/** What a thread that samples the uncarved grid is given (sample-grid.ts): the terrain, the file's descriptor and its share of the tiles. */
export interface Sampling {
  readonly dem: SharedDem
  readonly fd: number
  readonly tiles: ReadonlyArray<Pick<ReturnType<typeof gridTiles>[number], "span">>
}

/**
 * Writes to `file` the window of nodes of each of `tiles` from `dem`, each node the mean of the
 * LiDAR round it (`Dem.grid`), row by row at the nodes' places in the whole grid.
 */
export const sampleTiles = (dem: Pick<Dem, "grid">, file: DoubleFile, tiles: Sampling["tiles"]) => {
  const { cols: across } = gridLattice(),
    buffer = windowBuffer()
  for (const { span } of tiles) {
    const { i0, j0, cols, rows } = span,
      win = dem.grid(span, buffer(cols * rows))
    for (let r = 0; r < rows; r++)
      file.write((j0 + r) * across + i0, win.z.subarray(r * cols, (r + 1) * cols))
  }
}

/** Threads that sample the uncarved grid: the profiles take the main one longer than these take the tiles. */
const SAMPLERS = 3

/**
 * The uncarved grid: each listed tile's window of nodes from the terrain `dem` shares (what a promise
 * under way is given, it holds: not the whole `Dem`, whose sources' codes are 222 MB of Lunigiana's), a node two tiles
 * share written alike by both; a node no listed tile holds (an L's notch) is 0, which the
 * catchments leave out. Written to a file, so the DTM goes before the grid is ever in memory (the
 * two stood side by side at the profiles' end), and the tile pass reads its windows from it. Threads
 * sample it from the DTM's shared memory while the sources are read and the lines profiled, which
 * leave the DTM as it is.
 */
export const uncarvedGrid = async (dem: SharedDem): Promise<UncarvedGrid> => {
  const file = doubleFile("uncarved"),
    tiles = gridTiles(gridLattice())
  const written = await Promise.all(
    Array.from(
      { length: SAMPLERS },
      (_, k) =>
        new Promise<Uint8Array>((resolve, reject) => {
          const share = tiles.filter((__, n) => n % SAMPLERS === k).map(({ span }) => ({ span })),
            workerData: Sampling = { dem, fd: file.fd, tiles: share }
          new Worker(programPath("sample-grid.ts"), { workerData, argv: process.argv.slice(2) })
            .on("message", resolve)
            .on("error", reject)
            .on(
              "exit",
              (code) => code !== 0 && reject(new Error(`sample-grid.ts ended with ${code}`)),
            )
        }),
    ),
  )
  for (const runs of written) file.mark(runs)
  return file
}

/** Whether the deck along `pts` crosses a line of the stream bands in `wet` (a sample every 2 m of it, the line within a band's radius). */
const spans = (wet: ReturnType<typeof segIndex<null>>, pts: ReadonlyArray<V>): boolean => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!,
      b = pts[i + 1]!,
      len = Math.hypot(b.x - a.x, b.y - a.y)
    for (let s = 0; s <= len; s += 2) {
      let crossed = false
      wet.within(a.x + ((b.x - a.x) * s) / len, a.y + ((b.y - a.y) * s) / len, (w) => {
        if (
          crossings(
            [a, b],
            [
              { x: w.ax, y: w.ay },
              { x: w.bx, y: w.by },
            ],
          ).length > 0
        )
          crossed = true
      })
      if (crossed) return true
    }
  }
  return false
}

/**
 * Whether the ground at (x, y) is the water's, which the roads' and the rail's claims never write: roads may claim river banks
 * but never the water itself: a wide stream's anywhere but at its culvert under at-grade track, and a narrow one's under a
 * road bridge's deck, between its ends, where no road stands on the ground (at grade it runs in the road's culvert; under the
 * rail the channel dips under the bed, channel.ts). An approach road's core reaches its full width past its end, under the bridge: at Pognana the SP41's filled a 2 m
 * stream's bed under its 12 m bridge to the deck, and the spate stood on it. But the ground a cell past the end of a deck that
 * spans a wide stream is the bank (`bankOf`): a deck shorter than its stream's band (the Gordana's 7 m, 4.5 m either side
 * of its line, under the track bridge 291684961 by Zeri, 8.5 m, one end 2 m off the line) stands on land at its ends,
 * where the approach's holds and cores write the deck's level, not the stream's.
 */
export const wetOf = (
  water: ReadonlyArray<Pick<WaterF, "w" | "pts">>,
  decks: GridInput["decks"],
  cell: number,
): ((x: number, y: number) => boolean) => {
  const wet = segIndex<null>(),
    narrow = segIndex<null>(),
    culverts = segIndex<null>(),
    under = segIndex<{ readonly first: boolean; readonly last: boolean }>()
  // Where at-grade track crosses a stream (they share a `culvert:` vertex), the rail bed holds the ground out to the corners of
  // the cells the track runs through: its half width and a cell's diagonal.
  for (const w of water) {
    if (w.w >= 4) wet.addLine(w.pts, w.w / 2 + 1, null)
    else narrow.addLine(w.pts, w.w / 2 + 1, null)
    for (const v of w.pts)
      if (v.id?.startsWith("culvert:") === true)
        culverts.add(v.x, v.y, v.x, v.y, 2 + cell * Math.SQRT2, null)
  }
  for (const { pts, half } of decks)
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]!,
        b = pts[i + 1]!
      under.add(a.x, a.y, b.x, b.y, half, { first: i === 0, last: i + 2 === pts.length })
    }
  // The ground past each end of a deck that spans a wide stream, a cell deep and a cell's half past the deck's edges: the
  // apron its approach's holds and cores write at the deck's level. Further along the channel the water keeps its bed.
  const banks = segIndex<{ readonly ux: number; readonly uy: number; readonly across: number }>()
  for (const { pts, half } of decks) {
    if (!spans(wet, pts)) continue
    for (const [end, next] of [
      [pts[0]!, pts[1]!],
      [pts.at(-1)!, pts.at(-2)!],
    ] as const) {
      const d = Math.hypot(end.x - next.x, end.y - next.y)
      if (d > 0)
        banks.add(end.x, end.y, end.x, end.y, half + cell, {
          ux: (end.x - next.x) / d,
          uy: (end.y - next.y) / d,
          across: half + cell / 2,
        })
    }
  }
  /** On the apron past a spanning deck's end. */
  const bankOf = (x: number, y: number) => {
    let hit = false
    banks.within(x, y, ({ ax, ay, data: { ux, uy, across } }) => {
      const along = (x - ax) * ux + (y - ay) * uy
      if (along >= 0 && along <= cell && Math.abs((y - ay) * ux - (x - ax) * uy) <= across)
        hit = true
    })
    return hit
  }
  /** Under a deck, not past either of its ends (a segment's t is clamped there). */
  const underDeck = (x: number, y: number) => {
    let hit = false
    under.within(x, y, (s, _, t) => {
      if ((t > 0 || !s.data.first) && (t < 1 || !s.data.last)) hit = true
    })
    return hit
  }
  return (x, y) =>
    !culverts.covers(x, y) &&
    ((wet.covers(x, y) && !bankOf(x, y)) || (narrow.covers(x, y) && underDeck(x, y)))
}

/** The nodes of the grid's lattice `g` within `r` m of any of `points`, by whole-grid index. */
const nodesNear = (
  g: Omit<Grid, "z" | "span">,
  points: ReadonlyArray<readonly [number, number]>,
  r: number,
): Set<number> => {
  const out = new Set<number>()
  for (const [x, y] of points)
    for (
      let j = Math.max(0, Math.ceil((y - r - g.y0) / g.cell));
      j <= Math.min(g.rows - 1, Math.floor((y + r - g.y0) / g.cell));
      j++
    )
      for (
        let i = Math.max(0, Math.ceil((x - r - g.x0) / g.cell));
        i <= Math.min(g.cols - 1, Math.floor((x + r - g.x0) / g.cell));
        i++
      )
        if (Math.hypot(g.x0 + i * g.cell - x, g.y0 + j * g.cell - y) <= r) out.add(j * g.cols + i)
  return out
}

/** A listed node (`tileByTile`'s `listed`): on land, or the sea's. */
const LAND = 1,
  SEA = 2

/**
 * The finished grid on `uncarved` (`uncarvedGrid`, which it leaves as it is), in the decimetres the
 * file ships (`DmGrid`: each tile's window is worked in metres, rounded to 0.1 m, then written to
 * it), the land the listed tiles hold (`land`, as bits: the nodes the tiles hold but the sea's,
 * carved to its floor, which are the catchments' outlets, as in `listedNodes` in grid-tiles.ts), the carved grid before its
 * rounding under every water sample (`perched[i][k]`, for `dropPerched`), and what the rail bed and
 * the ground under the decks moved. A node no listed tile holds (an L's notch) is, in the finished grid, the
 * listed node the game reads there (`extendEdges`), so the walls' slopes, the buildings' floors and
 * the water on the play area's inner edge read the edge extended, not a cliff down to 0 m.
 */
export const tileByTile = (
  uncarved: UncarvedGrid,
  {
    water,
    wp0,
    wp,
    areas,
    raised,
    beaches,
    shoreDistance,
    claims,
    approaches,
    decks,
    slabs,
    rail,
    levels,
    carriageways,
  }: GridInput,
) => {
  const lattice = gridLattice()
  const size = lattice.cols * lattice.rows
  const grid: DmGrid = { ...lattice, dm: new Int16Array(size) }
  // Which nodes are listed and which of them the sea's, in one byte a node, not an array each (73 MB
  // apiece on Lunigiana's grid with Bagnone's part).
  const listed = new Uint8Array(size)
  const isWet = wetOf(water, decks, lattice.cell)
  const limits = bedLimits(lattice, rail, levels)
  const moved = new Map<number, number>()
  // The nodes round the decks, and those of them a road's or the rail's core holds behind a deck's
  // ends: an approach keeps its level.
  const round = slabNodes(lattice, slabs),
    underDecks = new Set(round.map(([n]) => n)),
    cores = new Set<number>()
  // Each water sample is read in the tile whose own cells hold its cell.
  const tileOf = cellTile(lattice)
  const samples = new Map<string, Array<number>>()
  wp.forEach((p, i) => {
    for (let k = 0; k < p.x.length; k++) {
      const key = tileOf(p.x[k]!, p.y[k]!),
        list = samples.get(key)
      if (list === undefined) samples.set(key, [i, k])
      else list.push(i, k)
    }
  })
  const perched = wp.map((p) => new Float64Array(p.x.length))
  // The windows' nodes: one buffer for the tile's and one for a claim's box, which are held at once.
  const tileBuffer = windowBuffer(),
    boxBuffer = windowBuffer()
  /**
   * The window `span` of the grid carved and `written` claimed: the water areas, what is raised and
   * the beds first (`firstCarving`), the claims (never on the water), then the water areas and the
   * beds again under the water kept below the decks.
   */
  const carved = (
    span: Span,
    written: ReadonlyArray<Claim>,
    buffer: (n: number) => Float64Array,
  ) => {
    const { i0, j0, cols, rows } = span
    const win: Grid = { ...lattice, z: buffer(cols * rows), span }
    for (let r = 0; r < rows; r++)
      uncarved.read((j0 + r) * lattice.cols + i0, win.z.subarray(r * cols, (r + 1) * cols))
    const rock = firstCarving(win, areas, raised, water, wp0, beaches, shoreDistance)
    const protect = waterNodes(win, areas),
      owner = new Uint8Array(cols * rows).fill(255)
    for (let k = 0; k < protect.length; k++)
      if (protect[k] === 0)
        protect[k] = isWet(
          lattice.x0 + (i0 + (k % cols)) * lattice.cell,
          lattice.y0 + (j0 + Math.floor(k / cols)) * lattice.cell,
        )
          ? 1
          : 0
    replayClaims(win, written, owner, protect)
    carveAreas(win, areas, water, wp, true)
    carveAll(win, water, wp, (k) => owner[k] !== 255 || rock[k] === 1)
    return { win, owner, protect }
  }
  /** `win` rounded to 0.1 m and its rail bed levelled: what the bed moved, by node. */
  const finished = (win: Grid, owner: Uint8Array, protect: Uint8Array) => {
    for (let k = 0; k < win.z.length; k++) win.z[k] = Math.round(win.z[k]! * 10) / 10
    // A road's core (ROAD_RANKS) and a wide stream's bed keep their level; the rail's and the extra
    // tracks' cells and open ground may be raised. A path's or steps' approach cut under a deck (a
    // footway through the rail's embankment) keeps its level too, but not where the mesh under the
    // track reads it (`mesh`): that ground is the track's bed. The cell the track's at-grade stretch
    // clips at a deck's end reaches under the deck, and the stretch's own triangle may not.
    const { i0, j0, cols } = win.span ?? { i0: 0, j0: 0, cols: win.cols }
    const keep = (k: number, mesh: boolean) =>
      protect[k] === 1 ||
      ROAD_RANKS.has(owner[k]!) ||
      (!mesh &&
        owner[k] === PATH_PASS.rank &&
        underDecks.has((j0 + Math.floor(k / cols)) * lattice.cols + i0 + (k % cols)))
    return railBed(win, limits, keep)
  }
  // The nodes the approaches' claims reach, carved again without them: the buildings' floors read
  // the ground there as it stood before them (`floors`).
  const others = claims.filter((c) => !approaches.has(c)),
    boxes = [...approaches].map((c) => c.box)
  const floors = new Map<number, number>()
  // The lakes' edge nodes, at the level each holds (`lakeEdges`), by node.
  const lakeFloor = new Map<number, number>()
  for (const tile of gridTiles(lattice)) {
    const { i0, j0, cols, rows } = tile.span
    const { win, owner, protect } = carved(tile.span, claims, tileBuffer),
      wet = seaNodes(win, areas)
    for (const [k, level] of lakeEdges(win, areas))
      lakeFloor.set((j0 + Math.floor(k / cols)) * lattice.cols + i0 + (k % cols), level)
    const own = samples.get(tile.key) ?? []
    for (let m = 0; m < own.length; m += 2) {
      const p = wp[own[m]!]!,
        k = own[m + 1]!
      perched[own[m]!]![k] = sampleGrid(win, p.x[k]!, p.y[k]!)
    }
    for (const [n, dz] of finished(win, owner, protect)) moved.set(n, dz)
    // The nodes of the tile each approach's claim reaches, as they stand without them.
    for (const [x0, y0, x1, y1] of boxes) {
      const ia = Math.max(i0, Math.ceil((x0 - lattice.x0) / lattice.cell)),
        ja = Math.max(j0, Math.ceil((y0 - lattice.y0) / lattice.cell)),
        ib = Math.min(i0 + cols - 1, Math.floor((x1 - lattice.x0) / lattice.cell)),
        jb = Math.min(j0 + rows - 1, Math.floor((y1 - lattice.y0) / lattice.cell))
      if (ia > ib || ja > jb) continue
      const span = { i0: ia, j0: ja, cols: ib - ia + 1, rows: jb - ja + 1 },
        without = carved(span, others, boxBuffer)
      finished(without.win, without.owner, without.protect)
      for (let j = ja; j <= jb; j++)
        for (let i = ia; i <= ib; i++) {
          const z = without.win.z[(j - ja) * span.cols + i - ia]!
          if (!Object.is(z, win.z[(j - j0) * cols + i - i0])) floors.set(j * lattice.cols + i, z)
        }
    }
    for (const [n, abeam] of round) {
      const i = n % lattice.cols,
        j = (n - i) / lattice.cols
      if (
        !abeam &&
        i >= i0 &&
        j >= j0 &&
        i < i0 + cols &&
        j < j0 + rows &&
        owner[slotOf(win, i, j)] !== 255
      )
        cores.add(n)
    }
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const n = (j0 + r) * lattice.cols + i0 + c,
          dm = decimetre(win.z[r * cols + c]!, i0 + c, j0 + r)
        if (listed[n] !== 0 && grid.dm[n] !== dm)
          throw new Error(
            `grid node (${i0 + c}, ${j0 + r}) is ${grid.dm[n]! / 10} in one tile and ${dm / 10} in tile ${tile.key}`,
          )
        grid.dm[n] = dm
        listed[n] = wet[r * cols + c] === 1 ? SEA : LAND
      }
    samples.delete(tile.key)
  }
  // The carriageways and the ground under the decks, read as the game draws it: the notch's nodes
  // extend the edge. The carriageways leave the rail bed's floor (the track's cells, a run-out's
  // beyond the play area too), a lake's edge at its level, the ground round a level crossing, which
  // the road's level there decides, the ground round a joint, which the deck's end run, a mouth's
  // held cells and the approaches shape, and the notch.
  extendEdges(grid, grid.dm, listed)
  const bedFloor = new Map(limits.map(([n, , floor]) => [n, floor]))
  const crossing = nodesNear(lattice, levels, BED_CLEAR),
    joint = nodesNear(lattice, carriagewayJoints(carriageways), JOINT_REACH)
  const lidded = lidCarriageways(grid, carriageways, (n) =>
    listed[n] === 0 || crossing.has(n) || joint.has(n)
      ? Infinity
      : Math.max(bedFloor.get(n) ?? -Infinity, lakeFloor.get(n) ?? -Infinity),
  )
  const lowered = deckGround(grid, slabs, (n) => cores.has(n) || listed[n] === 0)
  if (lidded.length > 0 || lowered.length > 0) extendEdges(grid, grid.dm, listed)
  // A building's floor at a node the carriageways lowered reads it no higher than it ships: the
  // ground without the approaches' claims stood there before the pass brought it under a road.
  for (const [n] of lidded) {
    const z = floors.get(n)
    if (z !== undefined) floors.set(n, Math.min(z, grid.dm[n]! / 10))
  }
  // A water sample over a node the carriageways lowered reads the ground there as it ships now.
  const lid = new Set(lidded.map(([n]) => n)),
    [oi, oj] = anchorNode(lattice)
  wp.forEach((p, i) => {
    for (let k = 0; k < p.x.length; k++) {
      const fi = cellOf((p.x[k]! - lattice.ax) / lattice.cell, oi, lattice.cols),
        fj = cellOf((p.y[k]! - lattice.ay) / lattice.cell, oj, lattice.rows),
        n = fj * lattice.cols + fi
      if (
        lid.has(n) ||
        lid.has(n + 1) ||
        lid.has(n + lattice.cols) ||
        lid.has(n + lattice.cols + 1)
      )
        perched[i]![k] = Math.min(perched[i]![k]!, sampleGrid(grid, p.x[k]!, p.y[k]!))
    }
  })
  // A sample whose cell lies in an unlisted tile (one on the notch's west or south side, where the
  // play area cuts the water, reads the cell east or north of it) reads the finished grid there, as
  // the game does: on the side the notch's nodes weigh nothing, and past it they are the edge's.
  for (const own of samples.values())
    for (let m = 0; m < own.length; m += 2) {
      const p = wp[own[m]!]!,
        k = own[m + 1]!
      perched[own[m]!]![k] = sampleGrid(grid, p.x[k]!, p.y[k]!)
    }
  return {
    grid,
    /** The nodes the approaches' claims moved, by index, at their level without them: what the buildings' floors read there. */
    floors,
    land: landBits(listed),
    perched,
    bed: bedReport(moved),
    carriageways: loweredReport(lidded),
    decks: loweredReport(lowered),
  }
}
