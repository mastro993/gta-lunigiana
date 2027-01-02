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
  // Known limit: this bridge's first end stands on a bank so steep that the ground a metre out of it lies 9.8 m under the deck,
  // and its wall there leaves a gap. It must still lift, so a fix drops it from here.
  const known = "tertiary bridge 671660992: its first end"
  const lifts = deckEndLifts(wholeMap()),
    others = lifts.filter((lift) => !lift.startsWith(known))
  assert.deepEqual(others, [], `${others.length} deck ends lift a walker:\n${others.join("\n")}`)
  assert.equal(lifts.length, 1, `${known} lifts nobody now: take it off the list`)
})

// Each stood open in a way of its own (issue #300): 427139263 beside its deck, onto the service road 401908190 at its end;
// 86257908 where the edges of two roads cross; 100468174 over a motorway 5 m in from its edge; 262912001, 849844664, 1486806462
// and 653819480 where the verge on the inside of a bend is lifted onto the road; 717897184 and 717897185 where the path off
// their ends fell into the cut under them; 314323375 where a wall stood outside the path's edge, and 1311443757 at the tip of one.
test("deck ends: on Lunigiana nobody is lifted on any of many more walks out from under the bridges that did", () => {
  assert.deepEqual(
    deckEndLifts(
      wholeMap(),
      [
        427139263, 86257908, 100468174, 262912001, 849844664, 1486806462, 653819480, 717897184,
        717897185, 314323375, 1311443757,
      ],
    ),
    [],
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
