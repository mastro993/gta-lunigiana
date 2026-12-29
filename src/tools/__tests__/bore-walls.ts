import type { Ground } from "../../sim/map/ground-model.ts"
// The checks bore-walls.test.ts runs on made-up roads and bore-walls.map-test.ts on every built map:
// round every road tunnel's bore, a car or someone on foot on its floor meets a wall wherever the
// edge of the room the bores leave on that level runs under the hill, and either on a road it uses
// meets no wall with a level in its carriageway, by a bore, on its level, standing anywhere it can touch it from; inside the bore's
// walls, a car stands on its floor.
import {
  BORE_KERB,
  BORE_PAD,
  chordIn,
  isBored,
  isDrivable,
  ON_DECK,
  ONE_LEVEL,
} from "../../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../../sim/tuning.ts"
import { COVER, REACH, WALK_SINK } from "../bore-walls.ts"
import { type Buffered, segIndex } from "../spatial-index.ts"

/** A road as shipped: its OSM id, class, width, whether it is in a tunnel or under a building, and its line. */
export interface ShippedRoad {
  readonly id: number
  readonly cls: string
  readonly w: number
  readonly tunnel?: boolean
  readonly passage?: boolean
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
}

/** A road's segment in the check's index: the road, its index, and which of the segment's ends are the road's own ends on a road running on through (`a` 1, `b` 2). */
interface Room {
  readonly road: ShippedRoad
  readonly index: number
  readonly ends: number
}

/** The drive or the walk walls as shipped: flat (ax, ay, bx, by) and each one's level, NaN for none. */
interface ShippedWalls {
  readonly walls: ArrayLike<number>
  readonly levels: ArrayLike<number>
}

/**
 * Whom the walls stop: its name in the faults, whether it goes on roads of class `cls`, how far from a wall it touches it stands
 * along its road, and how far under a bore's floor the bore's walls for it stand at most, and how far
 * along a wall from where it touches it the floor it stands on may lie, m.
 */
interface Body {
  readonly name: string
  readonly uses: (cls: string) => boolean
  readonly reach: number
  readonly sink: number
  readonly around: number
}
/** A car, which the drive walls stop, and someone on foot, whom the walk walls do. */
export const CAR: Body = { name: "a car", uses: isDrivable, reach: REACH, sink: 0, around: 0 },
  WALKER: Body = {
    name: "someone on foot",
    uses: () => true,
    reach: PERSON_RADIUS,
    sink: WALK_SINK,
    around: PERSON_RADIUS,
  }

/** How far apart the check reads the edge of a bore's room, m: the build's own step (`OPEN_STEP` in wall-pieces.ts). */
const STEP = 0.25
/** A wall this near a point of the edge stands on it, m: the walls lie on 0.1 m, and the build ends one at the last of its samples. */
const ON = 0.3
/**
 * A stretch of the edge open under the hill shorter than this is no fault, m: the build walls a
 * stretch only where two of its samples in a row (STEP apart) close it (`runs` in wall-pieces.ts),
 * so one closed sample between a mouth and an opening stands open. Lunigiana's 717088463, a path
 * tunnel 1.4 m long climbing 3.9 m, closed at its mouth's corner and open a sample on.
 */
const SHORT = 2 * STEP
/** A point less than this inside a bore's room is on the edge of its room, its walls, m. */
const EDGE = 0.05
/**
 * A point less than this outside a road's carriageway may lie in it as the build read it, m: the
 * build reads the lines OSM draws, the map ships them on 0.1 m.
 */
const SHIPPED = 0.1
/** A wall inside a carriageway by this much stops a body on it, m. */
const INSIDE = 0.5
/** A surface or a hill is on, or over, a level within this margin of it, m: the profiles are stored to 0.1 m. */
const LEVEL_MARGIN = 0.15
/** How far apart a wall is read along it, and a road's surface along the road within a body's reach of it, for the bodies it stops, m. */
const STOP_STEP = 0.5
/** A wall with a level this near a bore's floor by it is that bore's, m: a piece's level is its floor's at its middle to 0.1 m, and rises LEVEL_STEP (0.1 m) at most along it. */
const ITS_FLOOR = 0.1 + LEVEL_MARGIN

/** Where road `r`'s vertex `k` lies, as a key. */
const keyOf = (r: ShippedRoad, k: number) => `${r.pts[2 * k]},${r.pts[2 * k + 1]}`

