import assert from "node:assert/strict"
import { test } from "node:test"

import type { Lift } from "../../sim/map/index.ts"
import { CHUNKS, chunkOf } from "../chunks.ts"
import { emptySink, type Sink, type Triangles } from "../geometry.ts"
import { groundY } from "../ground.ts"
import { liftPiece, ropeClearance } from "../lifts.ts"
import { bucketPieces } from "../pieces.ts"
import { residentAround } from "../testing.ts"

/** Monzone station: the ground there is in memory for the tests, whatever lifts the map holds. */
const HERE = { x: -493.8, y: 436.9 }
residentAround([HERE], 500)

/** A chair lift of four spans, 150 m and more each, rising across the Monzone valley and crossing several chunks. */
const PTS = [-700, 300, -560, 330, -400, 380, -250, 430, -90, 470]
const lift = (
  kind: Lift["kind"],
  pts: ReadonlyArray<number> = PTS,
  stations: Lift["stations"] = [true, true],
): Lift => ({
  id: 1,
  kind,
  pts,
  stations,
})

/** What one draw of all of `l`'s spans puts in each sink. */
const drawn = (l: Lift): Sink => {
  const sink = emptySink()
  liftPiece(l).draw(() => sink, 0, l.pts.length / 2 - 2)
  return sink
}

/** The vertices of `tris` within `reach` m (east and north) of the map point (x, y), as (x, y, z) in three space. */
const near = (
  tris: Triangles,
  x: number,
  y: number,
  reach: number,
): Array<readonly [number, number, number]> => {
  const out: Array<readonly [number, number, number]> = []
  for (let k = 0; k < tris.position.length; k += 3) {
    const px = tris.position[k]!,
      pz = tris.position[k + 2]!
    if (Math.hypot(px - x, -pz - y) <= reach) out.push([px, tris.position[k + 1]!, pz])
  }
  return out
}
const highest = (v: ReadonlyArray<readonly [number, number, number]>) =>
  Math.max(...v.map((p) => p[1]))
const lowest = (v: ReadonlyArray<readonly [number, number, number]>) =>
  Math.min(...v.map((p) => p[1]))

test("a chair lift's masts stand on the ground, 9 m tall, with a station at each end", () => {
  const sink = drawn(lift("chair_lift"))
  for (const k of [1, 2, 3]) {
    const x = PTS[2 * k]!,
      y = PTS[2 * k + 1]!,
      around = near(sink.solid, x, y, 1),
      ground = groundY(x, y)
    assert.equal(near(sink.solid, x, y, 0.45).length, 36, `mast ${k} is one box, drawn once`)
    assert.ok(Math.abs(lowest(around) - (ground - 0.3)) < 0.01, `mast ${k} foot`)
    assert.ok(Math.abs(highest(around) - (ground + 9)) < 0.01, `mast ${k} top`)
  }
  for (const k of [0, 4]) {
    const x = PTS[2 * k]!,
      y = PTS[2 * k + 1]!,
      around = near(sink.solid, x, y, 4)
    // the station: a building, its roof and the bull wheel's housing over it
    assert.ok(
      Math.abs(highest(around) - (groundY(x, y) + 4.4)) < 0.01,
      `station ${k}: the bull wheel's top is where the ropes end`,
    )
  }
})

test("a ropeway's two ropes run from mast top to mast top, over every mast, sagging between, and cast no shadow", () => {
  const sink = drawn(lift("gondola"))
  assert.ok(sink.solid.position.length > 0 && !sink.buried.empty)
  for (const k of [1, 2, 3]) {
    const x = PTS[2 * k]!,
      y = PTS[2 * k + 1]!
    assert.ok(
      Math.abs(highest(near(sink.buried, x, y, 3)) - (groundY(x, y) + 9 + 0.08)) < 0.2,
      `rope over mast ${k}`,
    )
  }
  // midway between two masts the rope has sagged under the chord between their tops
  const mx = (PTS[2]! + PTS[4]!) / 2,
    my = (PTS[3]! + PTS[5]!) / 2,
    chord = (groundY(PTS[2]!, PTS[3]!) + groundY(PTS[4]!, PTS[5]!)) / 2 + 9,
    span = Math.hypot(PTS[4]! - PTS[2]!, PTS[5]! - PTS[3]!)
  const mid = highest(near(sink.buried, mx, my, 6))
  assert.ok(
    mid < chord - 0.5 * 0.012 * span && mid > chord - 2 * 0.012 * span,
    `${mid} under ${chord}`,
  )
  // two ropes, one either side of the line (2.2 m out at the cross arm)
  const dx = PTS[6]! - PTS[2]!,
    dy = PTS[7]! - PTS[3]!,
    len = Math.hypot(dx, dy)
  const sides = near(sink.buried, PTS[4]!, PTS[5]!, 3).map(
    (p) => ((p[0] - PTS[4]!) * -dy + (-p[2] - PTS[5]!) * dx) / len,
  )
  assert.ok(
    sides.some((d) => Math.abs(d - 2.2) < 0.3) && sides.some((d) => Math.abs(d + 2.2) < 0.3),
  )
})

