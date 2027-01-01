/**
 * Street lamps: wall-mounted lanterns on the houses along village streets. OSM has no lamp data
 * (two `street_lamp` nodes in the raw OSM), so they are placed here, deterministically from the
 * map's roads, squares and buildings (the build runs `bakeLamps` over the whole map's and each tile file
 * keeps the lamps that stand in it, with their indices in the whole list: `TileData.lamps`): along primary,
 * secondary, tertiary, unclassified, residential and service roads, paths and steps (`LIT`), then round the
 * pedestrian squares OSM names (`squaresOf`), every ≈ 28 m where a house wall fronts the road within 6 m of the
 * carriageway (the road point lies square in front of it), or a square within 10 m of its edge. By a road at
 * least four buildings stand within 40 m (a village, not a lone farmhouse), ten by a path or steps (a historic
 * centre's pedestrian streets, which the map holds as paths, not a footpath by a hamlet); a square needs none. Each lantern hangs
 * 0.6 m out from the wall, its bracket 4.5 m up, between two columns of openings, in the open (not inside a
 * neighbour's house). A lamp is drawn into its chunk like any static piece: bracket, cap, body and
 * foot solid, the glass in the glow layer (lit at night, not drawn by day, when the dark body inside
 * it shows). `lampsIn` finds those of the tiles in memory for the night lights.
 *
 * @module render/sky/lamps
 */
