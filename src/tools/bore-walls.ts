// The walls along both sides of every road tunnel's bore (issues #265, #268): walls for the cars and
// for anyone on foot, each at its floor's level, BORE_KERB past its carriageway, where the renderer
// draws the bore's walls (`boreOf` in src/render/mouths/shapes.ts). Before, none stood there: a car past the kerbs met the hill
// over the tunnel with its body's corners, metres deep, and was stopped dead or thrown back out of
// the mouth. The walls are the edge of the room the bores leave on their floor's level: along each
// segment's sides, round the outside of each bend and round each joint or fork of bores, opened
// wherever a road on that level reaches them (a bore's room out to its walls, another road's
// carriageway: the inside of a bend, a junction in the tunnel, the next bore at a joint, a ramp
// beside it, as a garage's are drawn) and wherever the hill over them stands COVER or less over the
// floor, where no wall is drawn either (a way OSM draws on out of its hill). A wall ends at a
// mouth, where the bore's room ends, and where only a building passage goes on, as the floor does.
// A road's room ends square where it ends on a road running on through, and a bore's at a joint of
// bores, whose disc out to the narrowest one's walls joins them: the round end of a wide bore
// ending on a narrower one opened the narrower one's far wall onto the hill, or its walls past the
// joint. A bore ending at a joint or on another running on through is walled across its end, which
// the others' rooms open: ending at a slant on a narrower one, its walls ended past the narrower
// one's.
import { Ops } from "@typeonce/ritmo-math"

import { BORE_KERB, isBored, ONE_LEVEL } from "../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../sim/tuning.ts"
import { VEHICLES } from "../sim/vehicles.ts"
import type { RoadF } from "./features.ts"
import { grownBox, lineBox, nearBoxes, r1 } from "./geometry.ts"
import { segIndex } from "./spatial-index.ts"
import { LEVEL_STEP, opened, pushLevelled } from "./wall-pieces.ts"
import type { Levelled } from "./walls.ts"

/**
 * A wall stands where the hill over it stands more than this over its floor, m: the bore's walls are
 * drawn this far under the hill (`UNDER` in src/render/mouths/shapes.ts), so under a lower one they would
 * stand no higher than the floor.
 */
export const COVER = 0.25
/**
 * How far under a bore's floor its walls for walkers stand, m, at most (`sunk`). A body meets a wall within ONE_LEVEL of its
 * level (`meets` in src/sim/body.ts), and a wall stands only where the hill over it is more than COVER over the floor: so
 * they stop whoever is on the floor and nobody on the hill, however shallow. On the floor's own level they stopped
 * someone 0.7 m over it, on the grass by the mouth of an underpass. Over a road that they would reach down to there
 * (`below`), they keep the floor's.
 */
export const WALK_SINK = ONE_LEVEL - COVER
/**
 * How far from a wall a body that meets it may stand along its road, m: half the longest model's
 * length (the bus's, 5.4 m), as its level is read at its middle (`meets` in src/sim/body.ts). A
 * wall in a road's carriageway stops a car on it wherever the road within this of it is on the
 * wall's level: on a ramp, metres short of where the road beside it comes onto the wall's level.
 */
export const REACH = Math.max(...Object.values(VEHICLES).map((v) => v.length)) / 2
/** Where along its road from a wall a body that touches it stands, m: a vehicle up to REACH off either way, someone on foot their radius. */
const STANDS = [-REACH, -PERSON_RADIUS, 0, PERSON_RADIUS, REACH]
/** How far apart a wall is read for a road under it, m. */
const BELOW_READ = 0.5
/** A point this near the edge of a bore's room (m) is on it, not in it: its own bore leaves its wall standing, its ends on 0.1 m. */
const SLACK = 0.15
/** A bend's or a joint's arc is drawn in chords of at most this angle, rad: under 1% of its radius inside it, 4 cm in a 4.5 m room. */
const ARC = Math.PI / 12

