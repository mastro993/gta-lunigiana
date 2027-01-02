import assert from "node:assert/strict"
import { test } from "node:test"

import { Collide2, Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { carCircles, carRadius, clearOf } from "../body.ts"
import { fillPolygon, inRings, moveCircles, pushOutSegments, staticGrid } from "../collide.ts"
import { VEHICLE_MODELS, VEHICLES } from "../vehicles.ts"

test("moveCircles: no tunnelling, sliding, a 3-circle car stops at the wall", () => {
  const long = { ax: 5, ay: -50, bx: 5, by: 50 }
  const fast = moveCircles({ x: 0, y: 0 }, [{ x: 0, y: 0 }], { x: 1000, y: 0 }, 0.5, [long])
  assert.ok(fast.blocked && fast.position.x < 4.5)
  const slid = moveCircles({ x: 0, y: 0 }, [{ x: 0, y: 0 }], { x: 10, y: 10 }, 0.5, [
    { ax: 0, ay: 10, bx: 10, by: 0 },
  ])
  assert.ok(
    slid.blocked && slid.position.x + slid.position.y < 10 - 0.5 * Math.SQRT2 + 0.05,
    JSON.stringify(slid),
  )
  const car = moveCircles(
    { x: 0, y: 0 },
    [
      { x: -1.4, y: 0 },
      { x: 0, y: 0 },
      { x: 1.4, y: 0 },
    ],
    { x: 10, y: 0 },
    0.9,
    [long],
  )
  assert.ok(Math.abs(car.position.x - (5 - 0.9 - 1.4)) < 0.02, JSON.stringify(car))
})

// It sweeps no wall off a circle's way: one left out by mistake would let a car through.
test("moveCircles is blocked exactly where one of the body's circles would meet a wall on its way", () => {
  const body = [-1.4, 0, 1.4].map((x) => ({ x, y: 0 })),
    r = 0.9,
    random = Random.make(7)
  let met = 0,
    passed = 0
  while (met + passed < 4000) {
    const [ax, ay, bx, by, dx, dy] = Array.from({ length: 6 }, () => random.range(-6, 6))
    const wall = { ax: ax!, ay: ay!, bx: bx!, by: by! },
      way = { x: dx!, y: dy! }
    if (!body.every(({ x, y }) => clearOf([wall], x, y, r))) continue
    const meets = body.some((c) => Collide2.sweepCircleSegment(c, way, r, wall) !== undefined)
    assert.equal(moveCircles({ x: 0, y: 0 }, body, way, r, [wall]).blocked, meets)
    if (meets) met++
    else passed++
  }
  assert.ok(met > 1000 && passed > 1000, `${met} met a wall, ${passed} passed`)
  // one it only comes up to, at the very end of its way
  const wall = { ax: 5, ay: -1, bx: 5, by: 1 }
  assert.ok(moveCircles({ x: 0, y: 0 }, [{ x: 0, y: 0 }], { x: 4.5, y: 0 }, 0.5, [wall]).blocked)
})

// Regression: one push-out pass left circles inside the other wall of a narrow V (traffic wedged in corners).
test("push-out frees a circle caught in an acute corner of two walls", () => {
  const vee = [
    { ax: 0, ay: 0, bx: 10, by: 5 },
    { ax: 0, ay: 0, bx: 10, by: -5 },
  ]
  const out = pushOutSegments({ x: 0.9, y: 0.1 }, 0.5, vee)
  assert.ok(clearOf(vee, out.x, out.y, 0.5, 0.001), JSON.stringify(out))
  const moved = moveCircles({ x: 0.9, y: 0.1 }, [{ x: 0, y: 0 }], { x: -1, y: 0 }, 0.5, vee)
  assert.ok(clearOf(vee, moved.position.x, moved.position.y, 0.5, 0.001), JSON.stringify(moved))
})

// Regression: the truck's three circles did not touch, leaving 1.2 m deep notches that people, trunks and cars sat in.
test("vehicle bodies: the circles fill the drawn body to within 0.15 m all along its sides", () => {
  for (const model of VEHICLE_MODELS) {
    const { length, width } = VEHICLES[model]
    const k = length / 2 - width / 2,
      r = carRadius(model),
      side = width / 2 - 0.15
    const circles = carCircles(model, 0)
    for (let along = -k; along <= k; along += 0.05) {
      assert.ok(
        circles.some((c) => Vec2.distance({ x: along, y: side }, c) <= r),
        `${model}: a notch at ${along.toFixed(2)} m`,
      )
    }
  }
})

test("fillPolygon fills a block with the pixels a fill of a block round it sets there, anywhere on the lattice", () => {
  // A square with a square hole, on 2 m pixels from (10, 20), no edge on a pixel's centre: its
  // pixels run c −8 … 6 and r −8 … 6, the hole's c −3 … 1 and r −3 … 1.
  const rings = [
    [-5.5, 4.5, 24.5, 4.5, 24.5, 34.5, -5.5, 34.5],
    [4.5, 14.5, 4.5, 24.5, 14.5, 24.5, 14.5, 14.5],
  ]
  /** The pixels of `block` the fill sets, as "c,r". */
  const filled = (block: { c0: number; r0: number; cols: number; rows: number }) => {
    const set: Array<string> = []
    fillPolygon(rings, 10, 20, 2, block, (k) =>
      set.push(`${block.c0 + (k % block.cols)},${block.r0 + Math.floor(k / block.cols)}`),
    )
    return set
  }
  const round = new Set(filled({ c0: -10, r0: -10, cols: 20, rows: 20 }))
  assert.equal(round.size, 15 * 15 - 5 * 5)
  for (const block of [
    { c0: -9, r0: -9, cols: 4, rows: 3 },
    { c0: -3, r0: -4, cols: 7, rows: 6 },
    { c0: 0, r0: 0, cols: 9, rows: 9 },
    { c0: 5, r0: -12, cols: 6, rows: 20 },
  ]) {
    const inside = [...round].filter((p) => {
      const [c, r] = p.split(",").map(Number) as [number, number]
      return (
        c >= block.c0 && c < block.c0 + block.cols && r >= block.r0 && r < block.r0 + block.rows
      )
    })
    assert.deepEqual(filled(block).sort(), inside.sort(), JSON.stringify(block))
  }
})

test("fillPolygon sets each pixel whose centre lies in the rings once, however long or flat their edges", () => {
  const random = Random.make(11)
  for (let round = 0; round < 40; round++) {
    /** A star round (0, 0), its points from `least` to `most` m out. */
    const star = (points: number, least: number, most: number) =>
      Array.from({ length: points }, (_, k) => {
        const out = random.range(least, most),
          turn = (2 * Math.PI * k) / points
        return [out * Ops.cos(turn), out * Ops.sin(turn)]
      }).flat()
    const rings = [star(3 + (round % 9), 12, 60), star(5, 2, 8)],
      block = { c0: -25, r0: -20, cols: 40, rows: 45 },
      set = new Uint8Array(block.cols * block.rows)
    fillPolygon(rings, 3, -1, 2, block, (k) => set[k]!++)
    for (let k = 0; k < set.length; k++) {
      const x = 3 + (block.c0 + (k % block.cols) + 0.5) * 2,
        y = -1 + (block.r0 + Math.floor(k / block.cols) + 0.5) * 2
      assert.equal(set[k], inRings(rings, x, y) ? 1 : 0, `round ${round}, (${x}, ${y})`)
    }
  }
})

test("staticGrid visits each item whose cells a box overlaps once, cells south to north and west to east, each cell's by index", () => {
  // Boxes scattered over 2 × 1 km with wide gaps (most cells empty), some spanning many cells.
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const boxes = Array.from({ length: 400 }, () => {
    const x = 2000 * random() - 500,
      y = 1000 * random() + 30,
      w = random() < 0.1 ? 300 * random() : 20 * random()
    return [x, y, x + w, y + 0.5 * w] as const
  })
  const cell = 32,
    at = [-700, 0] as const
  const grid = staticGrid(boxes.length, (k) => boxes[k]!, cell, at)
  const of = (v: number, o: number) => Math.floor((v - o) / cell)
  for (let q = 0; q < 300; q++) {
    const x = 2600 * random() - 900,
      y = 1400 * random() - 200,
      w = 400 * random(),
      h = 400 * random()
    const got: Array<number> = []
    grid(x, y, x + w, y + h, (k) => got.push(k))
    // The same walk over every cell of the box, from the items' own boxes.
    const want: Array<number> = []
    for (let r = of(y, at[1]); r <= of(y + h, at[1]); r++)
      for (let c = of(x, at[0]); c <= of(x + w, at[0]); c++)
        boxes.forEach((b, k) => {
          if (want.includes(k)) return
          if (
            of(b[0], at[0]) <= c &&
            c <= of(b[2], at[0]) &&
            of(b[1], at[1]) <= r &&
            r <= of(b[3], at[1])
          )
            want.push(k)
        })
    assert.deepEqual(got, want, `query ${q}`)
  }
})

// Regression: a grid's cells counted from its items' lowest corner, so an item far off south-west
// (a map part joining) moved every cell and reordered what a query hands back by Monzone: the
// traffic edges Populate picks from, and so every draw on the shared Rng after it.
test("staticGrid on a fixed corner: an item far off south-west moves no cell, so a query hands back the same items in the same order", () => {
  // Points on a 7 m lattice round (100, 50), 32 m cells, and one more 1,003 m and 2,402 m off.
  const near = Array.from({ length: 64 }, (_, k) => [100 + 7 * (k % 8), 50 + 7 * Math.floor(k / 8)])
  const far = [...near, [-903, -2352]]
  const order = (points: ReadonlyArray<ReadonlyArray<number>>, at?: readonly [number, number]) => {
    const grid = staticGrid(
      points.length,
      (k) => [points[k]![0]!, points[k]![1]!, points[k]![0]!, points[k]![1]!],
      32,
      at,
    )
    const out: Array<number> = []
    grid(90, 40, 170, 110, (k) => out.push(k))
    return out
  }
  assert.equal(order(near).length, 64)
  assert.notDeepEqual(order(far), order(near), "from the items' corner, the far item reorders them")
  assert.deepEqual(order(far, [-2900, -6100]), order(near, [-2900, -6100]))
  // Every item once, whatever the corner.
  assert.deepEqual(
    order(far, [-2900, -6100]).sort((a, b) => a - b),
    near.map((_, k) => k),
  )
})
