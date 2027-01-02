/**
 * The railway's static parts, drawn chunk by chunk like the roads: every `MAP.rail` piece (the
 * lines' running track, loops and sidings; a tunnel's only as far in from its mouths as a portal's
 * open mouth shows it) and the lines' run-outs over the drawn run past their terminals
 * (render/drawn-runs), the fixed parts of each level crossing, and the tunnel portals
 * (render/portals). Drawn widths are reading widths, not real ones, chosen at 5 texels/m, the zoom
 * a driven train lived at when the picture was 270 texels tall (10 at 540: render-rail.md): there a
 * real sleeper every 0.6 m was 1.5 texels a period on the screen's vertical and broke into a
 * crawling moiré, and a real 0.07 m rail head flickered (at 0.18 m, 0.9 texel, the rails still broke
 * into dashes that crawled from frame to frame), so sleepers are 0.6 m every 1.2 m and rails 0.24 m
 * wide, 1.2 texels then, both decals on a low 3D ballast bed people walk over. Nothing
 * 3D stands in a crossing's box (its road's carriageway, a metre wider for the bed): the road decal
 * floats over its profile and hides decal rails, so the box draws its panels and rails over it.
 * What moves or lights at a crossing (the arms and the lenses) is render/crossings'; the housings, the
 * lights' plates and poles and the cabinets here stand round them.
 *
 * @module render/rail
 */
import { DECK_BALLAST, MAP, RAIL_LIFT } from "../sim/map/index.ts"
import type { Supports } from "../sim/map/supports.ts"
import { CROSSINGS } from "../sim/rail/crossings.ts"
import { bufferPieces } from "./buffers.ts"
import { BARRIER, ROAD_LIGHT } from "./crossings.ts"
import { drawnTrack } from "./drawn-runs.ts"
import { type Box, emptySink, type Piece, type Sink, type Triangles } from "./geometry.ts"
import { atGradeY, surfaceY, terrainY, yOf } from "./ground.ts"
import { deck } from "./lines.ts"
import { CODE, made } from "./material-code.ts"
import { railMouths } from "./mouths/index.ts"
import { THICK, THROAT } from "./mouths/shapes.ts"
import { PALETTE } from "./palette.ts"
import { portalPieces } from "./portals.ts"
import { railDeckRailings } from "./railings.ts"
import { append, block, strips, surfaceNear, surfaceReads } from "./ribbons.ts"
import { BOX_REACH, BOXES, boxAt, PANEL, trackNear } from "./track-index.ts"

/** The stones under the sleepers. */
const BALLAST = made(CODE.gravel, PALETTE.ballast)
/** Rail centres apart, m (the 1.435 m gauge). */
const GAUGE = 1.435
/** Sleepers across, along (every other `dash` m: a 1.2 m pitch) and over the bed's profile, m. */
const SLEEPER = { width: 2.4, dash: 0.6, lift: 0.07 } as const
/** A rail's width, m; its head lies `RAIL_LIFT` over the bed's profile, where the sim's trains ride. */
const RAIL = 0.24
/**
 * The ballast bed, m: its top over the profile (at most 0.15 m over the terrain on 90 % of the line at grade, so feet
 * crossing it stay in sight; the sim's ground has no track), its top's half width, and its shoulders' foot, out from
 * the centreline and at least `drop` under the top, down to the terrain where the line runs on a bank.
 */
export const BED = { top: 0.02, half: 1.6, foot: 2.1, drop: 0.25 } as const
/** The bed stops this far short of a box's carriageway, m. */
const BED_CLEAR = 1
/** How far over the road ribbon a crossing's panel (`PANEL` m across the track), its rails and the stop lines lie, m. */
const OVER = { panel: 0.02, rail: 0.03, stop: 0.025 } as const
/** A stop line's width along the road, m (DPR 495/1992 art. 144: a continuous one is at least 0.5 m). */
const STOP_LINE = 0.5
/**
 * A barrier's housing (Wegh TD96/2: 0.6 m square), its top over the road and its gap to the arm's face, m; the road light's
 * black back plate (its rim round the lens, and its depth between the arm's plane and the lens's 6 cm back) and the hood
 * over it, and the light's pole's half width.
 */