import { pointInRing } from "../../sim/collide.ts"
import {
  ANCHOR,
  type Area,
  type Building,
  byTile,
  type Lamp,
  type Road,
  roadClassOf,
  type RoadClass,
} from "../../sim/map/index.ts"
import { cellGrid, queryCells } from "../../sim/map/lattice.ts"
import { derived, residentTile, type Tile, tilesOver } from "../../sim/map/tiles.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { columnsOf, eaveOf } from "../buildings/facades.ts"
import type { Piece, Sink } from "../geometry.ts"
import { groundY, terrainY, yOf, zOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { block } from "../ribbons.ts"
import { platformLamps } from "../stations.ts"

/** A street lamp: where its lantern hangs, which way it faces and what holds it. */
export interface StreetLamp {
  /** The lantern's centre, map metres. */
  readonly x: number
  readonly y: number
  /** The lantern's centre, render y. */
  readonly h: number
  /** Unit direction from what holds it out to the lantern (a wall's toward the street, a pole's toward the track), map frame. */
  readonly nx: number
  readonly ny: number
  /** A lantern on a house wall's bracket, or on a platform pole's (render/stations) the same `ARM` out from its top. */
  readonly kind: "wall" | "pole"
}

/**
 * Road classes lit where houses line them, each with the turn its lamps are placed in: the main
 * roads through the villages as one (primary, secondary, tertiary), then the narrower ones, then
 * the streets only walked. No motorway or trunk road runs between houses.
 */
export const LIT: Readonly<Partial<Record<RoadClass, number>>> = {
  primary: 0,
  secondary: 0,
  tertiary: 0,
  unclassified: 1,
  residential: 2,
  service: 3,
  path: 4,
  steps: 4,
}
/** The classes only walked: lit where they run between the houses of a borgo or a town, not where a footpath passes a hamlet. */
const WALKED: ReadonlySet<string> = new Set<RoadClass>(["path", "steps"])
/** Metres between the points tried along a road. */
const STEP = 3
/** Metres along a road between its lamps. */
const SPACING = 28
/** No two lamps closer than this, m (junctions, roads side by side). */
const GAP = 18
/** Farthest a holding wall stands from the carriageway's edge, m; nearest is 0.3 m inside it (a house on the kerb). */
const REACH = { out: 6, in: 0.3 } as const
/**
 * Farthest a holding wall stands from a square's edge, m: OSM draws a square's paving up to the
 * footways round it, and the fronts of Sarzana's Piazza Matteotti stand up to 6.7 m past it.
 */
export const SQUARE_REACH = 10
/** A village: at least this many buildings within this radius (m) of the lamp, and a borgo, where walked streets are lit. */
const VILLAGE = { radius: 40, buildings: 4, borgo: 10 } as const
/** Bracket height over the ground outside the wall, m; a lower house takes it 0.4 m under its eaves, down to 3 m. */
const MOUNT = { height: 4.5, lowest: 3, eaves: 0.4 } as const
/** How far the lantern's centre stands out from the wall or the pole, m, and hangs under the bracket. */
const ARM = 0.6
const HANG = 0.3
/** How far over the lantern's centre its bracket reaches, m. */
export const BRACKET_TOP = HANG + 0.12
/** Room kept from a wall's corners, m. */
const CORNER = 0.4
/** Wall a lantern's cap takes either side of its middle, and a hand's breadth more, m. */
const CAP = 0.25

/** Wall a lantern keeps from an opening and a corner where a bare stretch is long enough, m. */
const AWAY = 1

/**
 * Where along edge `edge` of `b`, a wall `len` m long, nearest `s`, a lantern may hang: on a stretch
 * bare of openings, in the middle of a short one, between two windows, and AWAY from the ends of a
 * long one; undefined where the openings leave it no room.
 */
const between = (b: Building, edge: number, len: number, s: number): number | undefined => {
  let from = CORNER,
    best: number | undefined
  const stretch = (to: number) => {
    if (to < from) return
    const keep = Math.min(AWAY, (to - from) / 2),
      at = Math.min(to - keep, Math.max(from + keep, s))
    if (best === undefined || Math.abs(at - s) < Math.abs(best - s)) best = at
  }
  for (const c of columnsOf(b, edge, len)) {
    stretch(c.s - c.half - CAP)
    from = Math.max(from, c.s + c.half + CAP)
  }
  stretch(len - CORNER)
  return best
}

/** Whether at least `buildings` buildings have their box centre within VILLAGE.radius of (x, y). */
const amongHouses = (x: number, y: number, buildings: number): boolean => {
  let n = 0
  const r = VILLAGE.radius
  buildingsIn(x - r, y - r, x + r, y + r, (_i, _b, [x0, y0, x1, y1]) => {
    if (Math.hypot((x0 + x1) / 2 - x, (y0 + y1) / 2 - y) <= r) n++
  })
  return n >= buildings
}

/** Whether (x, y) lies inside any building's footprint. */
const indoors = (x: number, y: number): boolean => {
  let inside = false
  buildingsIn(x, y, x, y, (_i, b) => {
    if (!inside && pointInRing(x, y, b.outer)) inside = true
  })
  return inside
}

/** Lamps the walls fronting road point (px, py) could hold, with each wall's distance from it. */
const mounts = (
  px: number,
  py: number,
  half: number,
  out: number,
): Array<{ readonly lamp: StreetLamp; readonly d: number }> => {
  const found: Array<{ readonly lamp: StreetLamp; readonly d: number }> = []
  const r = half + out
  buildingsIn(px - r, py - r, px + r, py + r, (_i, b) => {
    if (b.type === "ruin") return
    const ring = b.outer,
      n = ring.length / 2
    let eave: number | undefined
    for (let k = 0; k < n; k++) {
      const ax = ring[2 * k]!,
        ay = ring[2 * k + 1]!,
        bx = ring[(2 * k + 2) % ring.length]!,
        by = ring[(2 * k + 3) % ring.length]!
      const len = Math.hypot(bx - ax, by - ay)
      if (len < 2 * CORNER) continue
      // The wall fronts the road point: the point lies outside it (outer rings are counter-clockwise,
      // so the outside is to the right of travel) and its foot on the wall is clear of the corners.
      const tx = (bx - ax) / len,
        ty = (by - ay) / len,
        nx = ty,
        ny = -tx
      const along = (px - ax) * tx + (py - ay) * ty,
        d = (px - ax) * nx + (py - ay) * ny
      if (along < CORNER || along > len - CORNER || d < half - REACH.in || d > r) continue
      const s = between(b, k, len, along)
      if (s === undefined) continue
      const wx = ax + tx * s,
        wy = ay + ty * s
      const ground = terrainY(wx + nx, wy + ny)
      eave ??= eaveOf(b)
      const bracket = Math.min(ground + MOUNT.height, eave - MOUNT.eaves)
      if (bracket - ground >= MOUNT.lowest)
        found.push({
          lamp: { x: wx + nx * ARM, y: wy + ny * ARM, h: bracket - HANG, nx, ny, kind: "wall" },
          d,
        })
    }
  })
  return found
}

/** Whether a house stands between (px, py) and `lamp`'s lantern. */
const hidden = (px: number, py: number, lamp: StreetLamp): boolean => {
  const dx = px - lamp.x,
    dy = py - lamp.y,
    far = Math.hypot(dx, dy)
  for (let s = 1; s < far; s++)
    if (indoors(lamp.x + (dx * s) / far, lamp.y + (dy * s) / far)) return true
  return false
}

/**
 * The lamp of the nearest wall fronting point (px, py) of `line` whose lantern hangs in the open: the
 * lantern and the ground 1 m out from the wall lie in no house (a party wall has a neighbour there),
 * and by a square, whose walls are sought farther off, no house hides it from the point.
 */
const mountNear = (px: number, py: number, line: LitLine): StreetLamp | undefined =>
  mounts(px, py, line.half, line.out)
    .sort((a, b) => a.d - b.d)
    .find(
      ({ lamp }) =>
        !indoors(lamp.x, lamp.y) &&
        !indoors(lamp.x + lamp.nx * (1 - ARM), lamp.y + lamp.ny * (1 - ARM)) &&
        !(line.square && hidden(px, py, lamp)),
    )?.lamp

/** A line lamps are placed along: a lit road, or a square's edge. */
interface LitLine {
  readonly pts: ReadonlyArray<number>
  readonly square: boolean
  /** Half the carriageway's width, m: none on a square's edge. */
  readonly half: number
  /** Farthest a holding wall stands past it, m. */
  readonly out: number
  /** The fewest buildings round a lamp of it (`VILLAGE`): none by a square, which a town's great blocks may line alone. */
  readonly houses: number
}

/**
 * The squares lit round their edge: the pedestrian ones OSM names. The map holds an unnamed one as it
 * does the surveys' asphalt (yards, lay-bys, carriageways), a `paved` area with no name, so it stays unlit.
 */
export const squaresOf = (areas: ReadonlyArray<Area>): Array<Area> =>
  areas.filter((a) => a.kind === "paved" && a.name !== undefined)

/** The lines lamps are placed along, in the order they are placed: the lit roads, widest class first, then the squares' edges. */
const litLines = (roads: ReadonlyArray<Road>, areas: ReadonlyArray<Area>): Array<LitLine> => [
  ...roads
    .filter((r) => r.tunnel !== true && LIT[roadClassOf(r)] !== undefined)
    .sort((a, b) => LIT[roadClassOf(a)]! - LIT[roadClassOf(b)]!)
    .map((r) => ({
      pts: r.pts,
      square: false,
      half: r.w / 2,
      out: REACH.out,
      houses: WALKED.has(r.cls) ? VILLAGE.borgo : VILLAGE.buildings,
    })),
  ...squaresOf(areas).flatMap(({ rings }) =>
    rings.map((ring) => ({
      pts: [...ring, ring[0]!, ring[1]!],
      square: true,
      half: 0,
      out: SQUARE_REACH,
      houses: 0,
    })),
  ),
]

/** Calls `visit` with each point tried along `pts`, every STEP m from its start (the step carries over its vertices). */
export const eachStep = (
  pts: ReadonlyArray<number>,
  visit: (x: number, y: number) => void,
): void => {
  // `s`: where the next point falls along the current segment.
  let s = 0
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const ax = pts[k]!,
      ay = pts[k + 1]!,
      len = Math.hypot(pts[k + 2]! - ax, pts[k + 3]! - ay)
    for (; s < len; s += STEP)
      visit(ax + ((pts[k + 2]! - ax) * s) / len, ay + ((pts[k + 3]! - ay) * s) / len)
    s -= len
  }
}

