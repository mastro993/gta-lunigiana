import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { pointInRing, segDist2 } from "../../collide.ts"
import {
  edgeDistance,
  edgesAcross,
  inRing,
  insideRings,
  type Rings,
  ringsDistance,
} from "../outline.ts"

/**
 * `insideRings` as a walk over every edge of every ring, which its bands replace: the even-odd
 * test, and each edge within `margin` (on it, with 0) tested beside it as a box test would.
 */
const everyEdge = (rings: Rings, x: number, y: number, margin = 0): boolean => {
  let odd = false,
    on = false
  for (const ring of rings) {
    if (pointInRing(x, y, ring)) odd = !odd
    const n = ring.length / 2
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay, bx, by] = [ring[2 * j]!, ring[2 * j + 1]!, ring[2 * i]!, ring[2 * i + 1]!]
      let near: boolean
      if (ax === bx && y >= Math.min(ay, by) && y <= Math.max(ay, by))
        near = margin > 0 ? x > ax - margin && x < ax + margin : x === ax
      else if (ay === by && x >= Math.min(ax, bx) && x <= Math.max(ax, bx))
        near = margin > 0 ? y > ay - margin && y < ay + margin : y === ay
      else {
        const { d2 } = segDist2(x, y, ax, ay, bx, by)
        near = margin > 0 ? d2 < margin * margin : d2 <= 1e-18
      }
      if (near && margin > 0) return false
      on ||= near
    }
  }
  return odd || on
}

/** An L: a 200 by 100 m foot and a 100 by 200 m leg on its west half, the notch at its north-east. */
const L = [[0, 0, 200, 0, 200, 100, 100, 100, 100, 300, 0, 300]]

test("insideRings: margins round a reflex corner are discs, beside an edge bands; an edge is inside", () => {
  // 7.07 m from the notch's corner (100, 100), beside neither of its edges
  assert.ok(insideRings(L, 95, 95, 7) && !insideRings(L, 95, 95, 7.1))
  // 3 m under the notch's south side, 3 m west of its west side
  assert.ok(insideRings(L, 150, 97, 3) && !insideRings(L, 150, 97, 3.01))
  assert.ok(insideRings(L, 97, 150, 3) && !insideRings(L, 97, 150, 3.01))
  assert.ok(!insideRings(L, 105, 105) && !insideRings(L, 150, 100.001))
  for (const [x, y] of [
    [150, 100],
    [100, 250],
    [200, 50],
    [0, 300],
    [100, 100],
  ] as const)
    assert.ok(insideRings(L, x, y), `${x}, ${y} on the outline`)
  assert.equal(ringsDistance(L, 95, 95), Math.sqrt(50))
  assert.equal(ringsDistance(L, 150, 97), 3)
})

test("insideRings: a clockwise hole is out of the area, its edge in it", () => {
  const frame = [
    [0, 0, 300, 0, 300, 300, 0, 300],
    [100, 100, 100, 200, 200, 200, 200, 100],
  ]
  assert.ok(insideRings(frame, 50, 150) && !insideRings(frame, 150, 150))
  assert.ok(insideRings(frame, 100, 150) && !insideRings(frame, 98, 150, 3))
  assert.equal(ringsDistance(frame, 150, 160), 40)
})

test("edgeDistance: beside a vertical or horizontal edge a plain difference, past its end the end's distance", () => {
  assert.equal(edgeDistance(97.3, 150, 100, 0, 100, 300), Math.abs(97.3 - 100))
  assert.equal(edgeDistance(50, -0.1, 0, 0, 200, 0), 0.1)
  assert.equal(edgeDistance(103, 304, 100, 0, 100, 300), 5)
  // a slanted edge: the foot of (300, 0) on (0, 0)–(300, 400) is (108, 144)
  assert.ok(Math.abs(edgeDistance(300, 0, 0, 0, 300, 400) - 240) < 1e-9)
  assert.equal(edgeDistance(400, -300, 0, 0, 300, 400), 500)
})