const HOUSING = { half: 0.3, top: 1.3, gap: 0.02 } as const
const PLATE = { rim: 0.05, depth: 0.02, hood: 0.18, pole: 0.04 } as const
/** A box's equipment cabinet, m: half its sides, its height, and where it stands from the first approach's pivot. */
const CABINET = { along: 0.45, across: 0.25, high: 1.5, off: 1.3, back: 1.8 } as const
/** A three-space point. */
type Point3 = readonly [number, number, number]

/** The left unit normal of segment k of a flat polyline. */
const leftOf = (pts: ReadonlyArray<number>, k: number): readonly [number, number] => {
  const dx = pts[2 * k + 2]! - pts[2 * k]!,
    dy = pts[2 * k + 3]! - pts[2 * k + 1]!,
    l = Math.hypot(dx, dy) || 1
  return [-dy / l, dx / l]
}

/** The mitred left normal at vertex k of a polyline of `n` vertices, scaled so a strip keeps its width round a bend. */
const mitre = (pts: ReadonlyArray<number>, n: number, k: number): readonly [number, number] => {
  const a = leftOf(pts, Math.max(0, k - 1)),
    b = leftOf(pts, Math.min(n - 2, k))
  const mx = a[0] + b[0],
    my = a[1] + b[1],
    ml = Math.hypot(mx, my) || 1
  const scale = 1 / ml / Math.max((mx * b[0] + my * b[1]) / ml, 0.5)
  return [mx * scale, my * scale]
}

/** The bed's cross-section at (x, y) on profile z with left normal n: its top's edges and its shoulders' feet, left then right. */
const section = (x: number, y: number, z: number, [nx, ny]: readonly [number, number]) => {
  const top = yOf(z) + BED.top
  const edge = (side: number, out: number, h: number): Point3 => [
    x + nx * out * side,
    h,
    -(y + ny * out * side),
  ]
  const foot = (side: number): Point3 => {
    const fx = x + nx * BED.foot * side,
      fy = y + ny * BED.foot * side
    return [fx, Math.min(terrainY(fx, fy) - 0.05, top - BED.drop), -fy]
  }
  return { lt: edge(1, BED.half, top), rt: edge(-1, BED.half, top), lf: foot(1), rf: foot(-1) }
}

/** A line's points and its profile, and a bridge's supports. */
interface Line {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly supports?: Supports | undefined
}

/**
 * The ballast bed under segments k0..k1 of an at-grade line, densified every 2 m, each stretch in the chunk of its
 * midpoint: a top `BED.half` m either side and shoulders sloping to the terrain, no corner of it within `BED_CLEAR` m of a box.
 */
const bed = (line: Line): Piece => ({
  pts: line.pts,
  draw: (at, k0, k1) => {
    const { pts, z } = line,
      n = z.length
    for (let k = k0; k <= k1 && k + 1 < n; k++) {
      const ax = pts[2 * k]!,
        ay = pts[2 * k + 1]!,
        bx = pts[2 * k + 2]!,
        by = pts[2 * k + 3]!
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2)),
        normal = leftOf(pts, k)
      let from = section(ax, ay, z[k]!, mitre(pts, n, k))
      for (let j = 1; j <= steps; j++) {
        const t = j / steps,
          x = ax + (bx - ax) * t,
          y = ay + (by - ay) * t
        const to = section(
          x,
          y,
          z[k]! + (z[k + 1]! - z[k]!) * t,
          j === steps ? mitre(pts, n, k + 1) : normal,
        )
        const mx = ax + (bx - ax) * (t - 0.5 / steps),
          my = ay + (by - ay) * (t - 0.5 / steps)
        const corners = [from.lt, from.rt, from.lf, from.rf, to.lt, to.rt, to.lf, to.rf]
        if (corners.every(([cx, , cz]) => boxAt(cx, -cz, BED_CLEAR) < 0)) {
          const tris = at(mx, my).solid,
            [nx, ny] = normal
          tris.face(from.rt, to.rt, to.lt, from.lt, [0, 1, 0], BALLAST)
          tris.face(from.lt, to.lt, to.lf, from.lf, [nx, 0.6, -ny], BALLAST)
          tris.face(from.rf, to.rf, to.rt, from.rt, [-nx, 0.6, ny], BALLAST)
        }
        from = to
      }
    }
  },
})

/**
 * How far into a tunnel from its mouth its track is drawn, m: as far as a portal's throat can run
 * past its face wall (render/mouths), where the open mouth shows it; past the throat's end the
 * dark there and the hill hide it.
 */