/**
 * Every street lamp along `roads` and round the squares among `areas` (the whole map's, in its order),
 * placed line by line (`litLines`: a square's lamps come last, so none moves a street's), so the same
 * map always gives the same lamps: at each point tried SPACING m or more past the line's last lamp,
 * the lamp of the nearest wall fronting it (`mountNear`), by a road in a village (by a walked street, a borgo)
 * and GAP m or more from every lamp placed. What a point's lamp would be reads the buildings round it
 * alone, so it is worked out first for every point, tile by tile (`byTile`): line by line, the build,
 * which keeps a few tiles decoded, decoded a tile again for most points.
 */
export const placeLamps = (
  roads: ReadonlyArray<Road>,
  areas: ReadonlyArray<Area>,
): Array<StreetLamp> => {
  const lines = litLines(roads, areas)
  const xy: Array<number> = [],
    of: Array<LitLine> = []
  for (const line of lines)
    eachStep(line.pts, (x, y) => {
      xy.push(x, y)
      of.push(line)
    })
  const mounted = new Map<number, StreetLamp>()
  for (const p of byTile(of.length, (p) => ({ x: xy[2 * p]!, y: xy[2 * p + 1]! }))) {
    const line = of[p]!,
      lamp = mountNear(xy[2 * p]!, xy[2 * p + 1]!, line)
    if (lamp !== undefined && amongHouses(lamp.x, lamp.y, line.houses)) mounted.set(p, lamp)
  }
  const lamps: Array<StreetLamp> = []
  const cells = new Map<number, Array<StreetLamp>>()
  const cellOf = (cx: number, cy: number) => cx * 100003 + cy
  const crowded = (x: number, y: number): boolean => {
    const cx = Math.floor(x / GAP),
      cy = Math.floor(y / GAP)
    for (let j = cy - 1; j <= cy + 1; j++)
      for (let i = cx - 1; i <= cx + 1; i++) {
        for (const l of cells.get(cellOf(i, j)) ?? [])
          if (Math.hypot(l.x - x, l.y - y) < GAP) return true
      }
    return false
  }
  let p = 0
  for (const { pts } of lines) {
    let since = SPACING
    eachStep(pts, () => {
      const lamp = mounted.get(p++)
      if (since < SPACING || lamp === undefined || crowded(lamp.x, lamp.y)) {
        since += STEP
        return
      }
      lamps.push(lamp)
      const key = cellOf(Math.floor(lamp.x / GAP), Math.floor(lamp.y / GAP))
      cells.set(key, [...(cells.get(key) ?? []), lamp])
      since = STEP
    })
  }
  return lamps
}

