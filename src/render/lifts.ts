/**
 * The aerialways (`MAP.lifts`, src/tools/lifts.ts): static, no chairs. A chair lift, gondola or
 * cable car (`LIFT_SHAPES`: a `ropeway`) is two ropes strung over steel masts with a cross arm, a
 * surface lift (a `tow`: drag lift, T-bar, platter) one haul rope over low poles, each with a low-poly
 * station at each end its `stations` flag keeps (an end without one has a mast, where the ropes
 * end); a magic carpet is a conveyor belt on the ground
 * between two motor housings, with no rope or pole. A lift is one `Piece` of the global map: its
 * anchor is its pylons' polyline, `draw` puts span k (rope, and the mast or the station at its
 * start, the last span's end too) in the chunks its triangles lie in, each primitive in the chunk
 * holding its middle (a rope's, its middle on the line), so a long span is cut into `SUB` m beams. It reads the ground at the pylons
 * (a carpet along its belt) alone, all within its segments' box, and only when drawn.
 *
 * @module render/lifts
 */
import { LIFT_SHAPES, type Lift, MAP } from "../sim/map/index.ts"
import type { Piece, Sink, Triangles } from "./geometry.ts"
import { groundY } from "./ground.ts"
import { PALETTE } from "./palette.ts"
import { block } from "./ribbons.ts"

/** The longest beam of a rope, m: each beam goes in the chunk holding its middle (a chunk is 128 m), and the rope's sag is a polyline of them. */
const SUB = 12

/** A rope's half thickness, m: 0.16 m across, about a texel on foot, so it draws as a line and not a broken one (render.md's Settled design keeps the low-resolution look). */
const ROPE = 0.08

/** How a lift of each shape is drawn, in m: its masts' height over the ground, a mast's half width, its cross arm's half length (the ropes hang this far either side of the line) and a rope's sag as a share of its span, a station's height at the rope's end. */
const LOOK = {
  ropeway: { mast: 9, half: 0.3, arm: 2.2, sag: 0.012, station: 4.4 },
  tow: { mast: 6.5, half: 0.15, arm: 0.6, sag: 0.008, station: 3.2 },
} as const

/** A ropeway's station: its half length along the line, half width and the roof's height over the ground at its middle, m; a tow's is a hut. */
const STATION = {
  ropeway: { out: 3.5, side: 2, up: 3.2 },
  tow: { out: 1.8, side: 1.3, up: 3 },
} as const

/** A carpet's belt: its half width, m, its height over the ground, the longest stretch drawn flat, and a motor housing's half length, half width and height. */
const BELT = { half: 0.6, lift: 0.12, step: 4, housing: { out: 0.8, side: 0.9, up: 0.5 } } as const

/** A three-space point. */
type P3 = readonly [number, number, number]

/** A beam's section's corners (across, up) in turn. */
const SECTION = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const

/** A box between `a` and `b` of half thickness `half`: four faces along it, its ends left open (a neighbour or a post hides them). */
const beam = (tris: Triangles, a: P3, b: P3, half: number, hex: number): void => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    len = Math.hypot(dx, dy, dz)
  if (len === 0) return
  const d: P3 = [dx / len, dy / len, dz / len],
    flat = Math.hypot(d[0], d[2]),
    // across: horizontal, square to the beam; up: square to both
    p: P3 = flat < 1e-6 ? [1, 0, 0] : [-d[2] / flat, 0, d[0] / flat],
    q: P3 = [d[1] * p[2] - d[2] * p[1], d[2] * p[0] - d[0] * p[2], d[0] * p[1] - d[1] * p[0]]
  const corner = (end: P3, [s, t]: readonly [number, number]): P3 => [
    end[0] + half * (s * p[0] + t * q[0]),
    end[1] + half * (s * p[1] + t * q[1]),
    end[2] + half * (s * p[2] + t * q[2]),
  ]
  // the section's four corners in turn; the face between two looks out where their sum points
  for (let i = 0; i < 4; i++) {
    const c0 = SECTION[i]!,
      c1 = SECTION[(i + 1) % 4]!,
      s = c0[0] + c1[0],
      t = c0[1] + c1[1]
    tris.face(
      corner(a, c0),
      corner(a, c1),
      corner(b, c1),
      corner(b, c0),
      [s * p[0] + t * q[0], s * p[1] + t * q[1], s * p[2] + t * q[2]],
      hex,
    )
  }
}