/** Road `r`'s vertices between its ends, as keys: where it runs on through. */
const interior = (r: ShippedRoad) => r.z.slice(1, -1).map((_, k) => keyOf(r, k + 1))

/**
 * The road tunnels of `roads` ending at each place, by index (a joint where two or more do, a
 * loop's own ends among them), and whether a bore's end at a place is no mouth: a joint of bores,
 * or on a bore running on through.
 */
const boreEnds = (roads: ReadonlyArray<ShippedRoad>) => {
  const ends = new Map<string, Array<number>>(),
    bored = new Set(roads.flatMap((r) => (isBored(r) ? interior(r) : [])))
  for (const [i, r] of roads.entries())
    if (isBored(r))
      for (const k of [0, r.z.length - 1])
        ends.set(keyOf(r, k), [...(ends.get(keyOf(r, k)) ?? []), i])
  return { ends, noMouth: (key: string) => bored.has(key) || (ends.get(key)?.length ?? 0) > 1 }
}

/**
 * Where the bore walls of `roads`' road tunnels fail `body` among its `walls`, `level` a road's surface by its index (the
 * ground model's `roadLevel`) and `terrain` the ground's:
 * - an opening: a stretch SHORT m or more of the edge of the room the roads leave (a bore's room
 *   out to BORE_KERB past its carriageway, another road's its carriageway, each ending square where
 *   it ends on a road running on through, and a bore's at a joint of bores, where the joint's disc
 *   out to the narrowest one's walls joins them; on its floor's level: along the bore's sides, round
 *   each vertex where it bends or meets another bore, across each end at a joint or on a bore
 *   running on through, never past a mouth) with the hill over it more than COVER over the floor,
 *   where the body on the floor meets no wall;
 * - a wall with a level on a bore's floor, by it, standing INSIDE the carriageway of a road the body uses with that road's
 *   surface on its level within the body's reach of it along the road, where a body touching the wall stands: a
 *   junction in a tunnel walled off, a bore across its own road, or one across a ramp beside it.
 * One line per tunnel, at its first failure; empty when every bore holds where it should and only
 * there.
 */
