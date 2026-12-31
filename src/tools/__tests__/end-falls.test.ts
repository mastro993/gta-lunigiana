import assert from "node:assert/strict"
import { test } from "node:test"

import { endFalls } from "../end-falls.ts"
import type { RoadF } from "../features.ts"
import type { V } from "../geometry.ts"
import { APPROACH_GRADE, pathsAtGrade } from "../path-approaches.ts"

const v = (x: number, y: number, id: string): V => ({ x, y, id })
const way = (id: number, cls: RoadF["cls"], pts: ReadonlyArray<V>): RoadF => ({
  id,
  cls,
  w: 1.5,
  surface: "paved",
  private: false,
  pts,
})
/** The least levels on flat ground at 100 m off the bridge's end `e`, set at `z`, along `ways`. */
const falls = (
  ways: ReadonlyArray<RoadF>,
  z: number,
  set: ReadonlyArray<readonly [string, number]> = [],
  kept: (piece: RoadF) => boolean = () => false,
) => endFalls(pathsAtGrade(ways), ["e"], new Map([["e", z], ...set]), () => 100, kept)
const near = (got: number | undefined, want: number) =>
  assert.ok(got !== undefined && Math.abs(got - want) < 1e-9, `${got}, not ${want}`)

const stub = way(1, "path", [v(0, 0, "e"), v(0.2, 0, "a"), v(1, 0, "b")]),
  stair = way(2, "steps", [v(0.2, 0, "a"), v(0.2, 1, "c")])

// Regression (issue #300): 0.2 m off the end of the steps bridge 717897184 by Aulla the path fell 3 m,
// into the cut of the passage under it.
test("endFalls: off a bridge's end a path or steps goes under the ground at its class's grade, from way to way", () => {
  const least = falls([stub, stair], 100)
  near(least.get("a"), 100 - 0.2 * APPROACH_GRADE.path)
  near(least.get("b"), 100 - APPROACH_GRADE.path)
  near(least.get("c"), 100 - 0.2 * APPROACH_GRADE.path - APPROACH_GRADE.steps)
  assert.ok(!least.has("e"), "the end keeps the deck's level")
})

test("endFalls: from an end under the ground the falls start at its depth, and one over it starts them at the ground", () => {
  near(falls([stub], 97).get("a"), 97 - 0.2 * APPROACH_GRADE.path)
  near(falls([stub], 103).get("a"), 100 - 0.2 * APPROACH_GRADE.path)
})

test("endFalls: a node takes the shortest way to an end, however the ways come", () => {
  const long = way(3, "path", [v(0, 0, "e"), v(0, 9, "f"), v(1, 0, "b"), v(2, 0, "g")])
  for (const ways of [
    [long, stub],
    [stub, long],
  ])
    near(falls(ways, 100).get("g"), 100 - 2 * APPROACH_GRADE.path)
})

test("endFalls: none past a level set, on a way that keeps a clearance, nor beyond where the deepest cut ends", () => {
  assert.deepEqual([...falls([stub], 100, [["a", 98]])], [])
  assert.deepEqual([...falls([stub, stair], 100, [], (piece) => piece === stair).keys()], [])
  const far = way(4, "path", [v(0, 0, "e"), v(20, 0, "m"), v(40, 0, "n")])
  assert.deepEqual([...falls([far], 100).keys()], ["m"])
})
