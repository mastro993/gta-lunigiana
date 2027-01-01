import assert from "node:assert/strict"
import { test } from "node:test"

import { shareWater, type Stream } from "../share-water.ts"

/** A stream of a vertex a sample, and what D8 gathers at each, km²: 0, as the catchments read it, where it meets another. */
interface Gathering extends Stream {
  readonly reads: ReadonlyArray<number>
}

/** The upstream areas of `streams`, km² to the thousandth. */
const shared = (...streams: ReadonlyArray<Gathering>) =>
  shareWater(
    streams,
    streams.map(({ reads }) => ({ x: [...reads], vertexSample: reads.map((_, k) => k) })),
    (stream, sample) => streams[stream]!.reads[sample]!,
  ).map((areas) => Array.from(areas, (a) => Math.round(a * 1000) / 1000))

const above = { ids: ["source", "x", "fork"], w: 9, reads: [1, 10, 0] },
  below = { ids: ["rejoin", "y", "mouth"], w: 9, reads: [0, 10.5, 0] },
  wide = { ids: ["fork", "a", "rejoin"], w: 8 },
  narrow = { ids: ["fork", "b", "rejoin"], w: 2 }

// Regression: D8 sends the river down one arm, which kept all of it, while the other kept the half the fork gave it, so the
// two brought one and a half rivers to the rejoin: the Torrente Verde, past its braids, had 119 km² of its 68.
test("a fork's arms share the river by their widths and bring it back whole, whichever of them D8 runs down", () => {
  const areas = shared(
    above,
    { ...wide, reads: [0, 10.2, 0] },
    { ...narrow, reads: [0, 0.1, 0] },
    below,
  )
  assert.deepEqual(areas.slice(1), [
    [8, 8.2, 8.2],
    [2, 2.1, 2.1],
    [10.3, 10.5, 10.5],
  ])
  const other = shared(
    above,
    { ...wide, reads: [0, 0.1, 0] },
    { ...narrow, reads: [0, 10.2, 0] },
    below,
  )
  assert.deepEqual(other.slice(1), [
    [8, 8.1, 8.1],
    [2, 2.2, 2.2],
    [10.3, 10.5, 10.5],
  ])
})

test("an arm too short to read is known by the stretch past it: the Verde's 27 m at Pontremoli, a stream joining at its end", () => {
  const [, short, , on, , last] = shared(
    above,
    { ids: ["fork", "join"], w: 8, reads: [0, 0] },
    { ids: ["hill", "h", "join"], w: 2, reads: [1, 3, 0] },
    { ids: ["join", "a", "rejoin"], w: 8, reads: [0, 13.1, 0] },
    { ...narrow, reads: [0, 0, 0] },
    { ...below, reads: [0, 13.5, 0] },
  )
  assert.deepEqual(short, [8, 8])
  assert.deepEqual(on, [11, 11.1, 11.1])
  assert.deepEqual(last, [13.1, 13.5, 13.5])
})

// Regression: two side arms of the Savio leave it where its line runs on, D8 took the river down them, and both carried all of it.
test("an arm that leaves a river running on shares it where D8 takes the river or the name is the river's, and the river has it back past the rejoin", () => {
  const river = { ids: ["source", "fork", "a", "rejoin", "y", "mouth"], w: 6, name: "Savio" }
  const side = { ids: ["fork", "b", "rejoin"], w: 4 }
  const taken = shared(
    { ...river, reads: [10, 0, 0.1, 0, 11, 0] },
    { ...side, reads: [0, 10.3, 0] },
  )
  assert.deepEqual(taken, [
    [10, 6, 6.1, 6.1, 11, 11],
    [4, 4.3, 4.3],
  ])
  const reads = [10, 0, 10.1, 0, 11, 0]
  const named = shared({ ...river, reads }, { ...side, name: "Savio", reads: [0, 0.2, 0] })
  assert.deepEqual(named, [
    [10, 6, 6.1, 6.1, 11, 11],
    [4, 4.2, 4.2],
  ])
  // A ditch off the river brings none of it, and leaves it whole.
  const ditch = shared({ ...river, reads }, { ...side, reads: [0, 0.2, 0] })
  assert.deepEqual(ditch, [
    [10, 10, 10.1, 10.1, 11, 11],
    [0, 0.2, 0.2],
  ])
  // The Uso's line stops short of its next piece at Bellaria: the arm that goes on keeps the river D8 sends it.
  const [, on] = shared(
    { ...river, ids: ["source", "fork", "stop"], reads: [10, 0, 0] },
    { ...side, name: "Savio", reads: [0, 10.3, 0] },
  )
  assert.deepEqual(on, [0, 10.3, 10.3])
})

test("streams that end where another starts add up, and a loop of them reads what it gathers", () => {
  const [, , on, loop] = shared(
    above,
    { ids: ["hill", "h", "fork"], w: 2, reads: [1, 2, 0] },
    { ids: ["fork", "a", "mouth"], w: 9, reads: [0, 12.5, 0] },
    { ids: ["p", "q", "p"], w: 2, reads: [0, 0.3, 0] },
  )
  assert.deepEqual(on, [12, 12.5, 12.5])
  assert.deepEqual(loop, [0, 0.3, 0.3])
})
