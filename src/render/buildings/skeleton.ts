/**
 * The straight skeleton of a footprint: every wall moves in at one speed, each corner along the line
 * halfway between its two walls, until walls meet (in a hip or a ridge) or a corner runs into a wall
 * across the footprint and parts it in two. A roof rising from each wall at one pitch has its hips
 * and ridges there, and each wall's slope is that wall's face. What happens at one time is settled
 * together: corners that meet become one, and a corner on a wall parts the outline there. The result
 * is checked before it is returned (`checked`): a footprint it cannot settle has none.
 *
 * @module render/buildings/skeleton
 */
import { signedArea } from "../../tools/geometry.ts"

/** A point of a skeleton: map x and y, m, and how far the walls had moved in when it formed, m: its height over the eaves at a pitch of 1. */
export type Knot = readonly [number, number, number]

/** A footprint's skeleton. */
export interface Skeleton {
  readonly knots: ReadonlyArray<Knot>
  /** Each wall's face, the ring's k-th from its corner k: indices into `knots`, anticlockwise from the wall's two ends; none for a wall too short to have one. */
  readonly faces: ReadonlyArray<ReadonlyArray<number>>
  /** The highest knot's height at a pitch of 1, m. */
  readonly peak: number
}

/** Points nearer than this are one, m; a wall shorter has no face. */
const EPS = 1e-5
/** How far a knot may lie off its face's plane, m, and by what share of the footprint's area the faces' areas may add up to more or less. */
const TRUE = { off: 1e-4, area: 1e-6 } as const
/** The most events a wall may take part in before the skeleton is given up. */
const EVENTS = 20
/** Events this near in time are one, m of the walls' way: what floating point leaves between corners meeting at one point. */
const AT_ONCE = 1e-7

type Point = readonly [number, number]

/** A wall, as an anticlockwise footprint's edge: its way (dx, dy), its inward normal (nx, ny), and its line n · p = c. */
interface Wall {
  readonly dx: number
  readonly dy: number
  readonly nx: number
  readonly ny: number
  readonly c: number
}

/** A corner of the moving outline: at (x, y) at time t0, moving at (vx, vy), between the walls `ein` before it and `eout` after it, from the knot `knot`. */
interface Corner {
  readonly x: number
  readonly y: number
  readonly t0: number
  readonly vx: number
  readonly vy: number
  readonly ein: number
  readonly eout: number
  readonly knot: number
  /** Whether its walls turn right, inward, so that it may run into a wall across. */
  readonly reflex: boolean
}

/** When a corner reaches the line of the wall `wall`, and how fast it closes on it (negative). */
interface Hit {
  readonly when: number
  readonly wall: number
  readonly closing: number
}

/** One closed piece of the moving outline, anticlockwise, the time of each corner's next event, and of the first. */
interface Loop {
  readonly corners: ReadonlyArray<Corner>
  readonly due: ReadonlyArray<number>
  readonly next: number
}

/** One run of the outline through a group of corners that meet: it comes in along wall `ein` and leaves along `eout`. */
interface Passage {
  readonly group: number
  readonly ein: number
  readonly eout: number
  /** The corner it is, where it is the one corner of a group nothing else reached. */
  readonly corner?: Corner
}

/** The ring `ring` with its first point at the origin, anticlockwise, each point with the ring's edge from it, and none within EPS of the one before. */
const prepared = (ring: ReadonlyArray<number>) => {
  const n = ring.length / 2,
    local = Array.from({ length: n }, (_, k): Point => [
      ring[2 * k]! - ring[0]!,
      ring[2 * k + 1]! - ring[1]!,
    ]),
    turned = signedArea(local) < 0,
    pts: Array<Point> = [],
    of: Array<number> = []
  for (let i = 0; i < n; i++) {
    const k = turned ? n - 1 - i : i,
      p = local[k]!,
      last = pts.at(-1),
      edge = turned ? (k + n - 1) % n : k
    // A point on top of the one before: the wall from it is the one from that.
    if (last !== undefined && Math.hypot(p[0] - last[0], p[1] - last[1]) < EPS)
      of[of.length - 1] = edge
    else {
      pts.push(p)
      of.push(edge)
    }
  }
  while (
    pts.length > 1 &&
    Math.hypot(pts[0]![0] - pts.at(-1)![0], pts[0]![1] - pts.at(-1)![1]) < EPS
  ) {
    pts.pop()
    of.pop()
  }
  return { pts, of }
}