const INTO_MOUTH = THICK + THROAT.longest

/** Line `line`'s first `reach` m from its start. */
const headOf = ({ pts, z }: Line, reach: number): Line => {
  const head = [pts[0]!, pts[1]!],
    profile = [z[0]!]
  let left = reach
  for (let k = 0; k + 1 < z.length && left > 0; k++) {
    const dx = pts[2 * k + 2]! - pts[2 * k]!,
      dy = pts[2 * k + 3]! - pts[2 * k + 1]!,
      length = Math.hypot(dx, dy),
      t = Math.min(1, left / (length || 1))
    head.push(pts[2 * k]! + dx * t, pts[2 * k + 1]! + dy * t)
    profile.push(z[k]! + (z[k + 1]! - z[k]!) * t)
    left -= length
  }
  return { pts: head, z: profile }
}

/** Line `line` run the other way. */
const reversed = ({ pts, z }: Line): Line => ({
  pts: pts.map((_, i) => pts[pts.length - 2 - i + 2 * (i % 2)]!),
  z: z.toReversed(),
})

/**
 * The stretches of tunnel piece `line` its portals' open mouths show: INTO_MOUTH m in from each of
 * its ends that is a mouth (`mouths`, by its vertex), at most half its length where both are.
 */
const inMouths = (line: Line, mouths: ReadonlySet<string>): Array<Line> => {
  const n = line.z.length,
    ends = [line, reversed(line)].filter(({ pts }) => mouths.has(`${pts[0]},${pts[1]}`))
  let length = 0
  for (let k = 0; k + 1 < n; k++)
    length += Math.hypot(
      line.pts[2 * k + 2]! - line.pts[2 * k]!,
      line.pts[2 * k + 3]! - line.pts[2 * k + 1]!,
    )
  return ends.map((end) => headOf(end, Math.min(INTO_MOUTH, length / ends.length)))
}

/**
 * The track laid along `line`, its sleepers `sleepers`: the bed (a deck on a bridge), sleepers and
 * rails, at grade over the terrain, on a bridge or in a tunnel on the line's profile.
 */
const laid = (line: Line, on: "grade" | "bridge" | "tunnel", sleepers: number): Array<Piece> => {
  const lifted = on !== "grade"
  const y = (lift: number) => (x: number, y: number, z: number) => surfaceY(z, x, y, lift, lifted)
  const inBox = (x: number, y: number) => boxAt(x, y, 0) >= 0
  return [
    on === "bridge"
      ? deck(
          {
            pts: line.pts,
            y: (k) => yOf(line.z[k]!) + DECK_BALLAST.lift,
            width: DECK_BALLAST.width,
            hex: made(CODE.stone, PALETTE.stoneMid),
            concrete: false,
            supports: line.supports,
          },
          (k0, k1) => railDeckRailings(line, k0, k1),
        )
      : bed(line),
    strips(line, [
      ...(on === "bridge"
        ? [{ ...line, width: DECK_BALLAST.width, hex: BALLAST, y: y(DECK_BALLAST.lift) }]
        : []),
      {
        ...line,
        width: SLEEPER.width,
        hex: sleepers,
        dash: SLEEPER.dash,
        y: y(SLEEPER.lift),
        skip: inBox,
      },
      ...[-1, 1].map((side) => ({
        ...line,
        width: RAIL,
        hex: PALETTE.railSteel,
        offset: (side * GAUGE) / 2,
        y: y(RAIL_LIFT),
        skip: inBox,
      })),
    ]),
  ]
}

/**
 * Every rail piece's track and the lines' drawn runs past their terminals (`drawnTrack`), wooden
 * sleepers on a siding (`laid`); a tunnel's only where its portals' open mouths show it (`inMouths`).
 */
const track = (): Array<Piece> => {
  const mouths = new Set(railMouths().map(({ x, y }) => `${x},${y}`))
  return drawnTrack().flatMap((rail) => {
    const line = { pts: rail.pts, z: rail.z, supports: rail.supports },
      sleepers = rail.kind === "siding" ? PALETTE.woodBrown : PALETTE.sleeperConcrete
    if (rail.tunnel === true)
      return inMouths(line, mouths).flatMap((stretch) => laid(stretch, "tunnel", sleepers))
    return laid(line, rail.bridge === true ? "bridge" : "grade", sleepers)
  })
}