export const boreFaults = (
  roads: ReadonlyArray<ShippedRoad>,
  body: Body,
  { walls, levels }: ShippedWalls,
  level: (road: number, x: number, y: number) => number,
  terrain: (x: number, y: number) => number,
): Array<string> => {
  const roomOf = (r: ShippedRoad) => r.w / 2 + (isBored(r) ? BORE_KERB : 0),
    { ends, noMouth } = boreEnds(roads)
  /** The narrowest room of the bores ending at joint `key`, m. */
  const narrowest = (key: string) => Math.min(...ends.get(key)!.map((j) => roomOf(roads[j]!)))
  // Each road's segments, a metre past its room; its room ends square where it ends on a road
  // running on through, and a bore's at a joint of bores, where the joint's disc, out to the
  // narrowest one's walls, joins the rooms round.
  const rooms = segIndex<Room>(),
    through = new Set(roads.flatMap(interior)),
    square = (r: ShippedRoad, k: number) =>
      through.has(keyOf(r, k)) || (isBored(r) && noMouth(keyOf(r, k))),
    discs = segIndex<{ readonly index: number; readonly room: number }>()
  for (const [key, at] of ends)
    if (at.length > 1) {
      const [x, y] = key.split(",").map(Number) as [number, number]
      discs.add(x, y, x, y, narrowest(key) + 1, { index: at[0]!, room: narrowest(key) })
    }
  for (const [index, road] of roads.entries())
    for (let k = 0; k + 1 < road.z.length; k++)
      rooms.add(
        road.pts[2 * k]!,
        road.pts[2 * k + 1]!,
        road.pts[2 * k + 2]!,
        road.pts[2 * k + 3]!,
        roomOf(road) + 1,
        {
          road,
          index,
          ends:
            (k === 0 && square(road, 0) ? 1 : 0) |
            (k + 2 === road.z.length && square(road, k + 1) ? 2 : 0),
        },
      )
  /** Whether (x, y) lies past the road's own end of room `s`'s segment, out of its room. */
  const past = ({ ax, ay, bx, by, data: { ends } }: Buffered<Room>, x: number, y: number) => {
    const u = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)
    return ((ends & 1) !== 0 && u < 0) || ((ends & 2) !== 0 && u > 1)
  }
  const near = segIndex<number>()
  for (let w = 0; 4 * w + 3 < walls.length; w++)
    near.add(walls[4 * w]!, walls[4 * w + 1]!, walls[4 * w + 2]!, walls[4 * w + 3]!, ON, levels[w]!)
  /** The lowest and highest surface of road `index` at (x, y) and every `step` m or less either way to `reach` along its segment `s`, m. */
  const surfaces = (
    index: number,
    x: number,
    y: number,
    s: { readonly ax: number; readonly ay: number; readonly bx: number; readonly by: number },
    step: number,
    reach: number,
  ) => {
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay),
      ux = len === 0 ? 0 : (s.bx - s.ax) / len,
      uy = len === 0 ? 0 : (s.by - s.ay) / len,
      n = Math.ceil(reach / step)
    let lo = Infinity,
      hi = -Infinity
    for (let k = -n; k <= n; k++) {
      const z = level(index, x + ux * ((reach * k) / n), y + uy * ((reach * k) / n))
      lo = Math.min(lo, z)
      hi = Math.max(hi, z)
    }
    return { lo, hi }
  }
  /** Whether (x, y), on bore `i`'s floor at `z`, lies on the edge of the room of the roads on that level: in no bore's deeper than EDGE, nor SHIPPED near another road's carriageway. */
  const onEdge = (x: number, y: number, z: number) => {
    let inside = false
    rooms.within(x, y, (s, d2) => {
      if (inside || past(s, x, y)) return
      const { road, index } = s.data,
        // Where a body touching a wall there stands, as the build reads it (`STANDS`): a vehicle's
        // half length off either way, or a person's radius.
        far = surfaces(index, x, y, s, REACH, REACH),
        close = surfaces(index, x, y, s, PERSON_RADIUS, PERSON_RADIUS),
        lo = Math.min(far.lo, close.lo),
        hi = Math.max(far.hi, close.hi),
        depth = roomOf(road) - Math.sqrt(d2)
      inside =
        lo - z < ONE_LEVEL + LEVEL_MARGIN &&
        z - hi < ONE_LEVEL + LEVEL_MARGIN &&
        (isBored(road) ? depth >= EDGE : depth > -SHIPPED)
    })
    discs.within(x, y, ({ data: { index, room } }, d2) => {
      inside ||=
        room - Math.sqrt(d2) >= EDGE && Math.abs(level(index, x, y) - z) < ONE_LEVEL + LEVEL_MARGIN
    })
    return !inside
  }
  /** The first wall within ON of (x, y) that a body on a floor at `z` meets, if any. */
  const meets = (x: number, y: number, z: number) => {
    let met = false
    near.within(x, y, ({ data: wall }) => {
      met ||= Number.isNaN(wall) || Math.abs(wall - z) < ONE_LEVEL
    })
    return met
  }
  // Each wall with a level by a bore inside the carriageway of a road the body uses on its level, by the bores it stands by.
  const stops = new Map<number, string>()
  for (let w = 0; 4 * w + 3 < walls.length; w++) {
    const wall = levels[w]!
    if (Number.isNaN(wall)) continue
    const ax = walls[4 * w]!,
      ay = walls[4 * w + 1]!,
      bx = walls[4 * w + 2]!,
      by = walls[4 * w + 3]!,
      steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / STOP_STEP))
    for (let k = 0; k <= steps; k++) {
      const x = ax + ((bx - ax) * k) / steps,
        y = ay + ((by - ay) * k) / steps,
        bores: Array<number> = [],
        inside: Array<string> = []
      rooms.within(x, y, (s, d2) => {
        const { road, index } = s.data
        // At its floor's level, or lower for someone on foot, by the highest floor along it.
        const down = level(index, x, y) - wall
        if (
          isBored(road) &&
          (Math.abs(down) < ITS_FLOOR || Math.abs(down - body.sink) < ITS_FLOOR + body.around)
        )
          bores.push(index)
        if (!body.uses(road.cls) || Math.sqrt(d2) >= road.w / 2 - INSIDE || past(s, x, y)) return
        const { lo, hi } = surfaces(index, x, y, s, STOP_STEP, body.reach)
        if (lo - wall < ONE_LEVEL - LEVEL_MARGIN && wall - hi < ONE_LEVEL - LEVEL_MARGIN)
          inside.push(
            `a wall at ${wall.toFixed(1)} m stops ${body.name} on road ${road.id} at ${lo.toFixed(2)}–${hi.toFixed(2)} m by (${x.toFixed(1)}, ${y.toFixed(1)})`,
          )
      })
      for (const b of inside.length === 0 ? [] : bores) if (!stops.has(b)) stops.set(b, inside[0]!)
    }
  }
  return roads.flatMap((r, i) => {
    if (!isBored(r)) return []
    const o = roomOf(r),
      n = r.z.length - 1,
      at = (x: number, y: number) => `at (${x.toFixed(1)}, ${y.toFixed(1)})`
    /** The highest floor of bore `b` a body touching its wall at (x, y) may stand on. */
    const highest = (b: number, x: number, y: number) =>
      Math.max(
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((q) =>
          level(
            b,
            x + body.around * Math.cos((q * Math.PI) / 4),
            y + body.around * Math.sin((q * Math.PI) / 4),
          ),
        ),
      )
    /** The fault at (x, y) of the edge, if any. */
    const fault = (x: number, y: number): string | undefined => {
      const z = level(i, x, y)
      if (
        terrain(x, y) - z <= COVER + LEVEL_MARGIN ||
        !onEdge(x, y, z) ||
        meets(x, y, highest(i, x, y))
      )
        return undefined
      return `${r.cls} tunnel ${r.id}: open under the hill ${at(x, y)}, its floor ${z.toFixed(2)} m`
    }
    /** The fault opening SHORT m or more of `edge` (points in order, a ring's last on to its first), if any: at the stretch's first point. */
    const stretch = (edge: ReadonlyArray<readonly [number, number]>, ring: boolean) => {
      const faults = edge.map(([x, y]) => fault(x, y)),
        // A ring is read from a point that holds, so a stretch across its first point is read whole.
        from = ring ? Math.max(0, faults.indexOf(undefined)) : 0
      let first: number | undefined
      for (let k = 0; k < edge.length; k++) {
        const p = (from + k) % edge.length
        if (faults[p] === undefined) {
          first = undefined
          continue
        }
        first ??= p
        const [x0, y0] = edge[first]!,
          [x1, y1] = edge[p]!
        if (Math.hypot(x1 - x0, y1 - y0) >= SHORT) return faults[first]
      }
      return undefined
    }
    // Each side of the bore, segment after segment, from mouth to mouth or joint.
    const sides = [-1, 1].map(() => [] as Array<readonly [number, number]>),
      edges: Array<readonly [ReadonlyArray<readonly [number, number]>, boolean]> = sides.map(
        (side) => [side, false],
      )
    for (let k = 0; k < n; k++) {
      const ax = r.pts[2 * k]!,
        ay = r.pts[2 * k + 1]!,
        bx = r.pts[2 * k + 2]!,
        by = r.pts[2 * k + 3]!,
        len = Math.hypot(bx - ax, by - ay)
      if (len === 0) continue
      const steps = Math.ceil(len / STEP),
        nx = (-(by - ay) / len) * o,
        ny = ((bx - ax) / len) * o
      for (let s = 0; s <= steps; s++)
        for (const [c, side] of [-1, 1].entries())
          sides[c]!.push([
            ax + ((bx - ax) * s) / steps + side * nx,
            ay + ((by - ay) * s) / steps + side * ny,
          ])
    }
    // Across each of its ends at a joint or on a bore running on through, EDGE past it: its room ends
    // square there.
    for (const [k, j] of [
      [0, 1],
      [n, n - 1],
    ] as const) {
      const x = r.pts[2 * k]!,
        y = r.pts[2 * k + 1]!,
        len = Math.hypot(x - r.pts[2 * j]!, y - r.pts[2 * j + 1]!)
      if (!noMouth(`${x},${y}`) || len === 0) continue
      const ux = (x - r.pts[2 * j]!) / len,
        uy = (y - r.pts[2 * j + 1]!) / len,
        steps = Math.ceil((2 * o) / STEP)
      edges.push([
        Array.from({ length: steps + 1 }, (_, s) => {
          const across = o - (2 * o * s) / steps
          return [x + ux * EDGE - uy * across, y + uy * EDGE + ux * across]
        }),
        false,
      ])
    }
    // Round each vertex where it bends, on its walls, or where it meets other bores, on the joint's
    // disc's edge: no mouth's.
    for (let k = 0; k <= n; k++) {
      const x = r.pts[2 * k]!,
        y = r.pts[2 * k + 1]!,
        joint = (k === 0 || k === n) && (ends.get(`${x},${y}`)?.length ?? 0) > 1
      if ((k === 0 || k === n) && !joint) continue
      const radius = joint ? narrowest(`${x},${y}`) : o,
        steps = Math.ceil((2 * Math.PI * radius) / STEP)
      edges.push([
        Array.from({ length: steps }, (_, s) => {
          const a = (2 * Math.PI * s) / steps
          return [x + radius * Math.cos(a), y + radius * Math.sin(a)]
        }),
        true,
      ])
    }
    for (const [edge, ring] of edges) {
      const f = stretch(edge, ring)
      if (f !== undefined) return [f]
    }
    return stops.has(i) ? [`${r.cls} tunnel ${r.id}: ${stops.get(i)!}`] : []
  })
}

