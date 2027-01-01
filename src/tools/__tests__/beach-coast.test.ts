// The coastline moved out round the beaches it cuts (beach-coast.ts), on synthetic lines: the land to
// the north, the sea to the south, a beach reaching out into it.
import assert from "node:assert/strict"
import { test } from "node:test"

import { aroundBeaches, BEACH_OUT } from "../beach-coast.ts"
import { type CoastLine, seaAreas } from "../coast.ts"
import { type P, pointInRing } from "../geometry.ts"

/** An open coastline through `pts`, the land on its left. */
const chain = (...pts: Array<P>): CoastLine => ({ pts, closed: false })
/** A beach of Spiagge's code `code` (102 sand, 103 pebbles) round `ring`. */
const beach = (code: string, ...ring: Array<P>) => ({ id: 1, code, rings: [ring] })
/** A straight coast from west to east at y 0, the land north of it. */
const STRAIGHT = chain([-100, 0], [100, 0])
/** Whether the sea closed from `lines` covers (x, y). */
const wet = (lines: ReadonlyArray<CoastLine>, x: number, y: number) =>
  seaAreas(lines, [[-90, -90, 90, 90]]).some((a) => pointInRing(x, y, a.rings[0]!))

test("aroundBeaches runs the coastline round a beach that reaches BEACH_OUT or more into the sea, and leaves it along one that reaches less", () => {
  const out = (d: number) =>
    aroundBeaches([STRAIGHT], [beach("102", [-40, 20], [-40, -d], [40, -d], [40, 20])])
  assert.deepEqual(out(BEACH_OUT - 1), [STRAIGHT])
  const [line] = out(20)
  assert.deepEqual(line, chain([-100, 0], [-40, 0], [-40, -20], [40, -20], [40, 0], [100, 0]))
  // Drawn the other way round, the same.
  const back = aroundBeaches([STRAIGHT], [beach("103", [40, 20], [40, -20], [-40, -20], [-40, 20])])
  assert.deepEqual(back, [line])
})

test("aroundBeaches moves only the stretch where the beach reaches out: the rest of its shore keeps the coastline", () => {
  // The beach's west half lies 5 m out, its east half 20 m, a groyne's inlet of land between them.
  const coast = chain([-100, 0], [-2, 0], [-2, -30], [2, -30], [2, 0], [100, 0])
  const ring: Array<P> = [
    [-50, 20],
    [-50, -5],
    [-4, -5],
    [-4, 5],
    [4, 5],
    [4, -20],
    [50, -20],
    [50, 20],
  ]
  const moved = aroundBeaches([coast], [beach("102", ...ring)])
  assert.ok(wet(moved, -30, -3), "the 5 m strip stays sea")
  assert.ok(!wet(moved, 30, -10), "the 20 m strip is land")
  assert.ok(!wet(moved, 0, -20), "the groyne stays land")
  assert.ok(wet(moved, 30, -25), "the sea past the beach stays")
})

test("aroundBeaches closes the inlet behind a beach whose ends lie off the coastline", () => {
  // The beach's middle touches the coast, its two ends stand 4 m off it.
  const spit = beach(
    "103",
    [-50, -4],
    [-50, -20],
    [50, -20],
    [50, -4],
    [10, -4],
    [10, 3],
    [-10, 3],
    [-10, -4],
  )
  const moved = aroundBeaches([STRAIGHT], [spit])
  for (const x of [-45, -30, 0, 30, 45]) assert.ok(!wet(moved, x, -2), `behind the beach at ${x}`)
  assert.ok(wet(moved, -60, -2) && wet(moved, 60, -2), "the sea beside it stays")
})

test("aroundBeaches leaves the coastline by a rocky shore, a river's course and a beach lying wholly in the sea or on the land, and an islet's whole", () => {
  const box: Array<P> = [
    [-40, 20],
    [-40, -20],
    [40, -20],
    [40, 20],
  ]
  for (const code of ["104", "106", "301"])
    assert.deepEqual(aroundBeaches([STRAIGHT], [beach(code, ...box)]), [STRAIGHT])
  const at = (y: number) => beach("102", ...box.map(([x, v]): P => [x, v + y]))
  assert.deepEqual(aroundBeaches([STRAIGHT], [at(-50), at(50)]), [STRAIGHT])
  const islet: CoastLine = {
    pts: [
      [0, -50],
      [10, -50],
      [10, -40],
      [0, -50],
    ],
    closed: true,
  }
  assert.deepEqual(aroundBeaches([islet], [beach("102", ...box.map(([x, v]): P => [x, v - 30]))]), [
    islet,
  ])
})
