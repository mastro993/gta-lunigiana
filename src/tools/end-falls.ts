// How far the paths and steps at grade may fall as they lead off a bridge's end (issue #300). One
// that meets the deck on the natural ground takes the finished grid from there on
// (path-approaches.ts), and where another way's cut or a stream's bed had lowered the grid beside
// the end it fell with it: 3 m in 0.2 m off the steps bridge 717897184 by Aulla, whose end stands on
// ground the passage under it cuts 3 m down, and someone in the passage was lifted onto the deck.
// Off a deck's end a path goes under the natural ground no faster than its class's grade
// (APPROACH_GRADE): until the grid catches it up it stands over it, as a road at grade does.
import { Ops } from "@typeonce/ritmo-math"

import type { RoadF } from "./features.ts"
import type { V } from "./geometry.ts"
import { APPROACH_GRADE } from "./path-approaches.ts"

/** How far under the natural ground the falls are followed, m: past the deepest cut beside a bridge's end (6.5 m, by the path 684162831). */
const DEEPEST = 8

/**
 * The least level of each node the paths and steps at grade through them (`through`, `pathsAtGrade`)
 * reach from the bridges' `ends`, by node: under the uncarved `ground` by no more than the end
 * stands under it, and their grade for each metre from there. A node whose level is set (`nodeZ`)
 * has none and is not passed, nor one of a way `kept` keeps under a deck or over a bore.
 */
export const endFalls = (
  through: ReadonlyMap<string, ReadonlyArray<RoadF>>,
  ends: Iterable<string>,
  nodeZ: ReadonlyMap<string, number>,
  ground: (x: number, y: number) => number,
  kept: (piece: RoadF) => boolean,
): Map<string, number> => {
  /** How far under the ground each node reached may stand, m, by the nearest way from an end. */
  const under = new Map<string, number>(),
    least = new Map<string, number>(),
    queue: Array<{ readonly id: string; readonly fall: number }> = []
  const reach = (v: V, fall: number) => {
    if (v.id === undefined || fall > DEEPEST || fall >= (under.get(v.id) ?? Infinity)) return
    under.set(v.id, fall)
    queue.push({ id: v.id, fall })
    if (!nodeZ.has(v.id)) least.set(v.id, ground(v.x, v.y) - fall)
  }
  for (const id of ends) {
    const z = nodeZ.get(id),
      v = through.get(id)?.[0]?.pts.find((p) => p.id === id)
    if (z !== undefined && v !== undefined) reach(v, Math.max(0, ground(v.x, v.y) - z))
  }
  const passes = (id: string) => !nodeZ.has(id) && !through.get(id)!.some(kept)
  for (const { id, fall } of queue) {
    // Reached again since, by a shorter way.
    if (under.get(id)! < fall) continue
    for (const { cls, pts } of through.get(id)!) {
      const grade = APPROACH_GRADE[cls === "steps" ? "steps" : "path"]
      pts.forEach((at, k) => {
        if (at.id !== id) return
        for (const next of [pts[k - 1], pts[k + 1]])
          if (next?.id !== undefined && passes(next.id))
            reach(next, fall + grade * Ops.hypot(next.x - at.x, next.y - at.y))
      })
    }
  }
  return least
}