test("insideRings, and inRing of each ring: on a winding outline of many vertices, answer as a walk over every edge does", () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const tenth = (v: number) => Math.round(v * 10) / 10
  // A part mask's kind of outline on the 0.1 m lattice: slanted edges round a jagged disc, every
  // other one swapped for a vertical and a horizontal step, and a clockwise hole off its centre.
  const outer: Array<number> = []
  for (let k = 0, steps = 300; k < steps; k++) {
    const a = (2 * Math.PI * k) / steps,
      r = 2000 + 600 * (random() - 0.5)
    const x = tenth(r * Ops.cos(a)),
      y = tenth(r * Ops.sin(a))
    if (k % 2 === 0 && outer.length > 0) outer.push(outer.at(-2)!, y)
    outer.push(x, y)
  }
  const hole: Array<number> = []
  for (let k = 100; k > 0; k--) {
    const a = (2 * Math.PI * k) / 100
    hole.push(tenth(500 + 300 * Ops.cos(a)), tenth(300 * Ops.sin(a)))
  }
  const rings = [outer, hole]
  const points: Array<readonly [number, number]> = []
  for (let k = 0; k < 3000; k++) points.push([5000 * random() - 2500, 5000 * random() - 2500])
  for (const ring of rings)
    for (let i = 0, n = ring.length / 2; i < n; i++) {
      const [x, y] = [ring[2 * i]!, ring[2 * i + 1]!],
        j = (i + 1) % n
      points.push([x, y], [(x + ring[2 * j]!) / 2, (y + ring[2 * j + 1]!) / 2])
      for (const d of [1.3, 7]) points.push([x + d, y], [x, y - d], [x - d, y + d])
    }
  for (const ring of rings)
    for (const [x, y] of points)
      assert.equal(inRing(x, y, ring), pointInRing(x, y, ring), `${x}, ${y} in one ring`)
  const answers = { in: 0, out: 0, kept: 0, cut: 0 }
  // a margin not above 0 tests for on an edge, as 0 does
  for (const margin of [0, 1.3, 7, -1.5, Number.NaN])
    for (const [x, y] of points) {
      const inside = insideRings(rings, x, y, margin)
      assert.equal(inside, everyEdge(rings, x, y, margin), `${x}, ${y} with margin ${margin}`)
      if (margin === 0) answers[inside ? "in" : "out"]++
      else if (margin > 0 && insideRings(rings, x, y)) answers[inside ? "kept" : "cut"]++
    }
  // every kind of answer came up: in, out, and in but within a margin of an edge
  assert.ok(
    Object.values(answers).every((n) => n > 100),
    JSON.stringify(answers),
  )
})

test("edgesAcross: every edge whose y range meets the rows asked is visited", () => {
  let seed = 3
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // a ring winding up and down over y 0…1000, with flat steps
  const ring: Array<number> = []
  for (let k = 0; k < 200; k++)
    ring.push(10 * k, k % 7 === 0 ? (ring.at(-1) ?? 0) : 1000 * random())
  const n = ring.length / 2
  for (const [y0, y1] of [
    ...Array.from({ length: 2000 }, () => [1100 * random() - 50, 0] as const).map(
      ([y, d]) => [y, y + d + 30 * random()] as const,
    ),
    [-1e9, -10],
    [500, 500],
    [ring[1]!, ring[1]!],
  ]) {
    const seen = new Set<number>()
    edgesAcross(ring, y0, y1, (i) => seen.add(i))
    for (let i = 0; i < n; i++) {
      const ya = ring[2 * i + 1]!,
        yb = ring[2 * ((i + n - 1) % n) + 1]!
      if (Math.max(ya, yb) >= y0 && Math.min(ya, yb) <= y1)
        assert.ok(seen.has(i), `edge ${i} for rows ${y0}…${y1}`)
    }
  }
})

test("insideRings: a point a hair under a vertex on its band's floor lies on the vertex's edges", () => {
  // Five vertices over y 0…100 make bands of 20 m: (40, 40) sits on the floor of band 2, and the
  // point 1e-10 m under it, in band 1, is within 1e-9 m of both edges that meet there.
  const ring = [0, 0, 20, 50, 40, 40, 60, 100, -20, 100]
  assert.ok(insideRings([ring], 40, 40 - 1e-10))
})
