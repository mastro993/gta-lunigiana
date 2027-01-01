// The walls round the rail bridges' decks. No rail deck is ground anyone stands on (the game's
// ground holds no rail deck, src/sim/map/ground-model.ts), so someone walking the track onto a
// bridge stepped off its end onto the ground under it, the figure sinking through the drawn deck,
// and someone beside the track, or coming round an end's tip, stepped onto it from its side. Walk
// walls on the slab's outline of each rail deck (its pieces joined on one level, `jointsOf` in
// deck-ground.ts) whose slab stands more than ON_DECK over the ground somewhere (a deck lying on the
// ground all over walks like the track at grade) stop them: across each outer end, at its top's
// level there, and along both sides, at the top beside them, wherever the ground where someone
// beside them stands lies on that level (whoever stands lower meets no wall there). Whoever is under
// the deck, ONE_LEVEL or more down, never meets one. They open where a road's walkers or a platform
// reach them on their level, as a parapet does (parapets.ts): their ground goes on there.
import { footReach, ON_DECK, ONE_LEVEL } from "../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../sim/tuning.ts"
import { jointsOf, leaving, type Slab } from "./deck-ground.ts"
import type { RoadF } from "./features.ts"
import { grownBox, nearBoxes, r1 } from "./geometry.ts"
import { segIndex } from "./spatial-index.ts"
import { LEVEL_STEP, pushLevelled, runs } from "./wall-pieces.ts"
import type { Levelled } from "./walls.ts"

/** How far apart the ground under a deck's slab is read, along it and across it, m. */
const STEP = 0.5

/** The ground the walls read: the terrain, a platform's top where one stands, and road `road`'s surface near (x, y) (undefined farther off). */
export interface EndGround {
  readonly terrainZ: (x: number, y: number) => number
  readonly platformTop: (x: number, y: number) => number | undefined
  readonly roadLevel: (road: number, x: number, y: number) => number | undefined
}

/** A wall's line round a deck: its points, the deck's top along it, and on a side, the unit normal out of the deck, along which the ground beside it is read. */
interface Line {
  readonly pts: ReadonlyArray<number>
  readonly top: (x: number, y: number) => number
  readonly out?: readonly [number, number]
}

/** The most the ground under `slab` stands under its top, read every STEP m along it and across it out to its edges, m. */
const sinkOf = (
  { pts, z, half, lift }: Slab,
  terrain: (x: number, y: number) => number,
): number => {
  let most = -Infinity
  const across = Math.ceil((2 * half) / STEP)
  for (let k = 0; k + 1 < z.length; k++) {
    const ax = pts[2 * k]!,
      ay = pts[2 * k + 1]!,
      dx = pts[2 * k + 2]! - ax,
      dy = pts[2 * k + 3]! - ay,
      length = Math.hypot(dx, dy),
      reads = Math.max(1, Math.ceil(length / STEP))
    if (length === 0) continue
    for (let m = 0; m <= reads; m++) {
      const t = m / reads,
        top = z[k]! + (z[k + 1]! - z[k]!) * t + lift
      for (let c = 0; c <= across; c++) {
        const off = -half + (2 * half * c) / across
        most = Math.max(
          most,
          top - terrain(ax + dx * t - (dy / length) * off, ay + dy * t + (dx / length) * off),
        )
      }
    }
  }
  return most
}

/** The walls across `slab`'s outer ends (`outer`, first and last), out to its slab's edges, at its top there. */
const endsOf = (slab: Slab, outer: readonly [boolean, boolean]): Array<Line> =>
  [0, slab.z.length - 1].flatMap((k, end) => {
    if (!outer[end]!) return []
    const x = slab.pts[2 * k]!,
      y = slab.pts[2 * k + 1]!,
      [ux, uy] = leaving(slab, k),
      { half } = slab,
      top = slab.z[k]! + slab.lift
    return [
      {
        pts: [r1(x - uy * half), r1(y + ux * half), r1(x + uy * half), r1(y - ux * half)],
        top: () => top,
      },
    ]
  })

/**
 * The walls along both sides of `slab`'s deck, on its slab's edges: per segment and side, its edge on
 * to where the next segment's begins, closing a bend's outside, at the segment's top beside it.
 * Where two pieces join, each piece's sides end at the joint, square: their bends there are a few
 * degrees, and the gap on the outside far narrower than a body.
 */
