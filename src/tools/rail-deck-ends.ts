// The walls across the rail bridges' ends. No rail deck is ground anyone stands on (the game's ground
// holds no rail deck, src/sim/map/ground-model.ts), so someone walking the track onto a bridge
// stepped off its end onto the ground under it, the figure sinking through the drawn deck. A walk wall
// across each outer end of a rail deck (its pieces joined on one level, `jointsOf` in deck-ground.ts),
// at its top's level, stops them there wherever the ground under the deck's slab falls more than
// ON_DECK under its top: a deck lying on the ground all over walks like the track at grade. Whoever
// is under the deck, ONE_LEVEL or more down, never meets one. It opens where a road's walkers or a
// platform reach it on its level, as a parapet does (parapets.ts): their ground goes on there.
import { footReach, ON_DECK, ONE_LEVEL } from "../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../sim/tuning.ts"
import { jointsOf, type Slab } from "./deck-ground.ts"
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

/** The unit direction `slab` runs in from its end vertex `k` (its first or its last), past any vertex repeated there. */
const inward = ({ pts }: Slab, k: number): readonly [number, number] => {
  const n = pts.length / 2,
    step = k === 0 ? 1 : -1
  for (let m = k + step; m >= 0 && m < n; m += step) {
    const dx = pts[2 * m]! - pts[2 * k]!,
      dy = pts[2 * m + 1]! - pts[2 * k + 1]!,
      d = Math.hypot(dx, dy)
    if (d > 0) return [dx / d, dy / d]
  }
  return [0, 0]
}

/**
 * The walls across the outer ends of the rail decks `slabs` (each bridge piece's, `railSlab` in
 * deck-ground.ts) whose deck's slab stands more than ON_DECK over the ground somewhere: each across
 * its end, as wide as its slab and a body's radius more either side, so whoever passes its tip clears
 * the slab, at the deck's top there; opened wherever a walker of one of `roads` (`footReach`, and a
 * body's radius) or a platform reaches it with its surface within ONE_LEVEL + LEVEL_STEP of that top
 * (`ground.roadLevel`, `ground.platformTop`).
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
  const ends = slabs.flatMap((slab, i) =>
    sinks.get(root(i))! > ON_DECK
      ? [0, slab.z.length - 1].flatMap((k, end) => {
          if (joints[i]![end]!.length > 0) return []
          const x = slab.pts[2 * k]!,
            y = slab.pts[2 * k + 1]!,
            [ux, uy] = inward(slab, k),
            side = slab.half + PERSON_RADIUS
          return [
            {
              top: slab.z[k]! + slab.lift,
              pts: [r1(x - uy * side), r1(y + ux * side), r1(x + uy * side), r1(y - ux * side)],
            },
          ]
        })
      : [],
  )
  // The roads' segments whose walkers can reach a wall.
  const reaches = nearBoxes(
      ends.map(({ pts }) =>
        grownBox(
          [
            Math.min(pts[0]!, pts[2]!),
            Math.min(pts[1]!, pts[3]!),
            Math.max(pts[0]!, pts[2]!),
            Math.max(pts[1]!, pts[3]!),
          ],
          1,
        ),
      ),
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
  for (const { top, pts } of ends) {
    const onLevel = (z: number | undefined) =>
      z !== undefined && Math.abs(z - top) < ONE_LEVEL + LEVEL_STEP
    const open = (x: number, y: number) => {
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
      () => top,
    )
  }
  return { walls, levels }
}
