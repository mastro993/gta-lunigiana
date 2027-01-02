import assert from "node:assert/strict"
import { test } from "node:test"

import { railDeckWays, trackBeds } from "../rail-decks.ts"

/** A track along y `at` from x 0 to 20, climbing from 100 to 102 m, a bridge or in a tunnel `as` says. */
const rail = (
  id: number,
  at: number,
  as: { readonly bridge?: true; readonly tunnel?: true } = {},
) => ({
  r: {
    id,
    pts: [
      { x: 0, y: at },
      { x: 20, y: at },
    ],
    ...as,
  },
  pts: [0, at, 20, at],
  z: [100, 102],
})

test("railDeckWays: each rail bridge as a gravel track's bridge on its shipped line, with its place among the rails", () => {
  const rails = [rail(1, 0), rail(2, 5, { bridge: true }), rail(3, 9, { tunnel: true })],
    { roads, lines, of } = railDeckWays(rails)
  assert.deepEqual(of, [1])
  assert.deepEqual(lines, [{ pts: rails[1]!.pts, z: rails[1]!.z }])
  assert.deepEqual(
    roads.map(({ id, cls, surface, bridge }) => [id, cls, surface, bridge]),
    [[2, "track", "gravel", true]],
  )
})

test("trackBeds: the level of a track on the ground over its ballast, none of a bridge's or a tunnel's, none off it", () => {
  const bedAt = trackBeds([
    rail(1, 0),
    rail(2, 10, { bridge: true }),
    rail(3, 20, { tunnel: true }),
  ])
  assert.equal(bedAt(10, 1), 101)
  assert.equal(bedAt(10, 4), undefined)
  assert.equal(bedAt(10, 10), undefined)
  assert.equal(bedAt(10, 20), undefined)
})

// Regression: the bed that carries on from a rail bridge reached 2.1 m round the joint, and opened the last metre of the bridge's
// own parapets, where the railing is drawn and the ground lay up to 7 m lower.
test("trackBeds: a track that carries on from a bridge ends square at their joint, at either of its ends", () => {
  const on = (pts: ReadonlyArray<number>, as: { readonly bridge?: true } = {}) => ({
    r: { id: 1, pts: [], ...as },
    pts,
    z: [100, 100],
  })
  for (const bed of [
    [20, 0, 40, 0],
    [40, 0, 20, 0],
  ]) {
    const bedAt = trackBeds([on([0, 0, 20, 0], { bridge: true }), on(bed)])
    assert.equal(bedAt(19.5, 1.85), undefined, "beside the deck's last metre")
    assert.equal(bedAt(20.5, 1.85), 100, "past its end")
    assert.equal(bedAt(41, 0), 100, "round its far end, where no bridge is")
  }
})