/** How far apart the floor check reads a bore's floor along it and across it, m. */
const ALONG = 1
const ACROSS = 0.5
/**
 * How high over a bore's floor the floor check throws a car's wheel, m: just past the floor's hold
 * (ON_DECK) and just under ONE_LEVEL. The SR445's approach threw a wheel 0.9 m up in a lane at its
 * east mouth, 1.8 m in the kerbs.
 */
const THROWN = [ON_DECK + 0.1, ONE_LEVEL - 0.1]
/**
 * The step off a bore's floor onto the bare hill a car feels, m. Round the bend of Lunigiana's
 * 1326730181 the floor was gone and a car stood on the hill 0.2–0.5 m under it, within ON_DECK.
 */
const ON_HILL = 0.05

/**
 * Where a car or someone on foot on the floor of `roads`' road tunnels stands on anything else,
 * `level` a road's surface by its index (the ground model's `roadLevel`) and `ground` the ground
 * model, read out to EDGE inside its walls every ALONG m along each segment and every ACROSS m across
 * it, and every ACROSS m round each vertex where it bends or meets another bore, short of the lines
 * across each mouth (as the ground model's `pastMouth`):
 * - the ground for a car (`groundZ`) or someone on foot (`footZ`) on the floor's level lies ON_DECK
 *   or more off the floor, so the floor holds no one there (a joint's floors blend within ON_DECK of
 *   each other): it reached ROAD_PAD past the carriageway, and the hill under the bore's top held a
 *   car in its kerbs (issue #265);
 * - either stands on the bare hill ON_HILL m or more off the floor: round the bend of a 4 m path
 *   tunnel near both its mouths (Lunigiana's 1326730181) the floor was gone, and round the outside of
 *   a bend someone on foot stood 9.4 m up on the hill (Cesena's 615269461);
 * - where the hill alone is the ground (`atGrade` its own), standing ON_DECK or more off the floor,
 *   a wheel thrown THROWN m up off the floor lands on the hill: in the SR445's east mouth a wheel
 *   thrown up off the approach climbed the hill 0.2–1 m over the floor. Where a road at grade lies
 *   on the hill there, the wheel lands on the surface nearest it.
 * One line per tunnel, at its first failure; empty when every floor holds.
 */
