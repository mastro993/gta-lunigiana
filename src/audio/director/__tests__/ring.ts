/**
 * The hour's towers both ways, for the quick check at a few spots and the map check at many: as the director picks them
 * (`loudestTowers`), and by the plain rule it must agree with: the whole way to every tower, sorted.
 */
import assert from "node:assert/strict"

import { groundZ } from "../../../sim/map/ground.ts"
import { conditionsAt } from "../../../sim/sky/local.ts"
import { screenAxes } from "../../../sim/view.ts"
import { absorptionAt, EAR_HEIGHT } from "../../acoustics.ts"
import { pathDifference } from "../../occlusion.ts"
import { type Bell, bells, forestAlong } from "../../places.ts"
import type { CabinModel } from "../../types.ts"
import { type Frame, makeFrame } from "../frame.ts"
import { betweenOf } from "../hearing.ts"
import { LEVELS, TOWERS } from "../levels.ts"
import { makeOccluder, type Occluder } from "../occluder.ts"
import { makePassing } from "../passing.ts"
import { CALM, MORNING, world } from "../testing.ts"
import { loudestTowers } from "../world.ts"

/** The plain rule: the way to each of `towers` measured, those in earshot sorted loudest first, the first `TOWERS`. */
export const sortedTowers = (
  path: Frame["path"],
  towers: ReadonlyArray<Bell>,
): ReadonlyArray<Bell> =>
  towers
    .map((bell) => ({ bell, at: path(bell.key, bell, LEVELS.bell) }))
    .filter(({ at }) => at.audible)
    .sort((a, b) => b.at.level - a.at.level)
    .slice(0, TOWERS)
    .map(({ bell }) => bell)

/** What stands in the way, walked to the end every time: every sample and every wall, however much the first ones took. */
const WALKED: Occluder = {
  between: (_, from, to) =>
    betweenOf(pathDifference(from, to), forestAlong(from.x, from.y, to.x, to.y)),
  refresh: () => {},
}

/** Ways to hear the hour: on foot on a still day, over a gale, over snow and in a car. */
const HEARD: ReadonlyArray<{
  readonly ambient: number
  readonly snowCover: number
  readonly inside?: CabinModel
}> = [
  { ambient: 35, snowCover: 0 },
  { ambient: 75, snowCover: 0 },
  { ambient: 35, snowCover: 1 },
  { ambient: 50, snowCover: 0.5, inside: "panda" },
]

/** At each of `spots` (their tiles in memory), heard each way, the director's towers are the plain rule's; how many rang in all. */
export const ringsAt = (
  spots: ReadonlyArray<{ readonly x: number; readonly y: number }>,
): number => {
  let rang = 0
  for (const { x, y } of spots) {
    const z = groundZ(x, y),
      air = conditionsAt(MORNING.seconds, CALM, x, y, z),
      // The plain rule's walks, the same however they are heard, made once a spot.
      walks = new Map<string, ReturnType<Occluder["between"]>>()
    const walked: Occluder = {
      ...WALKED,
      between: (key, from, to, now) => {
        const known = walks.get(key) ?? WALKED.between(key, from, to, now)
        walks.set(key, known)
        return known
      },
    }
    for (const { ambient, snowCover, inside } of HEARD) {
      const ears = {
        x,
        y,
        z: z + EAR_HEIGHT,
        vx: 0,
        vy: 0,
        right: screenAxes(0).right,
        absorption: absorptionAt(air.celsius),
      }
      const frameOver = (occluder: Occluder) =>
        makeFrame({
          heard: world({ x, y }),
          now: 1,
          dt: 0,
          live: true,
          ears,
          air: { ...air, snowCover },
          inside,
          ambient,
          street: 0,
          bore: 0,
          random: () => 0,
          occluder,
          passing: makePassing(),
          echoes: [],
          speaker: {
            now: () => 1,
            hold: () => {},
            render: () => {},
            play: () => {},
            stop: () => {},
            bore: () => {},
            flush: () => {},
          },
          offers: [],
        })
      const behind = (bell: Bell, delta: number) => pathDifference(ears, bell, delta) > delta
      const picked = loudestTowers(frameOver(makeOccluder()).path, behind, bells)
      assert.deepEqual(
        picked.map((bell) => bell.key),
        sortedTowers(frameOver(walked).path, bells).map((bell) => bell.key),
        `at ${x}, ${y} over ${ambient} dB(A), snow ${snowCover}, in ${inside ?? "the open"}`,
      )
      rang += picked.length
    }
  }
  return rang
}
