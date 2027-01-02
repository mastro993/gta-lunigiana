import assert from "node:assert/strict"
import { test } from "node:test"

import { RAIL_DECK, railDecks } from "../rail-decks.ts"

const track = (pts: ReadonlyArray<number>, as: { bridge?: boolean; tunnel?: boolean } = {}) => ({
  pts,
  z: pts.slice(pts.length / 2).map((_, k) => 100 + k),
  ...as,
})

test("railDecks: each bridge's line as a gravel track's deck, run on 2 m level over the bed the track goes on along", () => {
  const [deck, ...others] = railDecks([
    track([-20, 0, 0, 0]),
    track([0, 0, 10, 0], { bridge: true }),
    track([10, 0, 30, 0]),
  ])
  assert.deepEqual(others, [])
  assert.deepEqual(deck, {
    ...RAIL_DECK,
    pts: [-2, 0, 0, 0, 10, 0, 12, 0],
    z: [100, 100, 101, 101],
  })
})

test("railDecks: none run on over the next piece of the bridge, nor into a tunnel", () => {
  const decks = railDecks([
    track([0, 0, 0, 10], { tunnel: true }),
    track([0, 10, 0, 20], { bridge: true }),
    track([0, 20, 0, 30], { bridge: true }),
  ])
  assert.deepEqual(
    decks.map(({ pts }) => pts),
    [
      [0, 10, 0, 20],
      [0, 20, 0, 30, 0, 32],
    ],
  )
})