/** A flat quad over the road from (ax, ay) to (bx, by), `width` m across, `offset` left, `over` m over `surface`. */
const overRoad = (
  tris: Triangles,
  surface: (x: number, y: number) => number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  width: number,
  offset: number,
  over: number,
  hex: number,
): void => {
  const [nx, ny] = leftOf([ax, ay, bx, by], 0)
  const p = (x: number, y: number, side: number): Point3 => {
    const px = x + nx * (offset + (side * width) / 2),
      py = y + ny * (offset + (side * width) / 2)
    return [px, surface(px, py) + over, -py]
  }
  tris.quad(p(ax, ay, -1), p(bx, by, -1), p(bx, by, 1), p(ax, ay, 1), hex)
}

/** The track inside box `b`: a panel under two rails over the road, every half metre of each rail piece through it. */
const panels = (tris: Triangles, b: number, surface: (x: number, y: number) => number): void => {
  const { x, y } = BOXES[b]!
  for (const { rail, ax, ay, bx, by } of trackNear(x, y, BOX_REACH)) {
    if (rail.bridge === true) continue
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5))
    for (let j = 0; j < steps; j++) {
      const [x0, y0, x1, y1] = [
        ax + ((bx - ax) * j) / steps,
        ay + ((by - ay) * j) / steps,
        ax + ((bx - ax) * (j + 1)) / steps,
        ay + ((by - ay) * (j + 1)) / steps,
      ]
      if (boxAt((x0 + x1) / 2, (y0 + y1) / 2, 0) !== b) continue
      overRoad(tris, surface, x0, y0, x1, y1, PANEL, 0, OVER.panel, PALETTE.crossingPanel)
      for (const side of [-1, 1])
        overRoad(
          tris,
          surface,
          x0,
          y0,
          x1,
          y1,
          RAIL,
          (side * GAUGE) / 2,
          OVER.rail,
          PALETTE.railHead,
        )
    }
  }
}

/** An approach's stop line: white, `STOP_LINE` m wide, across its lane (the whole carriageway on a one-way road). */
const stopLine = (
  tris: Triangles,
  b: number,
  approach: number,
  surface: (x: number, y: number) => number,
): void => {
  const crossing = CROSSINGS[b]!,
    road = MAP.roads[crossing.road]!
  const { stop, heading } = crossing.approaches[approach]!
  const ux = Math.cos(heading),
    uy = Math.sin(heading)
  // From the far end to the near end of the line, across the road: right of the approach.
  const reach = road.w / 2 - 0.15,
    from = road.oneway === true ? -reach : 0
  const steps = Math.max(1, Math.ceil((reach - from) / 1))
  for (let j = 0; j < steps; j++) {
    const a = from + ((reach - from) * j) / steps,
      c = from + ((reach - from) * (j + 1)) / steps
    // Along the right of the approach (its heading turned −90°), the line STOP_LINE wide along the road.
    overRoad(
      tris,
      surface,
      stop.x + uy * a,
      stop.y - ux * a,
      stop.x + uy * c,
      stop.y - ux * c,
      STOP_LINE,
      0,
      OVER.stop,
      PALETTE.marbleWhite,
    )
  }
}

/**
 * An approach's barrier housing and its road light's fixings, round what render/crossings moves and lights: the arm turning
 * on `Approach.pivot`, `BARRIER.pivot` over the road, in the plane square to the road there (`BARRIER.thick` along it), and
 * the lens `ROAD_LIGHT.proud` m from that plane toward the traffic coming in. The housing stands on the traffic's side of
 * the arm's plane and off the road from the pivot, the arm hinged on its face; the light's black back plate fills the gap
 * between the arm and the lens, a hood over it, on a pole standing on the housing beside the lens, clear of the arm as it
 * swings.
 */