/**
 * Every lamp of the map for the tiles that hold them (`TileData.lamps`): the wall lanterns along `roads` and round the squares among `areas` (the whole map's, `placeLamps`)
 * then the platforms' pole lamps (`platformLamps()`), their heights in m a.s.l. Placing them reads the terrain and the
 * buildings by every house that fronts a lit road, so the build bakes them; `bake.map-test.ts` checks they are current.
 */
export const bakeLamps = (roads: ReadonlyArray<Road>, areas: ReadonlyArray<Area>): Array<Lamp> =>
  [
    ...placeLamps(roads, areas),
    ...platformLamps().map(({ x, y, h, nx, ny }) => ({
      x: x + nx * ARM,
      y: y + ny * ARM,
      h,
      nx,
      ny,
      kind: "pole" as const,
    })),
  ].map(({ h, ...lamp }) => ({ ...lamp, z: zOf(h) }))

/** The lamp as the renderer holds it (`StreetLamp`): its height in render y in place of its z. */
export const streetLampOf = ({ z, ...lamp }: Lamp): StreetLamp => ({ ...lamp, h: yOf(z) })

/** Cell side of the lamps' broad phase, m. */
const LAMP_CELL = 32

/** One tile's lamps, each with its id, and their grid on the lattice of `LAMP_CELL` m cells from `ANCHOR`. */
interface TileLamps {
  readonly ids: ReadonlyArray<number>
  readonly lamps: ReadonlyArray<StreetLamp>
  readonly grid: ReturnType<typeof cellGrid>
}