/** The bore walls (`Levelled`, each level for the cars), and each one's level for anyone on foot, m a.s.l. */
export interface BoreWalls extends Levelled {
  readonly onFoot: Array<number>
}

/** A wall line to open: flat (x, y) points. */
interface Line {
  readonly kind: "wall"
  readonly pts: Array<number>
}

/** Half the 0.1 m a level is read to, m. */
const HAIR = 0.05
/**
 * The level for walkers of the wall a-b, to 0.1 m: they meet it up to ONE_LEVEL over it, which lies COVER over the highest
 * `floor` anyone touching the wall may stand on, along it and a person's radius past its ends, or just under the lowest
 * `terrain` over it, a radius off either side, where that is lower, but never under that floor: on a steep floor under
 * little cover the two lie that near.
 */
const sunk = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  floor: (x: number, y: number) => number,
  terrain: (x: number, y: number) => number,
): number => {
  const len = Math.hypot(bx - ax, by - ay) || 1,
    ux = (bx - ax) / len,
    uy = (by - ay) / len,
    reads = Math.ceil((len + 2 * PERSON_RADIUS) / PERSON_RADIUS)
  let top = -Infinity,
    hill = Infinity
  for (let k = 0; k <= reads; k++) {
    const along = ((len + 2 * PERSON_RADIUS) * k) / reads - PERSON_RADIUS,
      x = ax + ux * along,
      y = ay + uy * along,
      z = floor(x, y)
    top = Math.max(top, z)
    for (const off of [-PERSON_RADIUS, 0, PERSON_RADIUS]) {
      const over = terrain(x - uy * off, y + ux * off)
      // Where it stands COVER or less over the floor, by a mouth, no wall does.
      if (over - z > COVER) hill = Math.min(hill, over)
    }
  }
  return r1(top + Math.min(COVER, Math.max(HAIR, hill - top - HAIR)) - ONE_LEVEL)
}

/** The points round (cx, cy) at radius `r`, from angle `from` (rad) turning `by`, in chords of ARC at most. */
const arc = (cx: number, cy: number, r: number, from: number, by: number): Line => {
  const steps = Math.max(1, Math.ceil(Math.abs(by) / ARC)),
    pts: Array<number> = []
  for (let s = 0; s <= steps; s++) {
    const a = from + (by * s) / steps
    pts.push(cx + r * Ops.cos(a), cy + r * Ops.sin(a))
  }
  return { kind: "wall", pts }
}

/**
 * The bore walls of every road tunnel of `roads` (`isBored`), `level` a road's surface by its index
 * (`roadLevel` in src/sim/map/ground-model.ts, on their shipped lines) and `terrain` the ground's:
 * flat (ax, ay, bx, by) pieces BORE_KERB past each bore's carriageway, round its bends and joints
 * and across its ends on a bore running on through, as `pushLevelled` cuts them, along which its
 * floor rises LEVEL_STEP at most, and each one's level, its floor at its middle to 0.1 m (lower for walkers: `sunk`). A wall
 * opens wherever a road's room reaches it (a bore's out to its walls, SLACK short of them, another
 * road's carriageway, each ending square where it ends on a road running on through) with its
 * surface within REACH of there along it within ONE_LEVEL + LEVEL_STEP of the floor (read at the
 * point and at STANDS along the room's segment), and wherever the terrain over it stands
 * COVER or less over the floor.
 */