/** The unit direction, east and −north, of a lift's line at vertex `v`: along the chord from the vertex before it to the one after (an end's, along its span). */
const directionAt = (pts: ReadonlyArray<number>, v: number): readonly [number, number] => {
  const n = pts.length / 2,
    a = Math.max(0, v - 1),
    b = Math.min(n - 1, v + 1)
  const ux = pts[2 * b]! - pts[2 * a]!,
    uy = pts[2 * b + 1]! - pts[2 * a + 1]!,
    len = Math.hypot(ux, uy) || 1
  return [ux / len, -uy / len]
}

/**
 * A station at an end of the lift, at (x, z) in three space (ground `g` there) facing along (ux, uz): a building along the line
 * whose roof stands `up` over the ground at its middle, the roof, and for a ropeway the housing of its bull wheel on the roof,
 * whose top is where the ropes end. It stands on the lowest of its four corners, so a slope never lifts it off the ground.
 */
const drawStation = (
  sink: Sink,
  shape: "ropeway" | "tow",
  x: number,
  z: number,
  ux: number,
  uz: number,
): void => {
  const { out, side, up } = STATION[shape],
    top = groundY(x, -z) + up,
    foot =
      Math.min(
        ...[-1, 1].flatMap((a) =>
          [-1, 1].map((c) =>
            groundY(x + ux * out * a - uz * side * c, -(z + uz * out * a + ux * side * c)),
          ),
        ),
      ) - 0.3
  block(
    sink.solid,
    x,
    (foot + top) / 2,
    z,
    ux,
    uz,
    out,
    (top - foot) / 2,
    side,
    PALETTE.cabinetGrey,
  )
  block(sink.solid, x, top + 0.15, z, ux, uz, out + 0.4, 0.15, side + 0.4, PALETTE.canopyGrey)
  if (shape === "ropeway")
    block(sink.solid, x, top + 0.75, z, ux, uz, 0.6, 0.45, side * 0.9, PALETTE.signalPole)
}

/** A carpet's motor housing, a box on the ground at the belt's end. */
const drawHousing = (sink: Sink, x: number, z: number, ux: number, uz: number): void => {
  const { out, side, up } = BELT.housing
  block(sink.solid, x, groundY(x, -z) + up, z, ux, uz, out, up, side, PALETTE.canopyGrey)
}

/** The top of vertex `v`'s mast (three space), where its ropes pass: `LOOK.mast` over the ground at an inner vertex, `LOOK.station` at an end. */
const topAt = (pts: ReadonlyArray<number>, v: number, shape: "ropeway" | "tow"): P3 => {
  const n = pts.length / 2,
    x = pts[2 * v]!,
    y = pts[2 * v + 1]!,
    end = v === 0 || v === n - 1
  return [x, groundY(x, y) + (end ? LOOK[shape].station : LOOK[shape].mast), -y]
}

/** What a rope's height reads: a lift of a rope shape (not a carpet) and the span `k`, with the rope's side (-1 and 1 for a ropeway's two, 0 for a tow's one). */
interface RopeSpan {
  readonly lift: Lift
  readonly k: number
  readonly side: number
}

/** The point (three space) at share `t` of span `k`'s rope on `side`: straight between its two mast arms, hanging the sag's parabola under that line. */
const ropeAt = ({ lift, k, side }: RopeSpan, t: number): P3 => {
  const { pts } = lift,
    shape = LIFT_SHAPES[lift.kind] === "tow" ? "tow" : "ropeway",
    look = LOOK[shape],
    a = topAt(pts, k, shape),
    b = topAt(pts, k + 1, shape),
    len = Math.hypot(b[0] - a[0], b[2] - a[2]),
    [ax, az] = directionAt(pts, k),
    [bx, bz] = directionAt(pts, k + 1),
    from: P3 = [a[0] - az * side * look.arm, a[1], a[2] + ax * side * look.arm],
    to: P3 = [b[0] - bz * side * look.arm, b[1], b[2] + bx * side * look.arm],
    drop = 4 * look.sag * len * t * (1 - t)
  return [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - drop,
    from[2] + (to[2] - from[2]) * t,
  ]
}

/** The least height (m) of any rope of `lift` over the ground under it, sampled every metre along each span; Infinity for a carpet, which has no rope. */
export const ropeClearance = (lift: Lift): number => {
  if (LIFT_SHAPES[lift.kind] === "carpet") return Infinity
  const sides = LIFT_SHAPES[lift.kind] === "tow" ? [0] : [-1, 1]
  let least = Infinity
  for (let k = 0; k < lift.pts.length / 2 - 1; k++) {
    const span = Math.hypot(
        lift.pts[2 * k + 2]! - lift.pts[2 * k]!,
        lift.pts[2 * k + 3]! - lift.pts[2 * k + 1]!,
      ),
      steps = Math.ceil(span)
    for (const side of sides)
      for (let i = 0; i <= steps; i++) {
        const [x, y, z] = ropeAt({ lift, k, side }, i / steps)
        least = Math.min(least, y - groundY(x, -z))
      }
  }
  return least
}