/** A tile's lamps as street lamps and their grid, made on first use. */
const lampsOfTile = derived((tile: Tile): TileLamps => {
  const { ids, items } = tile.data.lamps,
    lamps = items.map(streetLampOf)
  return {
    ids,
    lamps,
    grid: cellGrid(
      lamps.length,
      (k) => [lamps[k]!.x, lamps[k]!.y, lamps[k]!.x, lamps[k]!.y],
      ids,
      ANCHOR,
      LAMP_CELL,
    ),
  }
})

/**
 * Lamp broad phase over the tiles in memory (`LAMP_CELL` m cells): calls `visit` with the id (its
 * index in the whole map's list) and the lamp of every lamp in a cell the box overlaps; run the
 * exact test. `visit` must not query again.
 */
export const lampsIn = (
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  visit: (id: number, lamp: StreetLamp) => void,
): void => {
  const held: Array<TileLamps> = []
  for (const key of tilesOver(minX, minY, maxX, maxY)) {
    const tile = residentTile(key)
    if (tile !== undefined) held.push(lampsOfTile(tile))
  }
  queryCells(
    held.map((h) => h.grid),
    ANCHOR,
    LAMP_CELL,
    minX,
    minY,
    maxX,
    maxY,
    (g, k) => visit(held[g]!.ids[k]!, held[g]!.lamps[k]!),
  )
}

/** Half sizes of the lantern's glass, m (out, up, across); its solid body stands 2 cm inside it. */
const GLASS = { out: 0.14, up: 0.18, side: 0.14 } as const

/**
 * One lamp into a chunk: the iron bracket from the wall, or the grey steel pole (standing on the ground under it, a
 * platform's top) and the bracket from its top, the lantern's cap, body and foot (solid), its glass (glow). By day the glass is not drawn and the dark body
 * keeps the lantern whole; at night the glass covers it.
 */
const drawLamp = (sink: Sink, lamp: StreetLamp): void => {
  const x = lamp.x,
    z = -lamp.y,
    ux = lamp.nx,
    uz = -lamp.ny,
    bracket = lamp.h + HANG,
    top = lamp.h + BRACKET_TOP,
    iron = PALETTE.lanternIron,
    holder = lamp.kind === "pole" ? PALETTE.signalPole : iron
  if (lamp.kind === "pole") {
    const px = x - ux * ARM,
      pz = z - uz * ARM,
      foot = groundY(px, -pz)
    block(sink.solid, px, (foot + top) / 2, pz, ux, uz, 0.06, (top - foot) / 2, 0.06, holder)
  }
  block(
    sink.solid,
    x - ux * (ARM / 2),
    bracket + 0.06,
    z - uz * (ARM / 2),
    ux,
    uz,
    ARM / 2 + 0.06,
    0.06,
    0.06,
    holder,
  )
  block(sink.solid, x, lamp.h + 0.23, z, ux, uz, 0.19, 0.05, 0.19, iron)
  block(
    sink.solid,
    x,
    lamp.h,
    z,
    ux,
    uz,
    GLASS.out - 0.02,
    GLASS.up,
    GLASS.side - 0.02,
    PALETTE.windowGlass,
  )
  block(sink.solid, x, lamp.h - 0.22, z, ux, uz, 0.1, 0.04, 0.1, iron)
  block(sink.glow, x, lamp.h, z, ux, uz, GLASS.out, GLASS.up, GLASS.side, PALETTE.lampLight)
}

/** The lamp as a piece anchored at its lantern (it goes whole into that chunk, its pole too). */
export const lampPiece = (lamp: StreetLamp): Piece => ({
  pts: [lamp.x, lamp.y],
  draw: (at) => drawLamp(at(lamp.x, lamp.y), lamp),
})
