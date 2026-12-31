import assert from "node:assert/strict"
import { test } from "node:test"

import { deckSidewalks } from "../deck-sidewalks.ts"
import type { RoadF } from "../features.ts"

const way = (
  id: number,
  cls: RoadF["cls"],
  pts: ReadonlyArray<readonly [number, number]>,
  more: Partial<RoadF> = {},
): RoadF => ({
  id,
  cls,
  w: cls === "path" ? 1.5 : 6.5,
  surface: "asphalt",
  private: false,
  pts: pts.map(([x, y], k) => ({ x, y, id: `${id}:${k}` })),
  ...more,
})
/** A bridge 70 m long along y 0, on OSM's layer 1. */
const deck = way(
  1,
  "tertiary",
  [
    [0, 0],
    [70, 0],
  ],
  { bridge: true, layer: 1 },
)
const cut = (path: RoadF) =>
  deckSidewalks([deck, path])
    .slice(1)
    .map((r) => [r.bridge === true, r.pts.map((p) => [Math.round(p.x), p.y])])

// Regression (issue #300): the footways 744630906 and 626755394 beside Cesena's bridge 53601607 are on its layer, with no
// `bridge` tag, and were laid as ground over the street under it.
test("deckSidewalks: a path on a bridge's layer beside it is a bridge as far as the deck runs, its pieces sharing the cuts", () => {
  const path = way(
      2,
      "path",
      [
        [-20, 4],
        [90, 4],
      ],
      { layer: 1 },
    ),
    out = deckSidewalks([deck, path])
  assert.deepEqual(cut(path), [
    [
      false,
      [
        [-20, 4],
        [0, 4],
      ],
    ],
    [
      true,
      [
        [0, 4],
        [70, 4],
      ],
    ],
    [
      false,
      [
        [70, 4],
        [90, 4],
      ],
    ],
  ])
  assert.equal(out[1]!.pts.at(-1)!.id, out[2]!.pts[0]!.id)
  assert.equal(out[2]!.pts.at(-1)!.id, out[3]!.pts[0]!.id)
  assert.equal(new Set(out.slice(1).flatMap((r) => r.pts.map((p) => p.id))).size, 4)
  assert.deepEqual([out[0], out[1]!.id, out[3]!.layer], [deck, 2, 1])
})

test("deckSidewalks: a cut within a metre of a vertex takes it, and a path no longer than the deck is one piece", () => {
  assert.deepEqual(
    cut(
      way(
        2,
        "path",
        [
          [-20, 4],
          [0.6, 4],
          [69.5, 4],
        ],
        { layer: 1 },
      ),
    ),
    [
      [
        false,
        [
          [-20, 4],
          [1, 4],
        ],
      ],
      [
        true,
        [
          [1, 4],
          [70, 4],
        ],
      ],
    ],
  )
})

test("deckSidewalks: a path on another layer or none, past the walkers' reach, across the deck, or tagged already stays as it is", () => {
  for (const [pts, more] of [
    [
      [
        [-20, 4],
        [90, 4],
      ],
      {},
    ],
    [
      [
        [-20, 4],
        [90, 4],
      ],
      { layer: 2 },
    ],
    [
      [
        [-20, 6],
        [90, 6],
      ],
      { layer: 1 },
    ],
    [
      [
        [35, -20],
        [35, 20],
      ],
      { layer: 1 },
    ],
    [
      [
        [-20, 4],
        [90, 4],
      ],
      { layer: 1, tunnel: true },
    ],
  ] as const) {
    const path = way(2, "path", pts, more)
    assert.deepEqual(deckSidewalks([deck, path]), [deck, path])
  }
})

// OSM splits a long bridge into a way for each span, and a path may run along two bridges.
test("deckSidewalks: a path beside several decks is a bridge along each, whatever their order", () => {
  const span = (id: number, from: number, to: number) =>
      way(
        id,
        "tertiary",
        [
          [from, 0],
          [to, 0],
        ],
        { bridge: true, layer: 1 },
      ),
    path = way(
      2,
      "path",
      [
        [-20, 4],
        [150, 4],
      ],
      { layer: 1 },
    ),
    decks = [span(1, 0, 40), span(3, 40, 70), span(4, 100, 130)]
  for (const order of [decks, decks.toReversed()]) {
    const out = deckSidewalks([...order, path]).slice(3)
    assert.deepEqual(
      out.map((r) => [
        r.bridge === true,
        ...[r.pts[0]!, r.pts.at(-1)!].map((p) => Math.round(p.x)),
      ]),
      [
        [false, -20, 0],
        [true, 0, 40],
        [true, 40, 70],
        [false, 70, 100],
        [true, 100, 130],
        [false, 130, 150],
      ],
    )
    out.slice(1).forEach((r, k) => assert.equal(r.pts[0]!.id, out[k]!.pts.at(-1)!.id))
  }
})

test("deckSidewalks: a path stays whole beside a deck so short that both its cuts take one vertex", () => {
  const short = way(
      1,
      "tertiary",
      [
        [0, 0],
        [1.6, 0],
      ],
      { bridge: true, layer: 1 },
    ),
    path = way(
      2,
      "path",
      [
        [-20, 4],
        [0.8, 4],
        [20, 4],
      ],
      { layer: 1 },
    )
  assert.deepEqual(deckSidewalks([short, path]), [short, path])
})