export const boreWalls = (
  roads: ReadonlyArray<RoadF>,
  level: (road: number, x: number, y: number) => number,
  terrain: (x: number, y: number) => number,
): BoreWalls => {
  // The bores ending at each place (a joint where two or more do, a loop's own ends among them), and
  // where one runs on through.
  const ends = new Map<string, Array<number>>(),
    bored = new Set(
      roads.flatMap((r) => (isBored(r) ? r.pts.slice(1, -1).map(({ x, y }) => `${x},${y}`) : [])),
    )
  roads.forEach((r, i) => {
    if (!isBored(r)) return
    for (const { x, y } of [r.pts[0]!, r.pts.at(-1)!])
      ends.set(`${x},${y}`, [...(ends.get(`${x},${y}`) ?? []), i])
  })
  /** Whether bore end (x, y) is no mouth: a joint of bores, or on a bore running on through. */
  const noMouth = (x: number, y: number) =>
    bored.has(`${x},${y}`) || (ends.get(`${x},${y}`)?.length ?? 0) > 1
  /** The narrowest of the bores ending at joint `at`: their walls' offset, m. */
  const narrowest = (at: ReadonlyArray<number>) =>
    Math.min(...at.map((j) => roads[j]!.w / 2 + BORE_KERB))
  // Every road's room near a bore, by its index, and which of its segment's ends are the road's own
  // ends where its room ends square (`a` 1, `b` 2): on a road running on through, and a bore's at a
  // joint of bores, whose rooms the joint's disc joins round.
  const through = new Set(roads.flatMap((r) => r.pts.slice(1, -1).map(({ x, y }) => `${x},${y}`))),
    square = (r: RoadF, k: number) => {
      const { x, y } = r.pts[k]!
      return through.has(`${x},${y}`) || (isBored(r) && noMouth(x, y))
    }
  const near = nearBoxes(
      roads.flatMap((r) => (isBored(r) ? [grownBox(lineBox(r.pts), r.w / 2 + BORE_KERB + 1)] : [])),
    ),
    rooms = segIndex<{ readonly j: number; readonly ends: number }>()
  roads.forEach((r, i) => {
    const room = isBored(r) ? r.w / 2 + BORE_KERB - SLACK : r.w / 2
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k]!,
        b = r.pts[k + 1]!
      if (a.x === b.x && a.y === b.y) continue
      if (
        near(
          Math.min(a.x, b.x) - room,
          Math.min(a.y, b.y) - room,
          Math.max(a.x, b.x) + room,
          Math.max(a.y, b.y) + room,
        )
      )
        rooms.add(a.x, a.y, b.x, b.y, room, {
          j: i,
          ends:
            (k === 0 && square(r, 0) ? 1 : 0) |
            (k + 2 === r.pts.length && square(r, k + 1) ? 2 : 0),
        })
    }
  })
  // Each joint of bores' disc, out to the narrowest one's walls (SLACK short): the room round the
  // outside of its bend. Round ends out to each one's own walls reached past the narrower one's: an
  // 11 m bore on into a 6 m one opened the narrow one's walls for 4.5 m past the joint.
  const discs = segIndex<number>()
  for (const [key, at] of ends) {
    if (at.length < 2) continue
    const [x, y] = key.split(",").map(Number) as [number, number]
    discs.add(x, y, x, y, narrowest(at) - SLACK, at[0]!)
  }
  /** Whether a road within a level of a wall WALK_SINK under `z`, but not of one at `z`, runs under the wall a-b. */
  const below = (ax: number, ay: number, bx: number, by: number, z: number) => {
    const reads = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / BELOW_READ))
    for (let k = 0; k <= reads; k++) {
      const x = ax + ((bx - ax) * k) / reads,
        y = ay + ((by - ay) * k) / reads
      let under = false
      rooms.within(x, y, ({ data: { j } }) => {
        const down = z - level(j, x, y)
        under ||= down >= ONE_LEVEL && down < ONE_LEVEL + WALK_SINK + LEVEL_STEP
      })
      if (under) return true
    }
    return false
  }
  const walls: Array<number> = [],
    levels: Array<number> = [],
    onFoot: Array<number> = []
  roads.forEach((r, i) => {
    if (!isBored(r)) return
    const o = r.w / 2 + BORE_KERB,
      lines: Array<Line> = [],
      pts = r.pts.filter((p, k) => k === 0 || p.x !== r.pts[k - 1]!.x || p.y !== r.pts[k - 1]!.y),
      heading = pts.slice(1).map((b, k) => Ops.atan2(b.y - pts[k]!.y, b.x - pts[k]!.x))
    heading.forEach((h, k) => {
      const a = pts[k]!,
        b = pts[k + 1]!,
        len = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2),
        nx = (-(b.y - a.y) / len) * o,
        ny = ((b.x - a.x) / len) * o
      for (const side of [-1, 1])
        lines.push({
          kind: "wall",
          pts: [a.x + side * nx, a.y + side * ny, b.x + side * nx, b.y + side * ny],
        })
      // Round the outside of the bend at b, from this segment's side to the next one's.
      const next = heading[k + 1]
      if (next === undefined) return
      const turn = Ops.atan2(Ops.sin(next - h), Ops.cos(next - h))
      if (turn !== 0) lines.push(arc(b.x, b.y, o, h - Math.sign(turn) * (Math.PI / 2), turn))
    })
    // Across each of its ends at a joint or on a bore running on through, SLACK past it, as its sides
    // stand SLACK out of its room: on a narrower one, its room's square end runs past the narrower
    // one's walls on either side, at a slant or in line.
    for (const [k, j] of [
      [0, 1],
      [pts.length - 1, pts.length - 2],
    ] as const) {
      const { x, y } = pts[k]!,
        from = pts[j]
      if (from === undefined || !noMouth(x, y)) continue
      const len = Math.sqrt((x - from.x) ** 2 + (y - from.y) ** 2),
        ux = (x - from.x) / len,
        uy = (y - from.y) / len,
        cx = x + ux * SLACK,
        cy = y + uy * SLACK
      lines.push({ kind: "wall", pts: [cx - uy * o, cy + ux * o, cx + uy * o, cy - ux * o] })
    }
    // Round each joint or fork of bores it is the first of, on its disc's edge, once (a loop's two
    // ends are one joint): the outside of its bend.
    for (const key of new Set([pts[0]!, pts.at(-1)!].map(({ x, y }) => `${x},${y}`))) {
      const at = ends.get(key)!
      if (at.length < 2 || at[0] !== i) continue
      const [x, y] = key.split(",").map(Number) as [number, number]
      lines.push(arc(x, y, narrowest(at), 0, 2 * Math.PI))
    }
    const floor = (x: number, y: number) => level(i, x, y)
    const pieces = opened(lines, (x, y) => {
      const z = floor(x, y)
      if (terrain(x, y) - z <= COVER) return true
      let open = false
      rooms.within(x, y, ({ ax, ay, bx, by, data: { j, ends } }) => {
        if (open) return
        const len = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2),
          u = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (len * len)
        if (((ends & 1) !== 0 && u < 0) || ((ends & 2) !== 0 && u > 1)) return
        const ux = (bx - ax) / len,
          uy = (by - ay) / len,
          near = STANDS.map((a) => level(j, x + ux * a, y + uy * a))
        open =
          Math.min(...near) - z < ONE_LEVEL + LEVEL_STEP &&
          z - Math.max(...near) < ONE_LEVEL + LEVEL_STEP
      })
      discs.within(x, y, ({ ax, ay, data: j }) => {
        open ||= Math.abs(level(j, ax, ay) - z) < ONE_LEVEL + LEVEL_STEP
      })
      return open
    })
    pushLevelled(walls, levels, pieces, floor)
    for (let w = onFoot.length; w < levels.length; w++) {
      const [ax, ay, bx, by] = walls.slice(4 * w, 4 * w + 4) as [number, number, number, number],
        z = levels[w]!
      onFoot.push(below(ax, ay, bx, by, z) ? z : sunk(ax, ay, bx, by, floor, terrain))
    }
  })
  return { walls, levels, onFoot }
}