/** The straight skeleton of the flat ring `ring`, either way round; undefined where it cannot be settled (an outline crossing itself, a spike). */
export const skeletonOf = (ring: ReadonlyArray<number>): Skeleton | undefined => {
  const { pts, of } = prepared(ring),
    m = pts.length
  if (m < 3 || signedArea(pts) < EPS) return undefined
  const walls = pts.map(([ax, ay], k): Wall => {
    const [bx, by] = pts[(k + 1) % m]!,
      len = Math.hypot(bx - ax, by - ay),
      [dx, dy] = [(bx - ax) / len, (by - ay) / len]
    return { dx, dy, nx: -dy, ny: dx, c: -dy * ax + dx * ay }
  })
  const knots: Array<Knot> = pts.map(([x, y]) => [x, y, 0]),
    // Each wall's face's edges, as pairs of knots, each the way the face runs round.
    edges: Array<Array<readonly [number, number]>> = walls.map((_, k) => [[k, (k + 1) % m]])
  /** A corner where `ein` meets `eout` at (x, y) at time t; undefined where they double back. */
  const corner = (x: number, y: number, t: number, ein: number, eout: number, knot: number) => {
    const a = walls[ein]!,
      b = walls[eout]!,
      sx = a.nx + b.nx,
      sy = a.ny + b.ny,
      // 1 + a · b, the form that keeps its digits when the walls nearly double back.
      h = (sx * sx + sy * sy) / 2
    if (h < 1e-9) return undefined
    const reflex = a.dx * b.dy - a.dy * b.dx < 0
    return { x, y, t0: t, vx: sx / h, vy: sy / h, ein, eout, knot, reflex } satisfies Corner
  }
  /** `c`'s path, from its knot to `knot`, between its two walls' faces. */
  const ends = (c: Corner, knot: number) => {
    if (c.knot === knot) return
    edges[c.ein]!.push([c.knot, knot])
    edges[c.eout]!.push([knot, c.knot])
  }
  const first: Array<Corner> = []
  for (let k = 0; k < m; k++) {
    const c = corner(pts[k]![0], pts[k]![1], 0, (k + m - 1) % m, k, k)
    if (c === undefined) return undefined
    first.push(c)
  }

  // Room the events reuse, grown to the largest loop: each corner's (x, y) at the event's time, its
  // group in a union-find, the groups' sums, sizes and knots, and each wall's corners in the loop.
  let room = 0,
    X = new Float64Array(0),
    Y = new Float64Array(0),
    CX = new Float64Array(0),
    CY = new Float64Array(0),
    PARENT = new Int32Array(0),
    SIZE = new Int32Array(0),
    KNOT = new Int32Array(0),
    AFTER = new Int32Array(0),
    LANDING = new Uint8Array(0),
    LANDS = new Uint8Array(0)
  const roomFor = (count: number) => {
      if (count <= room) return
      room = 2 * count
      X = new Float64Array(room)
      Y = new Float64Array(room)
      CX = new Float64Array(room)
      CY = new Float64Array(room)
      PARENT = new Int32Array(room)
      SIZE = new Int32Array(room)
      KNOT = new Int32Array(room)
      AFTER = new Int32Array(room)
      LANDING = new Uint8Array(room)
      LANDS = new Uint8Array(room)
    },
    /** Each wall's last corner in the loop, -1 for none, the others before it through AFTER. */
    HEAD = new Int32Array(m).fill(-1),
    /** Walls already counted while a corner's hits are worked out. */
    MARK = new Uint8Array(m)
  /** Puts the corners of `loop` where they are at time `t` in X and Y. */
  const place = (loop: ReadonlyArray<Corner>, t: number) => {
    roomFor(loop.length)
    for (let i = 0; i < loop.length; i++) {
      const c = loop[i]!
      X[i] = c.x + c.vx * (t - c.t0)
      Y[i] = c.y + c.vy * (t - c.t0)
    }
  }

  /** When the reflex corner `c` reaches the line of each wall of its loop `loop` ahead of it, soonest first: its path alone sets these, and its loop only loses walls, so each corner works them out once, in its first loop. */
  const hits = new Map<Corner, ReadonlyArray<Hit>>(),
    hitsOf = (c: Corner, loop: ReadonlyArray<Corner>): ReadonlyArray<Hit> => {
      let list = hits.get(c)
      if (list === undefined) {
        const found: Array<Hit> = []
        for (const { eout: wall } of loop) {
          if (MARK[wall] === 1) continue
          MARK[wall] = 1
          const w = walls[wall]!,
            closing = w.nx * c.vx + w.ny * c.vy - 1,
            ahead = w.nx * c.x + w.ny * c.y - w.c - c.t0
          if (closing < 0 && ahead > 0) found.push({ when: c.t0 + ahead / -closing, wall, closing })
        }
        for (const { eout } of loop) MARK[eout] = 0
        list = found.sort((a, b) => a.when - b.when)
        hits.set(c, list)
      }
      return list
    }
  /** How far along the wall `across` the corner `k` stands at time `when`. */
  const along = (across: Wall, k: Corner, when: number) =>
    across.dx * (k.x + k.vx * (when - k.t0)) + across.dy * (k.y + k.vy * (when - k.t0))

  /** `corners` and the times of their next events after `t`: an event nearer than EPS would have been settled at `t`. */
  const loopOf = (corners: ReadonlyArray<Corner>, t: number): Loop => {
    const count = corners.length,
      due: Array<number> = []
    place(corners, t)
    for (let i = 0; i < count; i++) due.push(Number.POSITIVE_INFINITY)
    for (let i = 0; i < count; i++) {
      const c = corners[i]!,
        j = (i + 1) % count,
        d = corners[j]!,
        w = walls[c.eout]!,
        len = w.dx * (X[j]! - X[i]!) + w.dy * (Y[j]! - Y[i]!),
        rate = w.dx * (d.vx - c.vx) + w.dy * (d.vy - c.vy)
      // The wall after it shrinks to nothing.
      if (rate < 0 && len > EPS) {
        const when = t + len / -rate
        due[i] = Math.min(due[i]!, when)
        due[j] = Math.min(due[j]!, when)
      }
    }
    // Where each wall of the loop runs from: a wall parted by a corner runs on in two loops.
    for (let a = 0; a < count; a++) {
      const { eout } = corners[a]!
      AFTER[a] = HEAD[eout]!
      HEAD[eout] = a
    }
    for (let i = 0; i < count; i++) {
      const c = corners[i]!
      if (!c.reflex) continue
      // It runs into a wall across: the first line it reaches where that wall still runs.
      search: for (const { when, wall, closing } of hitsOf(c, corners)) {
        if (when >= due[i]!) break
        if ((when - t) * -closing <= EPS) continue
        const across = walls[wall]!,
          s = along(across, c, when)
        for (let a = HEAD[wall]!; a >= 0; a = AFTER[a]!) {
          const b = (a + 1) % count
          if (a === i || b === i) continue
          if (
            s >= along(across, corners[a]!, when) - EPS &&
            s <= along(across, corners[b]!, when) + EPS
          ) {
            due[i] = when
            break search
          }
        }
      }
    }
    for (const { eout } of corners) HEAD[eout] = -1
    let next = Number.POSITIVE_INFINITY
    for (const when of due) next = Math.min(next, when)
    return { corners, due, next }
  }

  /** The corners of `loop` at time `t`, its events settled: the loops they leave, or undefined where they cannot be. */
  const settle = ({ corners: loop, due }: Loop, t: number): Array<Array<Corner>> | undefined => {
    const count = loop.length
    place(loop, t)
    for (let i = 0; i < count; i++) {
      const c = loop[i]!
      PARENT[i] = i
      // A reflex corner due now may meet any other corner, or land on a wall.
      LANDING[i] = c.reflex && due[i]! <= t + AT_ONCE ? 1 : 0
    }
    const find = (i: number): number => {
        while (PARENT[i] !== i) i = PARENT[i] = PARENT[PARENT[i]!]!
        return i
      },
      join = (i: number, j: number) => {
        PARENT[find(i)] = find(j)
      },
      near = (i: number, j: number) => (X[i]! - X[j]!) ** 2 + (Y[i]! - Y[j]!) ** 2 < EPS * EPS
    // Whether a group holds corners that are not neighbours, so that the outline may pass it twice.
    let apart = false
    // Neighbours meet where their wall shrinks to nothing; any other two only where one is reflex.
    for (let i = 0; i < count; i++) {
      if (near(i, (i + 1) % count)) join(i, (i + 1) % count)
      if (LANDING[i] === 1)
        for (let j = 0; j < count; j++)
          if (j !== i && near(i, j)) {
            join(i, j)
            apart ||= j !== (i + 1) % count && i !== (j + 1) % count
          }
    }
    // A group with a reflex corner that lands on a wall across parts it there.
    let touches = new Map<number, Array<{ readonly s: number; readonly group: number }>>()
    // Each group by its first corner, in the outline's order.
    const groups: Array<number> = []
    for (let again = true; again;) {
      again = false
      touches = new Map()
      CX.fill(0, 0, count)
      CY.fill(0, 0, count)
      SIZE.fill(0, 0, count)
      LANDS.fill(0, 0, count)
      groups.length = 0
      for (let i = 0; i < count; i++) {
        const g = find(i)
        if (SIZE[g] === 0) groups.push(g)
        CX[g]! += X[i]!
        CY[g]! += Y[i]!
        SIZE[g]!++
        if (LANDING[i] === 1) LANDS[g] = 1
      }
      for (const g of groups) {
        CX[g]! /= SIZE[g]!
        CY[g]! /= SIZE[g]!
      }
      search: for (const g of groups) {
        if (LANDS[g] === 0) continue
        const [cx, cy] = [CX[g]!, CY[g]!]
        for (let i = 0; i < count; i++) {
          const j = (i + 1) % count
          if (find(i) === g || find(j) === g) continue
          const [ax, ay, bx, by] = [X[i]!, Y[i]!, X[j]!, Y[j]!]
          if (
            cx < Math.min(ax, bx) - EPS ||
            cx > Math.max(ax, bx) + EPS ||
            cy < Math.min(ay, by) - EPS ||
            cy > Math.max(ay, by) + EPS
          )
            continue
          const len = Math.hypot(bx - ax, by - ay)
          if (len < EPS) continue
          const s = ((cx - ax) * (bx - ax) + (cy - ay) * (by - ay)) / len,
            off = Math.abs((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / len
          if (off > EPS || s < -EPS || s > len + EPS) continue
          if (s <= EPS || s >= len - EPS) {
            join(g, s <= EPS ? i : j)
            apart = again = true
            break search
          }
          touches.set(i, [...(touches.get(i) ?? []), { s, group: g }])
        }
      }
    }
    if (touches.size === 0 && groups.length === count) return [[...loop]]
    const touched =
        touches.size === 0
          ? undefined
          : new Set([...touches.values()].flat().map(({ group }) => group)),
      busy = (g: number) => SIZE[g]! > 1 || touched?.has(g) === true,
      knot = (g: number) => {
        if (KNOT[g] === -1) KNOT[g] = knots.push([CX[g]!, CY[g]!, t]) - 1
        return KNOT[g]!
      }
    KNOT.fill(-1, 0, count)
    for (let i = 0; i < count; i++) if (busy(find(i))) ends(loop[i]!, knot(find(i)))
    // The outline's stops, each corner and where a group lands on a wall, from one that follows a
    // stop of another group; none where the whole loop is one group.
    const stops: Array<Passage> =
        touches.size === 0
          ? []
          : loop.flatMap((c, i) => [
              { group: find(i), ein: c.ein, eout: c.eout, corner: c },
              ...(touches.get(i) ?? [])
                .toSorted((a, b) => a.s - b.s)
                .map(({ group }) => ({ group, ein: c.eout, eout: c.eout })),
            ]),
      stopCount = touches.size === 0 ? count : stops.length,
      stopAt = (k: number): Passage => {
        if (touches.size > 0) return stops[k]!
        const c = loop[k]!
        return { group: find(k), ein: c.ein, eout: c.eout, corner: c }
      },
      groupAt = (k: number) => (touches.size === 0 ? find(k) : stops[k]!.group)
    let start = -1
    for (let k = 0; k < stopCount && start < 0; k++)
      if (groupAt(k) !== groupAt((k + stopCount - 1) % stopCount)) start = k
    if (start < 0) return []
    // Its passages, each run of stops through one group as one.
    const passages: Array<Passage> = []
    for (let k = 0; k < stopCount; k++) {
      const at = (start + k) % stopCount,
        group = groupAt(at),
        last = passages.at(-1)
      if (last?.group === group) {
        const { eout } = touches.size === 0 ? loop[at]! : stops[at]!
        passages[passages.length - 1] = { ...last, eout }
      } else {
        const stop = stopAt(at)
        passages.push(busy(group) ? { ...stop, corner: undefined } : stop)
      }
    }
    // A group the outline passes through twice parts it in two, each keeping one way in and one out.
    const parts: Array<ReadonlyArray<Passage>> = [],
      cut = (ps: ReadonlyArray<Passage>): void => {
        // The first passage the outline comes back to, and where it does first.
        const seen = new Map<number, number>()
        let [i, j] = [ps.length, -1]
        for (const [k, { group }] of ps.entries()) {
          const first = seen.get(group)
          if (first === undefined) seen.set(group, k)
          else if (first < i) [i, j] = [first, k]
        }
        if (j < 0) {
          parts.push(ps)
          return
        }
        cut([{ ...ps[i]!, ein: ps[j]!.ein }, ...ps.slice(i + 1, j)])
        cut([{ ...ps[j]!, ein: ps[i]!.ein }, ...ps.slice(j + 1), ...ps.slice(0, i)])
      }
    // Groups of neighbours alone, and no landing on a wall, pass through once.
    if (apart || touches.size > 0) cut(passages)
    else parts.push(passages)
    const loops: Array<Array<Corner>> = []
    for (const part of parts) {
      const ps = part.some(({ ein, eout }) => ein === eout)
          ? part.filter(({ ein, eout }) => ein !== eout)
          : part,
        xy = (k: number): Point => {
          const { group, corner: c } = ps[k]!
          return c === undefined
            ? [CX[group]!, CY[group]!]
            : [c.x + c.vx * (t - c.t0), c.y + c.vy * (t - c.t0)]
        }
      let [area, round] = [0, 0]
      for (let k = 0; k < ps.length; k++) {
        const [x, y] = xy(k),
          [nx, ny] = xy((k + 1) % ps.length)
        area += x * ny - nx * y
        round += Math.hypot(nx - x, ny - y)
      }
      area /= 2
      if (area < -EPS * round) return undefined
      if (ps.length >= 3 && area > EPS * round) {
        const corners = ps.map(
          ({ group, ein, eout, corner: c }) =>
            c ?? corner(CX[group]!, CY[group]!, t, ein, eout, knot(group)),
        )
        if (corners.includes(undefined)) return undefined
        loops.push(corners as Array<Corner>)
        continue
      }
      // A part with no area left is a ridge: its corners end, and its walls' faces close along it.
      const knotsOf = ps.map(({ group, corner: c }, k) => {
        if (c === undefined) return knot(group)
        const end = knots.push([...xy(k), t]) - 1
        ends(c, end)
        return end
      })
      for (const [k, { eout }] of ps.entries()) {
        const [a, b] = [knotsOf[(k + 1) % ps.length]!, knotsOf[k]!]
        if (a !== b) edges[eout]!.push([a, b])
      }
    }
    return loops
  }

  let loops: Array<Loop> = [loopOf(first, 0)]
  for (let step = 0; loops.length > 0; step++) {
    let t = Number.POSITIVE_INFINITY
    for (const { next } of loops) t = Math.min(t, next)
    if (step > EVENTS * m || !Number.isFinite(t)) return undefined
    const settled: Array<Loop> = []
    for (const loop of loops) {
      if (loop.next > t) {
        settled.push(loop)
        continue
      }
      const parts = settle(loop, t)
      if (parts === undefined) return undefined
      for (const part of parts) settled.push(loopOf(part, t))
    }
    loops = settled
  }
  return checked(pts, walls, knots, edges, of, ring)
}

/** The faces of the walls `walls` of the anticlockwise ring `pts`, chained from their `edges`, each wall's by the edge `of` the flat ring `ring` it lies on, back in `ring`'s place; undefined unless every face closes, lies in its wall's plane and runs anticlockwise, and their areas add up to the footprint's. */
const checked = (
  pts: ReadonlyArray<Point>,
  walls: ReadonlyArray<Wall>,
  knots: ReadonlyArray<Knot>,
  edges: ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  of: ReadonlyArray<number>,
  ring: ReadonlyArray<number>,
): Skeleton | undefined => {
  const faces: Array<Array<number>> = Array.from({ length: ring.length / 2 }, () => [])
  let covered = 0
  for (const [k, wall] of walls.entries()) {
    const next = new Map<number, number>()
    for (const [a, b] of edges[k]!) {
      if (next.has(a)) return undefined
      next.set(a, b)
    }
    const face = [k]
    for (let at = next.get(k); at !== k; at = next.get(at)) {
      if (at === undefined || face.length > next.size) return undefined
      face.push(at)
    }
    if (face.length !== next.size) return undefined
    for (const at of face) {
      const [x, y, t] = knots[at]!
      if (Math.abs(wall.nx * x + wall.ny * y - wall.c - t) > TRUE.off) return undefined
    }
    const area = signedArea(face.map((at) => [knots[at]![0], knots[at]![1]]))
    if (area < -TRUE.area) return undefined
    covered += area
    faces[of[k]!] = face
  }
  const whole = signedArea(pts)
  if (Math.abs(covered - whole) > TRUE.area * whole + EPS) return undefined
  return {
    knots: knots.map(([x, y, t]) => [x + ring[0]!, y + ring[1]!, t]),
    faces,
    peak: Math.max(...knots.map(([, , t]) => t)),
  }
}
