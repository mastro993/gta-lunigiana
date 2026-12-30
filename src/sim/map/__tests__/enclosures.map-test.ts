import assert from "node:assert/strict"
import { type TestContext, test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { hasKerbs } from "../../../tools/spawns.ts"
import { distanceToSegment } from "../../collide.ts"
import { roadOf, walkSide } from "../../route.ts"
import { graph, WALL, wallsNear } from "../index.ts"
import { isBored, isDrivable, isEnclosure } from "../kinds.ts"
import { bucketed, segsOf, WHOLE } from "./map-checks.ts"

// Map checks (pnpm test:map): every garden wall, fence and hedge of the map (issue #166).
const ENCLOSURES = WHOLE.barriers.filter((b) => isEnclosure(b.kind))
const SAID = { wall: WALL.low, fence: WALL.fence, hedge: WALL.hedge } as const

test("the map holds garden walls, fences and hedges, each stopping people and vehicles and saying what it is, in the middle of every stretch but at a tunnel's mouth, whose bore opens it", () => {
  const bores = WHOLE.roads
    .filter((r) => isBored(r))
    .flatMap((r) => segsOf(r.pts).map((s) => ({ s, half: r.w / 2 })))
  for (const kind of ["wall", "fence", "hedge"] as const) {
    const lines = ENCLOSURES.filter((b) => b.kind === kind && b.height === undefined)
    assert.ok(lines.length > 1000, `${lines.length} of kind ${kind}`)
    // One in seven, over the whole map: each reads its tile's broad phase.
    for (let k = 0; k < lines.length; k += 7) {
      const s = segsOf(lines[k]!.pts)[0]!,
        x = (s.ax + s.bx) / 2,
        y = (s.ay + s.by) / 2
      if (bores.some((b) => distanceToSegment(b.s.ax, b.s.ay, b.s.bx, b.s.by, x, y) < b.half + 0.1))
        continue
      for (const by of ["walk", "drive"] as const)
        assert.ok(
          wallsNear(by, x - 0.5, y - 0.5, x + 0.5, y + 0.5).some(
            (w) =>
              (w.flags & SAID[kind]) !== 0 &&
              distanceToSegment(w.ax, w.ay, w.bx, w.by, x, y) < 0.11,
          ),
          `no ${kind} for ${by} at (${x.toFixed(1)}, ${y.toFixed(1)})`,
        )
    }
  }
})

test("no enclosure stands in the strip beside a street: 2.35 m past a carriageway cars park along, 1.25 m past any other", () => {
  const streets = WHOLE.roads.filter(
    (r) => isDrivable(r.cls) && r.tunnel !== true && r.bridge !== true,
  )
  // The strip a line is moved to, less its tolerance (`MOVED_TOL`) and the 0.1 m grid.
  const stripOf = (r: (typeof streets)[number]) => r.w / 2 + (hasKerbs(r) ? 2.35 : 1.25) - 0.25
  const near = bucketed(
    streets.flatMap((r) => segsOf(r.pts).map((s) => ({ s, r }))),
    ({ s }) => [s.ax, s.ay, s.bx, s.by],
    12,
  )
  for (const { kind, pts } of ENCLOSURES)
    for (const { ax, ay, bx, by } of segsOf(pts)) {
      const n = Math.max(1, Math.ceil(Ops.hypot(bx - ax, by - ay) / 2))
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n,
          y = ay + ((by - ay) * k) / n
        for (const { s, r } of near(x, y)) {
          const d = distanceToSegment(s.ax, s.ay, s.bx, s.by, x, y)
          if (d < stripOf(r))
            assert.fail(
              `${kind} at (${x.toFixed(1)}, ${y.toFixed(1)}), ${d.toFixed(2)} m off road ${r.id}, ${r.w} m wide`,
            )
        }
      }
    }
})

test("at most 1% of the walkers' line along the streets is blocked by an enclosure", (t: TestContext) => {
  let read = 0,
    blocked = 0
  const what = WALL.low | WALL.fence | WALL.hedge
  for (const edge of graph.walkEdges) {
    const road = roadOf(edge)
    if (!isDrivable(road.cls)) continue
    const a = graph.edgeA(edge),
      b = graph.edgeB(edge),
      [ax, ay, bx, by] = [graph.nodeX(a), graph.nodeY(a), graph.nodeX(b), graph.nodeY(b)],
      length = Ops.hypot(bx - ax, by - ay),
      side = walkSide(road)
    for (const sign of [1, -1]) {
      const x = (ax + bx) / 2 + (sign * side * (by - ay)) / length,
        y = (ay + by) / 2 - (sign * side * (bx - ax)) / length
      read++
      if (
        wallsNear("walk", x - 0.35, y - 0.35, x + 0.35, y + 0.35).some(
          (w) => (w.flags & what) !== 0 && distanceToSegment(w.ax, w.ay, w.bx, w.by, x, y) < 0.35,
        )
      )
        blocked++
    }
  }
  t.diagnostic(`${blocked} of ${read} points, ${((100 * blocked) / read).toFixed(2)}%`)
  assert.ok(read > 10_000 && blocked <= 0.01 * read, `${blocked} of ${read}`)
})