const housing = (sink: Sink, b: number, approach: number): void => {
  const { pivot, entry, heading } = CROSSINGS[b]!.approaches[approach]!
  const road = atGradeY(entry.x, entry.y),
    ux = Math.cos(heading),
    uy = Math.sin(heading)
  // Map x, y `u` m into the box from the pivot and `r` m right of the approach.
  const at = (u: number, r: number) =>
    [pivot.x + ux * u + uy * r, pivot.y + uy * u - ux * r] as const
  const face = BARRIER.thick / 2,
    [hx, hy] = at(-(face + HOUSING.gap + HOUSING.half), HOUSING.half)
  const foot = Math.min(terrainY(hx, hy), road) - 0.3,
    top = road + HOUSING.top
  block(
    sink.solid,
    hx,
    (foot + top) / 2,
    -hy,
    ux,
    -uy,
    HOUSING.half,
    (top - foot) / 2,
    HOUSING.half,
    PALETTE.barrierWhite,
  )
  const lens = road + ROAD_LIGHT.up,
    half = ROAD_LIGHT.size / 2 + PLATE.rim,
    back = ROAD_LIGHT.proud - ROAD_LIGHT.deep / 2
  const [px, py] = at(-(face + back) / 2, 0)
  block(sink.solid, px, lens, -py, ux, -uy, PLATE.depth / 2, half, half, PALETTE.signalBlack)
  const [qx, qy] = at(-(face + PLATE.hood / 2), 0)
  block(
    sink.solid,
    qx,
    lens + half + 0.02,
    -qy,
    ux,
    -uy,
    PLATE.hood / 2,
    0.02,
    half,
    PALETTE.signalBlack,
  )
  const [sx, sy] = at(-ROAD_LIGHT.proud, half + PLATE.pole)
  block(
    sink.solid,
    sx,
    (top + lens + half) / 2,
    -sy,
    ux,
    -uy,
    PLATE.pole,
    (lens + half - top) / 2,
    PLATE.pole,
    PALETTE.signalPole,
  )
}

/** A box's equipment cabinet, beside its first approach's housing and back from it, away from the track. */
const cabinet = (sink: Sink, b: number): void => {
  const crossing = CROSSINGS[b]!,
    { pivot, heading } = crossing.approaches[0]!
  const ux = Math.cos(heading),
    uy = Math.sin(heading)
  const x = pivot.x + uy * CABINET.off - ux * CABINET.back,
    y = pivot.y - ux * CABINET.off - uy * CABINET.back
  const foot = terrainY(x, y) - 0.3
  block(
    sink.solid,
    x,
    foot + CABINET.high / 2 + 0.15,
    -y,
    ux,
    -uy,
    CABINET.along,
    CABINET.high / 2 + 0.15,
    CABINET.across,
    PALETTE.cabinetGrey,
  )
}

/** Crossing `b`'s fixed parts, laid over the ribbons of `roads` (drawn again for it): the panels and rails, and per approach the stop line and the housing. */
const crossingParts = (roads: ReadonlyArray<Piece>, b: number): Sink => {
  const built = emptySink()
  const { x, y } = BOXES[b]!,
    surface = surfaceNear(roads, x, y, BOX_REACH)
  panels(built.decal, b, surface)
  for (const approach of CROSSINGS[b]!.approaches.keys()) {
    stopLine(built.decal, b, approach, surface)
    housing(built, b, approach)
  }
  if (CROSSINGS[b]!.approaches.length > 0) cabinet(built, b)
  return built
}

/** The world's road and river pieces round map point (x, y) (those of the map tiles round it): every one within the tiles' halo of it. */
export type RoadsNear = (x: number, y: number) => ReadonlyArray<Piece>

/**
 * Each level crossing as one piece at its middle, whole in its chunk (`crossingParts`), laid over the road ribbons `roads`
 * gives round it, which come with the map tiles: so where it reads the ground (`reads`) is worked out when first asked,
 * and its parts on its first draw, then kept for the piece's life and copied, however the tiles come and go.
 */
const crossings = (roads: RoadsNear): Array<Piece> =>
  MAP.railway.crossings.map((crossing, b) => {
    const { x, y } = BOXES[b]!
    let built: Sink | undefined, reads: Box | undefined
    return {
      pts: [crossing.x, crossing.y],
      get reads(): Box {
        return (reads ??= surfaceReads(roads(x, y), x, y, BOX_REACH))
      },
      draw: (at) => {
        built ??= crossingParts(roads(x, y), b)
        const sink = at(crossing.x, crossing.y)
        for (const layer of ["solid", "decal"] as const) append(built[layer], sink[layer])
      },
    }
  })

/**
 * Every static railway piece of the map: the track, the crossings' fixed parts (laid over the road ribbons `roads` gives
 * round each), the tunnel portals and the buffer stops at the termini (render/buffers). Making them reads no map tile.
 */
export const railPieces = (roads: RoadsNear): Array<Piece> => [
  ...track(),
  ...crossings(roads),
  ...portalPieces(),
  ...bufferPieces(),
]
