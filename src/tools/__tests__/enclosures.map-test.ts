// The enclosures of the built map against the surveys' lines, and the homes they close (issue #166):
// over the raw inputs `fetch-rt` and `fetch-lig` wrote. A map test: it reads every surveyed line.
import assert from "node:assert/strict"
import { join } from "node:path"
import { type TestContext, test } from "node:test"

import { staticGrid } from "../../sim/collide.ts"
import { inPlay } from "../../sim/map/index.ts"
import { isDrivable, isEnclosure } from "../../sim/map/kinds.ts"
import { wallsNear } from "../../sim/map/walls.ts"
import { inRings, ringBox } from "../geometry.ts"
import { ligFolders } from "../liguria.ts"
import { wholeMap } from "../map-file.ts"
import { PARTS } from "../region.ts"
import { segIndex } from "../spatial-index.ts"
import { hasKerbs } from "../spawns.ts"
import { nc5Enclosures, shpEnclosures } from "../survey-enclosures.ts"

const ROOT = join(import.meta.dirname, "../../..")
const MAP = wholeMap()

/** Asserts that `hit` of `all` is at least the share `min`, and prints it. */
const atLeast = (t: TestContext, what: string, hit: number, all: number, min: number): void => {
  t.diagnostic(`${what}: ${hit} of ${all}, ${((100 * hit) / all).toFixed(1)}%`)
  assert.ok(all > 0 && hit >= min * all, `${what}: ${hit} of ${all}, under ${100 * min}%`)
}

test("95% of each survey's walls, fences and hedges clear of the streets, the ways, the track and the houses stand on the map, each within 0.3 m of its line and of its kind", (t) => {
  const surveys = {
    "CTR 2019": shpEnclosures(join(ROOT, "data/raw/rt/ctr"), "ctr2019"),
    "CTR 2009": shpEnclosures(join(ROOT, "data/raw/rt/ctr2009"), "ctr2009"),
    DBT: shpEnclosures(join(ROOT, "data/raw/rt/dbt2k"), "dbt2k"),
    NC5: nc5Enclosures(ligFolders(ROOT, PARTS).map((dir) => join(dir, "nc5"))),
  }
  const built = segIndex<string>(),
    ways = segIndex<null>()
  for (const { kind, pts } of MAP.barriers) if (isEnclosure(kind)) built.addLine(pts, 0.3, kind)
  for (const r of MAP.roads)
    if (r.tunnel !== true)
      ways.addLine(
        r.pts,
        r.w / 2 + (isDrivable(r.cls) && r.bridge !== true ? (hasKerbs(r) ? 2.35 : 1.25) : 0) + 0.6,
        null,
      )
  for (const { pts, bridge, tunnel } of MAP.rail)
    if (bridge !== true && tunnel !== true) ways.addLine(pts, 2.6, null)
  const boxes = MAP.buildings.map((b) => ringBox(b.outer)),
    houses = staticGrid(boxes.length, (k) => boxes[k]!, 64)
  const housed = (x: number, y: number) => {
    let hit = false
    houses(x, y, x, y, (k) => (hit ||= inRings([MAP.buildings[k]!.outer], x, y)))
    return hit
  }
  for (const [survey, lines] of Object.entries(surveys)) {
    let all = 0,
      hit = 0
    for (const { kind, pts } of lines)
      for (let k = 0; k + 3 < pts.length; k += 2) {
        const x = (pts[k]! + pts[k + 2]!) / 2,
          y = (pts[k + 1]! + pts[k + 3]!) / 2,
          length = Math.hypot(pts[k + 2]! - pts[k]!, pts[k + 3]! - pts[k + 1]!)
        if (length < 1 || ways.covers(x, y) || housed(x, y)) continue
        all += length
        let found = false
        built.within(x, y, ({ data }) => (found ||= data === kind))
        if (found) hit += length
      }
    atLeast(t, `${survey}: metres of line`, Math.round(hit), Math.round(all), 0.95)
  }
})

test("no enclosure stands on a line the trains run", () => {
  const near = segIndex<null>()
  for (const { pts, kind } of MAP.barriers) if (isEnclosure(kind)) near.addLine(pts, 1.44, null)
  for (const { kind, bridge, tunnel, pts } of MAP.rail) {
    if (kind !== undefined || bridge === true || tunnel === true) continue
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const n = Math.max(1, Math.ceil(Math.hypot(pts[k + 2]! - pts[k]!, pts[k + 3]! - pts[k + 1]!)))
      for (let s = 0; s <= n; s++) {
        const x = pts[k]! + ((pts[k + 2]! - pts[k]!) * s) / n,
          y = pts[k + 1]! + ((pts[k + 3]! - pts[k + 1]!) * s) / n
        assert.ok(!near.covers(x, y), `on the track at (${x.toFixed(1)}, ${y.toFixed(1)})`)
      }
    }
  }
})