test("a drag lift is a single rope on low poles: 6.5 m over the ground", () => {
  const tow = drawn(lift("platter"))
  const x = PTS[4]!,
    y = PTS[5]!
  assert.ok(Math.abs(highest(near(tow.solid, x, y, 1)) - (groundY(x, y) + 6.5)) < 0.01)
  assert.ok(highest(near(tow.buried, x, y, 3)) < groundY(x, y) + 6.5 + 0.2)
})

test("a magic carpet is a belt on the ground, with no mast or rope", () => {
  const carpet = lift("magic_carpet", [-600, 330, -520, 340])
  const sink = drawn(carpet)
  assert.ok(sink.buried.empty)
  for (let k = 0; k < sink.solid.position.length; k += 3) {
    const x = sink.solid.position[k]!,
      y = -sink.solid.position[k + 2]!
    assert.ok(
      sink.solid.position[k + 1]! <= groundY(x, y) + 2.2,
      "a belt and its housings stand low",
    )
  }
  assert.ok(sink.solid.position.length > 0)
})

test("an end its flag turns off (a building stands by it) has a post, not a station, under the ropes' ends", () => {
  for (const [kind, station, reach] of [
    ["chair_lift", 4.4, 2.5],
    ["platter", 3.2, 0.9],
  ] as const) {
    const without = drawn(lift(kind, PTS, [false, true])),
      x = PTS[0]!,
      y = PTS[1]!,
      ground = groundY(x, y),
      post = near(without.solid, x, y, 4)
    // the post reaches the height where the ropes end, and is no wider than its cross arm
    assert.ok(Math.abs(highest(post) - (ground + station)) < 0.01, `${kind}: the post's top`)
    assert.ok(Math.abs(lowest(post) - (ground - 0.3)) < 0.01, `${kind}: the post's foot`)
    assert.ok(post.length > 0 && near(without.solid, x, y, reach + 0.05).length === post.length)
    assert.ok(near(without.solid, PTS[8]!, PTS[9]!, 4).length > 0)
  }
})

// Regression guard for the chunk cut: a chunk draws the segments of the piece that reach it, each
// primitive in the chunk holding its middle, so across the chunks every primitive is drawn once.
test("cut into chunks, a lift's triangles are drawn once each: none twice, none lost", () => {
  const l = lift("chair_lift")
  const piece = liftPiece(l)
  const whole = drawn(l)
  const buckets = bucketPieces([piece])
  let solid = 0,
    rope = 0,
    chunks = 0
  buckets.forEach((entries, key) => {
    if (entries.length === 0) return
    chunks++
    const sink = emptySink(),
      elsewhere = emptySink()
    const at = (x: number, y: number): Sink => (chunkOf(x, y) === key ? sink : elsewhere)
    for (let n = 0; n < entries.length; n += 3) piece.draw(at, entries[n + 1]!, entries[n + 2]!)
    solid += sink.solid.position.length
    rope += sink.buried.position.length
  })
  assert.ok(chunks >= 3 && chunks < CHUNKS.x * CHUNKS.y, `${chunks} chunks`)
  assert.equal(solid, whole.solid.position.length)
  assert.equal(rope, whole.buried.position.length)
})

// Regression: each rope beam went to the chunk holding its own middle, 2.2 m off the line, but a
// chunk draws a span only when the span's centreline reaches it, so a span running 1 m under a
// chunk's edge lost the rope on the far side of that edge.
test("a span running along a chunk's edge keeps both its ropes", () => {
  // the first chunk edge north of Monzone station, to 0.25 m
  let y = HERE.y
  while (chunkOf(-450, y) === chunkOf(-450, y + 0.25)) y += 0.25
  y += 0.25
  const l = lift("gondola", [-600, y - 1, -300, y - 0.5])
  const piece = liftPiece(l)
  const whole = drawn(l)
  let rope = 0
  bucketPieces([piece]).forEach((entries, key) => {
    if (entries.length === 0) return
    const sink = emptySink(),
      elsewhere = emptySink()
    const at = (x: number, py: number): Sink => (chunkOf(x, py) === key ? sink : elsewhere)
    for (let n = 0; n < entries.length; n += 3) piece.draw(at, entries[n + 1]!, entries[n + 2]!)
    rope += sink.buried.position.length
  })
  assert.equal(rope, whole.buried.position.length)
})

test("a rope's clearance is its least height over the ground under it: negative where a rise crosses the line", () => {
  // a span of the Monzone valley's hillside: the straight rope between two station tops runs 40 m under the rise between them
  assert.ok(ropeClearance(lift("chair_lift", [-700, 100, -700, 250])) < -10)
  assert.equal(ropeClearance(lift("magic_carpet", [-600, 330, -520, 340])), Infinity)
})