const sidesOf = (slab: Slab): Array<Line> => {
  const { pts, z, half, lift } = slab
  const segments = Array.from({ length: z.length - 1 }, (_, k) => {
    const ax = pts[2 * k]!,
      ay = pts[2 * k + 1]!,
      bx = pts[2 * k + 2]!,
      by = pts[2 * k + 3]!,
      len = Math.hypot(bx - ax, by - ay)
    return { ax, ay, bx, by, ux: (bx - ax) / len, uy: (by - ay) / len, len, k }
  }).filter(({ len }) => len > 0)
  return segments.flatMap((seg, m) => {
    const { ax, ay, ux, uy, len, k } = seg,
      next = segments[m + 1],
      ta = z[k]! + lift,
      tb = z[k + 1]! + lift
    const top = (x: number, y: number) =>
      ta + (tb - ta) * Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy) / len))
    return [1, -1].map((sign) => ({
      pts: [
        ax - uy * half * sign,
        ay + ux * half * sign,
        seg.bx - uy * half * sign,
        seg.by + ux * half * sign,
        ...(next === undefined
          ? []
          : [next.ax - next.uy * half * sign, next.ay + next.ux * half * sign]),
      ],
      top,
      out: [-uy * sign, ux * sign] as const,
    }))
  })
}

/**
 * The walls round the rail decks `slabs` (each bridge piece's, `railSlab` in deck-ground.ts) whose
 * deck's slab stands more than ON_DECK over the ground somewhere, on the slab's outline, so a body
 * outside never stands over it: across each outer end (one no other piece goes on from, `jointsOf`)
 * and along both sides, at the deck's top there; a side only where the ground beside it, a body's
 * radius out where someone beside it stands (`ground.terrainZ`), lies within ONE_LEVEL + LEVEL_STEP
 * of that top. Each opens wherever a walker of one of `roads` (`footReach`, and a body's radius) or
 * a platform reaches it with its surface on that level (`ground.roadLevel`, `ground.platformTop`).
 */
export const railDeckEnds = (
  slabs: ReadonlyArray<Slab>,
  roads: ReadonlyArray<RoadF>,
  ground: EndGround,
): Levelled => {
  const joints = jointsOf(slabs)
  // The decks: the pieces joined at their ends, each under its first piece's index.
  const deckOf = slabs.map((_, i) => i)
  const root = (i: number): number => (deckOf[i] === i ? i : (deckOf[i] = root(deckOf[i]!)))
  joints.forEach(([first, last], i) => {
    for (const j of [...first, ...last]) deckOf[root(j)] = root(i)
  })
  const sinks = new Map<number, number>()
  slabs.forEach((slab, i) =>
    sinks.set(root(i), Math.max(sinks.get(root(i)) ?? -Infinity, sinkOf(slab, ground.terrainZ))),
  )
  const lines = slabs.flatMap((slab, i) => {
    if (sinks.get(root(i))! <= ON_DECK) return []
    const [first, last] = joints[i]!
    return [...endsOf(slab, [first.length === 0, last.length === 0]), ...sidesOf(slab)]
  })
  // The roads' segments whose walkers can reach a wall.
  const reaches = nearBoxes(
      lines.map(({ pts }) => {
        const xs = pts.filter((_, m) => m % 2 === 0),
          ys = pts.filter((_, m) => m % 2 === 1)
        return grownBox([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], 1)
      }),
    ),
    ways = segIndex<number>()
  roads.forEach((r, i) => {
    const h = footReach(r.cls, r.w) + PERSON_RADIUS
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k]!,
        b = r.pts[k + 1]!
      if (
        reaches(
          Math.min(a.x, b.x) - h,
          Math.min(a.y, b.y) - h,
          Math.max(a.x, b.x) + h,
          Math.max(a.y, b.y) + h,
        )
      )
        ways.add(a.x, a.y, b.x, b.y, h, i)
    }
  })
  const walls: Array<number> = [],
    levels: Array<number> = []
  for (const { pts, top, out } of lines) {
    const open = (x: number, y: number) => {
      const at = top(x, y),
        onLevel = (z: number | undefined) =>
          z !== undefined && Math.abs(z - at) < ONE_LEVEL + LEVEL_STEP
      if (
        out !== undefined &&
        !onLevel(ground.terrainZ(x + out[0] * PERSON_RADIUS, y + out[1] * PERSON_RADIUS))
      )
        return true
      let reached = onLevel(ground.platformTop(x, y))
      ways.within(x, y, (s) => {
        reached ||= onLevel(ground.roadLevel(s.data, x, y))
      })
      return reached
    }
    pushLevelled(
      walls,
      levels,
      runs(pts, (x, y) => (open(x, y) ? -1 : 0)),
      top,
    )
  }
  return { walls, levels }
}