/** The flood's cell, m, and how far past its square it reads. */
const CELL = 0.5
const PAD = 60

/** How many of the villette whose middle lies in the square of side `side` m at (x0, y0) someone on foot from a road there can walk up to, and how many there are. */
const reached = (x0: number, y0: number, side: number): readonly [number, number] => {
  const n = Math.round((side + 2 * PAD) / CELL),
    ox = x0 - PAD,
    oy = y0 - PAD,
    state = new Uint8Array(n * n)
  const at = (x: number, y: number) => Math.floor((y - oy) / CELL) * n + Math.floor((x - ox) / CELL)
  // Every walk wall, drawn on the cells with no gap a flood over their sides could pass.
  for (const w of wallsNear("walk", ox, oy, ox + side + 2 * PAD, oy + side + 2 * PAD)) {
    const steps = Math.max(1, Math.ceil(Math.hypot(w.bx - w.ax, w.by - w.ay) / 0.1))
    for (let k = 0; k <= steps; k++) {
      const x = w.ax + ((w.bx - w.ax) * k) / steps,
        y = w.ay + ((w.by - w.ay) * k) / steps
      if (x > ox && y > oy && x < ox + n * CELL && y < oy + n * CELL) state[at(x, y)] = 1
    }
  }
  const roads = segIndex<null>()
  for (const r of MAP.roads)
    if (isDrivable(r.cls) && r.tunnel !== true) roads.addLine(r.pts, r.w / 2, null)
  const queue: Array<number> = []
  for (let k = 0; k < n * n; k++) {
    const x = ox + ((k % n) + 0.5) * CELL,
      y = oy + (Math.floor(k / n) + 0.5) * CELL
    if (state[k] === 0 && inPlay(x, y) && roads.covers(x, y)) {
      state[k] = 2
      queue.push(k)
    }
  }
  while (queue.length > 0) {
    const k = queue.pop()!,
      i = k % n
    for (const [m, inside] of [
      [k + 1, i + 1 < n],
      [k - 1, i > 0],
      [k + n, k + n < n * n],
      [k - n, k >= n],
    ] as const)
      if (inside && state[m] === 0) {
        state[m] = 2
        queue.push(m)
      }
  }
  let all = 0,
    hit = 0
  for (const { type, annexOf, outer } of MAP.buildings) {
    if (type !== "villetta" || annexOf !== undefined) continue
    const [bx0, by0, bx1, by1] = ringBox(outer),
      cx = (bx0 + bx1) / 2,
      cy = (by0 + by1) / 2
    if (cx < x0 || cy < y0 || cx >= x0 + side || cy >= y0 + side) continue
    all++
    let up = false
    for (let v = 0; v < outer.length && !up; v += 2) {
      const w = (v + 2) % outer.length,
        dx = outer[w]! - outer[v]!,
        dy = outer[w + 1]! - outer[v + 1]!,
        length = Math.hypot(dx, dy) || 1
      for (let s = 0.1; s < 1 && !up; s += 0.2)
        up =
          state[
            at(
              outer[v]! + dx * s + (dy / length) * 1.2,
              outer[v + 1]! + dy * s - (dx / length) * 1.2,
            )
          ] === 2
    }
    if (up) hit++
  }
  return [hit, all]
}

test("at least 90% of the villette on surveyed ground can be reached on foot from a road, round Aulla, Sarzana, Fivizzano, Marina di Carrara, Pontremoli and Bagnone", (t) => {
  let all = 0,
    hit = 0
  for (const [name, x, y] of [
    ["Aulla", -13_000, 6_200],
    ["Sarzana", -14_700, -4_900],
    ["Fivizzano", -900, 8_000],
    ["Marina di Carrara", -8_400, -12_900],
    ["Pontremoli", -20_100, 23_500],
    ["Bagnone", -10_100, 15_200],
  ] as const) {
    const [h, a] = reached(x, y, 800)
    t.diagnostic(`${name}: ${h} of ${a}`)
    hit += h
    all += a
  }
  atLeast(t, "villette reached", hit, all, 0.9)
})