export const floorFaults = (
  roads: ReadonlyArray<ShippedRoad>,
  level: (road: number, x: number, y: number) => number,
  ground: Pick<Ground, "groundZ" | "footZ" | "atGrade" | "terrainZ">,
): Array<string> => {
  // A bore's end is a mouth to the ground where no other bore ends or runs on through, a building
  // passage going on or not.
  const { noMouth } = boreEnds(roads)
  return roads.flatMap((r, i) => {
    if (!isBored(r)) return []
    const reach = r.w / 2 + BORE_KERB - EDGE,
      n = r.z.length - 1,
      mouth = (k: number) => (k === 0 || k === n) && !noMouth(keyOf(r, k))
    // The lines across each mouth, square to the way in over MOUTH_CHORD m (`chordIn`) and along its
    // end segment, out to the floor's reach either side of the chord: past both the approach's
    // ground lies (`pastMouth`).
    const way = (k: number, j: number) => {
        const dx = r.pts[2 * j]! - r.pts[2 * k]!,
          dy = r.pts[2 * j + 1]! - r.pts[2 * k + 1]!,
          len = Math.hypot(dx, dy)
        return len === 0 ? undefined : ([dx / len, dy / len] as const)
      },
      mouths = [0, n].flatMap((k) => {
        const chord = way(k, chordIn(r.pts, n + 1, k)),
          end = (k === 0 ? r.z.map((_, j) => j) : r.z.map((_, j) => n - j))
            .slice(1)
            .map((j) => way(k, j))
            .find((u) => u !== undefined)
        return mouth(k) && chord !== undefined && end !== undefined
          ? [{ x: r.pts[2 * k]!, y: r.pts[2 * k + 1]!, chord, end }]
          : []
      }),
      past = (x: number, y: number) =>
        mouths.some(
          ({ x: mx, y: my, chord: [ux, uy], end: [ex, ey] }) =>
            (x - mx) * ux + (y - my) * uy <= 0 &&
            (x - mx) * ex + (y - my) * ey <= 0 &&
            Math.abs((x - mx) * uy - (y - my) * ux) <= reach + EDGE + BORE_PAD,
        )
    /** The fault at (x, y) of the floor there at `floor`, if any. */
    const fault = (x: number, y: number, floor: number): string | undefined => {
      const at = `at (${x.toFixed(1)}, ${y.toFixed(1)})`,
        hill = ground.terrainZ(x, y)
      for (const [who, z] of [
        ["a car", ground.groundZ(x, y, floor)],
        ["someone on foot", ground.footZ(x, y, floor)],
      ] as const) {
        const onHill = z === hill && Math.abs(hill - floor) >= ON_HILL
        if (onHill || Math.abs(z - floor) >= ON_DECK)
          return `${r.cls} tunnel ${r.id}: ${who} on its floor at ${floor.toFixed(2)} m stands ${onHill ? "on the hill " : ""}at ${z.toFixed(2)} m ${at}`
      }
      if (Math.abs(hill - floor) < ON_DECK || ground.atGrade(x, y) !== hill) return undefined
      const up = THROWN.find((h) => ground.groundZ(x, y, floor + h) === hill)
      return up === undefined
        ? undefined
        : `${r.cls} tunnel ${r.id}: a wheel thrown ${up.toFixed(1)} m up off its floor at ${floor.toFixed(2)} m lands on the hill at ${hill.toFixed(2)} m ${at}`
    }
    // Across each segment.
    for (let k = 0; k < n; k++) {
      const ax = r.pts[2 * k]!,
        ay = r.pts[2 * k + 1]!,
        bx = r.pts[2 * k + 2]!,
        by = r.pts[2 * k + 3]!,
        len = Math.hypot(bx - ax, by - ay),
        along = Math.ceil(len / ALONG),
        across = Math.ceil((2 * reach) / ACROSS)
      if (len === 0) continue
      for (let s = 0; s < along; s++) {
        const cx = ax + ((bx - ax) * (s + 0.5)) / along,
          cy = ay + ((by - ay) * (s + 0.5)) / along,
          floor = level(i, cx, cy)
        for (let c = 0; c <= across; c++) {
          const off = reach - (2 * reach * c) / across,
            x = cx - ((by - ay) / len) * off,
            y = cy + ((bx - ax) / len) * off,
            f = past(x, y) ? undefined : fault(x, y, floor)
          if (f !== undefined) return [f]
        }
      }
    }
    // Round each vertex where it bends or meets another bore, its floor the road's nearest.
    for (let k = 0; k <= n; k++) {
      if (mouth(k)) continue
      const vx = r.pts[2 * k]!,
        vy = r.pts[2 * k + 1]!
      for (let ring = 1; ring < reach / ACROSS + 1; ring++) {
        const radius = Math.min(ring * ACROSS, reach),
          steps = Math.ceil((2 * Math.PI * radius) / ACROSS)
        for (let s = 0; s < steps; s++) {
          const x = vx + radius * Math.cos((2 * Math.PI * s) / steps),
            y = vy + radius * Math.sin((2 * Math.PI * s) / steps)
          if (past(x, y)) continue
          const f = fault(x, y, level(i, x, y))
          if (f !== undefined) return [f]
        }
      }
    }
    return []
  })
}
