import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { S } from "../../__tests__/railway.ts"
import { distanceToEdge } from "../../edges.ts"
import { DEFAULT_START } from "../../index.ts"
import { MAP } from "../../map/index.ts"
import { romeDay } from "../../sky/calendar.ts"
import { start } from "../../testing.ts"
import { LINES, linesNear, nextStop } from "../lines.ts"
import { trainLength } from "../models.ts"
import { exitsOf, spotAt, waitingAt } from "../platforms.ts"
import { trainDraft } from "../service.ts"
import { stopOf } from "../testing.ts"

/** The stations people wait at: those with a way off. */
const STATIONS = MAP.railway.stations.flatMap((_, index) =>
  exitsOf(index).length === 0 ? [] : [index],
)

// Regression: Villafranca-Bagnone's platform is deep enough to walk along for 3 m only, which the way off's 5 m steps met by
// chance: they stepped over it once the railway's bends moved its line by 1 m, and nobody waited there.
// Regression: a way off was two straight walks to a street, so nobody waited on a platform between tracks, Sarzana's, Aulla's,
// Santo Stefano's and Vezzano's among them, nor on Arcola's, cut in two by its subway's ramp.
test("platforms: 37 of the map's 39 stations have a way off, all but those named", () => {
  assert.equal(MAP.railway.stations.length, 39)
  assert.equal(STATIONS.length, 37)
  const without = new Map<string, Array<number>>()
  MAP.railway.stations.forEach(({ name, line }, index) => {
    if (!STATIONS.includes(index)) without.set(name, [...(without.get(name) ?? []), line])
  })
  // Each with its lines: a walkway, and a wall along the platform.
  assert.deepEqual(Object.fromEntries(without), { Gragnola: [0], Pontremoli: [2] })
})

test("platforms: the ways off by the stairs are those of the platforms between tracks", () => {
  const down = new Map<string, Array<number>>()
  for (const index of STATIONS) {
    const { name, line } = MAP.railway.stations[index]!
    if (exitsOf(index).some(({ stairs }) => stairs))
      down.set(name, [...(down.get(name) ?? []), line])
  }
  assert.deepEqual(Object.fromEntries(down), {
    "Aulla Lunigiana": [1, 2, 4, 6],
    "Santo Stefano di Magra": [1, 2, 4, 6],
    Sarzana: [1, 3, 4, 5],
    "Vezzano Ligure": [2, 3, 5],
  })
})

for (const index of STATIONS) {
  const { name, line: on, s0, s1 } = MAP.railway.stations[index]!
  test(`platforms: everyone off a train at ${name} on line ${on} walks to the street or down the stairs, off every track, whichever way it runs`, () => {
    const line = LINES[on]!,
      ways = exitsOf(index).filter(({ stairs }) => stairs)
    // The player watching from the platform near its middle.
    const watching = Array.from({ length: 30 }, (_, k) => [2 * k, -2 * k])
      .flat()
      .map((d) => spotAt(index, (s0 + s1) / 2 + d, 4.8) ?? spotAt(index, (s0 + s1) / 2 + d, 3.9))
      .find((spot) => spot !== undefined)!.pose
    for (const dir of [1, -1] as const) {
      // 5 m short of its stop, to come to a stand there.
      const s = stopOf(index, dir) - dir * 5,
        stop = nextStop(line, s, dir, trainLength("atr220"))
      assert.equal(stop, index)
      const train = trainDraft(
        "atr220",
        { line: on, s, facing: dir, v: 0 },
        { dir, stop, state: "run", until: 0 },
      )
      const game = start([], [watching, { trains: [train] }], { trains: true, carless: true })
      const off = new Set<number>(),
        reached = new Set<number>(),
        last = new Set<number>()
      const count = waitingAt(index, romeDay(DEFAULT_START), game.world().weather)
      // Up to 110 s: the longest way is 75 m.
      for (let k = 0; k < 11 && reached.size < count; k++)
        game.run(10 * S, () => {
          for (const p of game.world().peds) {
            if (p.mood === "alight") off.add(p.id)
            if (!off.has(p.id) || reached.has(p.id)) continue
            for (const { distance } of linesNear(p.x, p.y, 3))
              assert.ok(distance > 1.75, `${distance} m off a track at (${p.x}, ${p.y})`)
            // On the verge, or already running from a car there.
            const { edge, side } = p.route
            if (p.passenger === undefined && distanceToEdge(edge, p.x, p.y) < Math.abs(side) + 1)
              reached.add(p.id)
            // Under a stairhead's roof, where they go: one never leaves that platform on foot.
            const under = ways.some(({ end }) => Ops.hypot(p.x - end.x, p.y - end.y) < 1)
            if (under) last.add(p.id)
            if (ways.length > 0) assert.equal(p.passenger, index)
          }
          for (const id of last) if (!game.world().peds.some((p) => p.id === id)) reached.add(id)
        })
      assert.equal(off.size, count)
      assert.deepEqual(reached, off, `running ${dir}`)
    }
  })
}
