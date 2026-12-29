import assert from "node:assert/strict"
import { test } from "node:test"

import { Vec2 } from "@typeonce/ritmo-math"

import { wholeMap } from "../../tools/map-file.ts"
import { walkBy } from "../body.ts"
import { settleFooting } from "../footing.ts"
import { atGrade } from "../map/ground.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { deckEndLifts } from "./under-decks.ts"

// Map check (pnpm test:map) on every road bridge's ends of Lunigiana (issue #300); deck-end-lifts-cesena.map-test.ts and
// deck-end-lifts-l.map-test.ts load the other regions.
test("deck ends: on Lunigiana a walker under a road deck heading out past its end is never lifted a metre or more onto it, nor onto the road there", () => {
  const lifts = deckEndLifts(wholeMap())
  // Known limits. At the SS1's fork by Sarzana (86257908) the surfaces of two roads at grade blend into a ramp 5 m high over
  // less than a metre. By 100468174 the motorway's carriageway reaches 4 m in under the road's edge, too far in for a wall on
  // it. By 653819480 the walker crosses the road's edge where its own verge's walkers do, which the build keeps open
  // (`waysOnto` in src/tools/end-steps.ts). 717897184 and 717897185 lie in the micro-mapped knot by Aulla
  // under-decks.map-test.ts lists.
  const known = [
    "primary bridge 86257908: its last end",
    "service bridge 100468174: its first end",
    "service bridge 653819480: its last end",
    "steps bridge 717897184: its last end",
    "path bridge 717897185: its last end",
  ]
  assert.deepEqual(
    lifts.filter((l) => !known.some((k) => l.startsWith(k))),
    [],
    `${lifts.length} deck ends lift a walker:\n${lifts.join("\n")}`,
  )
  for (const k of known)
    assert.ok(
      lifts.some((l) => l.startsWith(k)),
      `${k} lifts nobody now: drop it from the known ends`,
    )
})

// Regression: a wall drawn as one chord of a bend left the step open on this heading, which `deckEndLifts` does not try.
test("deck ends: a walker heading out from under Via Emiliana's bridge (380314315) is not lifted onto it", () => {
  const { pts } = wholeMap().roads.find((r) => r.id === 380314315)!,
    end = { x: pts[0]!, y: pts[1]! },
    on = Vec2.subtract({ x: pts[2]!, y: pts[3]! }, end),
    way = Vec2.scale(on, 1 / Vec2.length(on)),
    /** The point `along` m in from the bridge's first end and `left` m to the left of its line there. */
    from = (along: number, left: number): Vec2.Vec2 => ({
      x: end.x + way.x * along - way.y * left,
      y: end.y + way.y * along + way.x * left,
    }),
    goal = from(-0.66, -5.65)
  let at = from(5.28, -0.24),
    z = atGrade(at.x, at.y)
  for (let q = 0; q < 200 && Vec2.distance(at, goal) > 0.1; q++) {
    const step = Vec2.scale(Vec2.subtract(goal, at), 0.1 / Vec2.distance(at, goal)),
      next = walkBy(at, step, PERSON_RADIUS, z).position,
      footing = settleFooting(next.x, next.y, z)
    assert.ok(footing - z < 1, `lifted ${(footing - z).toFixed(2)} m at (${next.x}, ${next.y})`)
    at = next
    z = footing
  }
})