/** Draws span `k` of a ropeway or a tow: its rope or ropes with their sag, and the mast or the station at its start (and the last span's end station). */
const drawSpan = (at: (x: number, y: number) => Sink, lift: Lift, k: number): void => {
  const { pts, stations } = lift,
    shape = LIFT_SHAPES[lift.kind] === "tow" ? "tow" : "ropeway",
    look = LOOK[shape],
    n = pts.length / 2
  /** Vertex `v`'s structure: a mast with its cross arm, or the station at an end its flag keeps (an end without one, where a building stands, has the mast alone, so the ropes end on something). */
  const structure = (v: number) => {
    const [x, top, z] = topAt(pts, v, shape),
      [ux, uz] = directionAt(pts, v),
      sink = at(x, -z),
      end = v === 0 || v === n - 1
    if (end && stations[v === 0 ? 0 : 1]) return drawStation(sink, shape, x, z, ux, uz)
    const foot = groundY(x, -z) - 0.3
    block(
      sink.solid,
      x,
      (foot + top) / 2,
      z,
      ux,
      uz,
      look.half,
      (top - foot) / 2,
      look.half,
      PALETTE.signalPole,
    )
    block(sink.solid, x, top - 0.1, z, ux, uz, 0.2, 0.1, look.arm + 0.3, PALETTE.signalPole)
  }
  structure(k)
  if (k === n - 2) structure(n - 1)
  const a = topAt(pts, k, shape),
    b = topAt(pts, k + 1, shape),
    count = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / SUB))
  // a ropeway's two ropes hang either side of the line, a tow's one on it; each end of a rope on its vertex's arm
  for (const side of shape === "ropeway" ? [-1, 1] : [0])
    for (let i = 0; i < count; i++) {
      // the chunk holding the middle of the beam on the line, not of the rope 2.2 m off it: a chunk
      // draws a span only when its centreline reaches it
      const t = (i + 0.5) / count
      beam(
        at(a[0] + (b[0] - a[0]) * t, -(a[2] + (b[2] - a[2]) * t)).buried,
        ropeAt({ lift, k, side }, i / count),
        ropeAt({ lift, k, side }, (i + 1) / count),
        ROPE,
        PALETTE.railSteel,
      )
    }
}

/** Draws the carpet's segment `k`: its belt, flat stretches `BELT.step` m long lying on the ground, and its housings at the ends. */
const drawBelt = (at: (x: number, y: number) => Sink, lift: Lift, k: number): void => {
  const { pts, stations } = lift,
    [ux, uz] = directionAt(pts, k),
    ax = pts[2 * k]!,
    ay = pts[2 * k + 1]!,
    bx = pts[2 * k + 2]!,
    by = pts[2 * k + 3]!,
    count = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / BELT.step))
  const edge = (i: number, side: number): P3 => {
    const x = ax + ((bx - ax) * i) / count - uz * side * BELT.half,
      y = ay + ((by - ay) * i) / count - ux * side * BELT.half
    return [x, groundY(x, y) + BELT.lift, -y]
  }
  for (let i = 0; i < count; i++) {
    const a = edge(i, -1),
      b = edge(i, 1),
      c = edge(i + 1, 1),
      d = edge(i + 1, -1)
    at((a[0] + c[0]) / 2, -(a[2] + c[2]) / 2).solid.face(a, d, c, b, [0, 1, 0], PALETTE.signalBlack)
  }
  if (k === 0 && stations[0]) drawHousing(at(ax, ay), ax, -ay, ux, uz)
  if (k === pts.length / 2 - 2 && stations[1]) drawHousing(at(bx, by), bx, -by, ux, uz)
}

/** The piece of one lift: its pylons are its anchor polyline, span k its segment k. */
export const liftPiece = (lift: Lift): Piece => {
  const carpet = LIFT_SHAPES[lift.kind] === "carpet"
  return {
    pts: lift.pts,
    draw: (at, k0, k1) => {
      const last = lift.pts.length / 2 - 2
      for (let k = k0; k <= Math.min(k1, last); k++) (carpet ? drawBelt : drawSpan)(at, lift, k)
    },
  }
}

/** Every lift of the map as a global piece, in the map's order (none for a map with no lifts, which has no `lifts`). */
export const liftPieces = (): Array<Piece> => (MAP.lifts ?? []).map(liftPiece)
