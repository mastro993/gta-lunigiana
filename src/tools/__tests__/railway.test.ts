import assert from "node:assert/strict"
import { test } from "node:test"

import { findLines } from "../rail-graph.ts"
import { crossingBoxes, maxspeedOf, stationsOf, terminiOf } from "../railway.ts"

const piece = (pts: ReadonlyArray<number>, maxspeed?: number) => ({
  ...(maxspeed === undefined ? {} : { maxspeed }),
  pts,
  z: Array.from({ length: pts.length / 2 }, () => 100),
})

// A line from (0, 0) east to (300, 10) in five pieces (the last one drawn backwards), a branch
// leaving it at (100, 0) for (150, 60), and a loop beside it from (50, 0) to (150, 0).
const rail = [
  piece([0, 0, 50, 0], 80),
  piece([50, 0, 100, 0], 80),
  piece([100, 0, 150, 0], 80),
  piece([150, 0, 200, 0], 80),
  piece([300, 10, 200, 0], 100),
  piece([100, 0, 150, 60]),
  piece([50, 0, 50, 5, 150, 5, 150, 0]),
]
const lines = findLines(rail, () => true)

test("maxspeedOf merges the pieces of one limit, and a line with no tag has none", () => {
  const [main, branch] = lines
  assert.deepEqual(
    main!.pieces.map((p) => p.rail),
    [0, 1, 2, 3, 4],
  )
  assert.deepEqual(maxspeedOf(main!, rail), [
    [0, 200, 80],
    [200, 300.5, 100],
  ])
  assert.deepEqual(
    branch!.pieces.map((p) => p.rail),
    [0, 1, 5],
  )
  assert.deepEqual(maxspeedOf(branch!, rail), [[0, 100, 80]], "the untagged branch has no limit")
})

test("crossingBoxes groups a road's crossing nodes within 10 m, at the line's s of the one on it", () => {
  const boxes = crossingBoxes(
    [
      { road: 4, node: 11, x: 300, y: 10, piece: 4, vertex: 0, end: false }, // the line's end: piece 4 is walked backwards
      { road: 7, node: 20, x: 150, y: 5, piece: 6, vertex: 2, end: false }, // the loop's crossing, 5 m from the line's
      { road: 7, node: 21, x: 150, y: 0, piece: 3, vertex: 0, end: false },
      { road: 7, node: 30, x: 50, y: 5, piece: 6, vertex: 1, end: false }, // 100 m on, a vertex of the loop alone: a box on no line
    ],
    lines,
    rail,
  )
  assert.deepEqual(
    boxes.map(({ road, nodes, line, s }) => ({ road, nodes, line, s })),
    [
      { road: 4, nodes: [11], line: 0, s: 300.5 },
      { road: 7, nodes: [20, 21], line: 0, s: 150 },
      { road: 7, nodes: [30], line: -1, s: -1 },
    ],
  )
  assert.deepEqual([boxes[1]!.x, boxes[1]!.y], [150, 2.5])
})

// Regression: the driveway 1455968336 ends on the Pontremolese's track at Santo Stefano di Magra (the graph drops its tip there:
// nobody drives onto the track), and made a box whose far stop line, laid on past the road's end, stood 0.65 m from the second
// track.
test("crossingBoxes makes no box where a road only ends on the track, but one where two roads meet across it", () => {
  const boxes = crossingBoxes(
    [
      { road: 4, node: 11, x: 300, y: 10, piece: 4, vertex: 0, end: true }, // a driveway ending on the track
      { road: 7, node: 21, x: 150, y: 0, piece: 3, vertex: 0, end: true }, // a road OSM splits at the track
      { road: 8, node: 21, x: 150, y: 0, piece: 3, vertex: 0, end: true },
      { road: 9, node: 22, x: 100, y: 0, piece: 2, vertex: 0, end: false }, // a road through the track
    ],
    lines,
    rail,
  )
  assert.deepEqual(
    boxes.map(({ road, nodes }) => ({ road, nodes })),
    [
      { road: 7, nodes: [21] },
      { road: 9, nodes: [22] },
    ],
  )
})

test("stationsOf spans a station's platforms beside the line and its stop nodes, on the biggest platform's side", () => {
  const [main] = lines
  const platform = (x0: number, x1: number, y0: number, y1: number, name: string) => ({
    rings: [[x0, y0, x1, y0, x1, y1, x0, y1]],
    name,
    area: (x1 - x0) * (y1 - y0),
  })
  const stations = stationsOf(
    [main!],
    [
      platform(20, 80, -6, -1.6, "Sud"), // right of the line, which runs east
      platform(30, 60, 1.6, 3, "Sud"), // a smaller one on the left
      platform(120, 160, 1.6, 4, "Nord"),
      platform(20, 80, 10, 14, "Sud"), // 10 m off: not beside the line
    ],
    [
      { name: "Sud", x: 15, y: 0 }, // a stop position before the platforms
      { name: "Nord", x: 140, y: 30 }, // the station node on the building, 30 m off
    ],
  )
  assert.deepEqual(stations, [
    { name: "Sud", line: 0, s0: 15, s1: 80, side: 1 },
    { name: "Nord", line: 0, s0: 120, s1: 160, side: -1 },
  ])
})

// Regression: Pontremoli's 307 m platform, 5.9 m wide beside a line that bows 20 m, got the side across the line: its station's side
// was where the middle of its ring lies, which for a long platform on the outside of a bend is across the line.
test("stationsOf puts a long platform on the outside of a bend on the side it lies", () => {
  const ys = [0, 50, 100, 150, 200, 250, 300]
  const bow = (y: number) => 20 * (1 - ((y - 150) / 150) ** 2)
  const bent = findLines([piece(ys.flatMap((y) => [bow(y), y]))], () => true)
  // East of a line running north is its right: side 1.
  const stations = stationsOf(
    bent,
    [
      {
        rings: [
          [
            ...ys.flatMap((y) => [bow(y) + 2, y]),
            ...ys.toReversed().flatMap((y) => [bow(y) + 7.7, y]),
          ],
        ],
        name: "Pontremoli",
        area: 1700,
      },
    ],
    [],
  )
  assert.deepEqual(
    stations.map((s) => s.side),
    [1],
  )
})

test("terminiOf keys a route's end by its shipped point, on the pieces of the way it comes in on that end there", () => {
  const v = (x: number, y: number, id?: string) => (id === undefined ? { x, y } : { x, y, id })
  // Way 7 ends at stop "t" (its second piece runs on from it); way 8 runs through "u" inside a piece.
  const shipped = [
    { r: { id: 7, pts: [v(0, 0, "a"), v(100.04, 0, "t")] }, pts: [0, 0, 100, 0] },
    { r: { id: 7, pts: [v(100.04, 0, "t"), v(200, 0)] }, pts: [100, 0, 200, 0] },
    { r: { id: 8, pts: [v(0, 50), v(100, 50, "u"), v(200, 50)] }, pts: [0, 50, 100, 50, 200, 50] },
  ]
  assert.deepEqual(
    terminiOf(shipped, [
      { node: "t", way: 7, station: "T" },
      { node: "t", way: 9, station: "T" },
      { node: "u", way: 8, station: "U" },
    ]),
    new Map([["100,0", { pieces: new Set([0, 1]), station: "T" }]]),
  )
})
