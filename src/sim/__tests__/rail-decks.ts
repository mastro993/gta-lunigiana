/**
 * The check the rail-deck tests run on the rail bridges of a built map, with the map loaded: someone walking the track over a rail
 * bridge, and a car driven along it, go on over its deck from one end to the other, as on a road bridge's (`railDeckFaults`). It
 * asks the game's own lookups: the walls a body meets on its level, `walkBy` on foot, and `settleFooting` as `FindFooting` settles a
 * body.
 *
 * @module sim/__tests__/rail-decks
 */
import { Vec2 } from "@typeonce/ritmo-math"

import { jointsOf, railSlab } from "../../tools/deck-ground.ts"
import { clearOf, standClear, walkBy, wallsAlong } from "../body.ts"
import { settleFooting } from "../footing.ts"
import { atGrade, groundZ, ROAD_LIFT } from "../map/ground.ts"
import { outlineDistance, type Rail } from "../map/index.ts"
import { ON_DECK } from "../map/kinds.ts"
import { PERSON_RADIUS } from "../tuning.ts"

/** How far short of a deck's outer end a walk over it starts, and how far past its other one it ends, m. */
const RUN_UP = 3
/** A walker's step, m. */
const STEP = 0.25
/** Half the width of a car driven along the track, m: a Panda's, and a little to spare. */
const CAR = 0.85
/** The most a body over a deck may stand off its top, m: two pieces' decks blend at a joint. */
const OFF_TOP = 0.1

/**
 * Each rail bridge piece of `rails` (the map's rail, `MAP.rail` or a joined map's) whose deck does not carry someone walking along
 * its line, or the wheels of a car driven along it, from one end to the other, either way: from RUN_UP m short of an outer end (one
 * no other piece on its level joins, `jointsOf`) where the track stands on the ground there, else from the end itself on the deck.
 * The walk ends where the deck meets the play area's outline. One line per piece and way, its first fault: a wall in the way, or a footing off the deck's top. With `keep`, only the pieces it
 * keeps.
 */
export const railDeckFaults = (
  rails: ReadonlyArray<Rail>,
  keep: (rail: Rail) => boolean = () => true,
): { readonly walked: number; readonly faults: Array<string> } => {
  const bridges = rails.filter((r) => r.bridge === true),
    joints = jointsOf(bridges.map(railSlab)),
    bored = new Set(
      rails.flatMap(({ tunnel, pts }) =>
        tunnel === true ? [pts.slice(0, 2).join(), pts.slice(-2).join()] : [],
      ),
    )
  let walked = 0
  const faults = bridges.flatMap((rail, i) => {
    if (!keep(rail)) return []
    return [false, true].flatMap((back) => {
      const n = rail.z.length,
        line = rail.z.map((z, k) => ({
          at: { x: rail.pts[2 * k]!, y: rail.pts[2 * k + 1]! },
          top: z + ROAD_LIFT.track,
        }))
      if (back) line.reverse()
      const first = line[0]!,
        way = Vec2.normalizeOr(Vec2.subtract(line[1]!.at, first.at), Vec2.zero),
        before = Vec2.subtract(first.at, Vec2.scale(way, RUN_UP)),
        outer = joints[i]![back ? 1 : 0].length === 0,
        // Where the track's bed runs on from the end over the ground, the walk starts on it.
        onBed =
          outer &&
          !bored.has(Object.values(first.at).join()) &&
          Math.abs(atGrade(before.x, before.y) - first.top) < ON_DECK
      let here: Vec2.Vec2 = onBed ? before : first.at,
        foot = onBed ? atGrade(here.x, here.y) : first.top,
        wheels = foot
      if (!standClear(here, foot)) return onBed ? [`rail bridge ${rail.id}: a wall on its bed`] : []
      walked++
      const fault = (what: string) => [
        `rail bridge ${rail.id}, from its ${back ? "last" : "first"} end: ${what} at (${here.x.toFixed(1)}, ${here.y.toFixed(1)})`,
      ]
      // Onto the deck, then along it.
      const legs = [
        { to: first, from: undefined },
        ...line.slice(1).map((to, k) => ({ to, from: line[k]! })),
      ]
      for (const { to, from } of legs) {
        const length = Vec2.distance(here, to.at),
          steps = Math.ceil(length / STEP),
          start = here
        for (let q = 1; q <= steps; q++) {
          const next = Vec2.lerp(start, to.at, q / steps)
          // A deck on the play area's outline: its wall ends the walk.
          if (outlineDistance(next.x, next.y) < CAR) return []
          const there = walkBy(here, Vec2.subtract(next, here), PERSON_RADIUS, foot).position
          if (Vec2.distance(there, next) > 0.02) return fault("a wall stops a walker")
          here = next
          foot = settleFooting(here.x, here.y, foot)
          wheels = groundZ(here.x, here.y, wheels)
          if (from === undefined) continue
          const top = from.top + ((to.top - from.top) * q) / steps
          if (Math.abs(foot - top) > OFF_TOP)
            return fault(`a walker ${(foot - top).toFixed(2)} m off its top`)
          if (Math.abs(wheels - top) > OFF_TOP)
            return fault(`a wheel ${(wheels - top).toFixed(2)} m off its top`)
          if (!clearOf(wallsAlong("drive", here.x, here.y, 0, 0, CAR, wheels), here.x, here.y, CAR))
            return fault("a wall stops a car")
        }
      }
      return n < 2 ? fault("no line") : []
    })
  })
  return { walked, faults }
}
