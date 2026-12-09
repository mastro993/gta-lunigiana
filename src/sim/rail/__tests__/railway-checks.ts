// The checks lines.test.ts, crossings.test.ts and roads.test.ts (the railway within 4 km of Monzone
// station) and lines.map-test.ts, crossings.map-test.ts and roads.map-test.ts (all of the map's)
// share: the lines, their level crossings and stations as the game reads them.
import assert from "node:assert/strict"

import { Ops } from "@typeonce/ritmo-math"

import { segDist2 } from "../../collide.ts"
import { terrainZ } from "../../map/ground.ts"
import { graph, type LevelCrossing, MAP, outlineDistance, RAIL_LIFT } from "../../map/index.ts"
import { PLATFORM_EDGE } from "../../map/kinds.ts"
import { endNode, laneOf, lanePoint } from "../../route.ts"
import { strikeIn } from "../barriers.ts"
import { approachesOf, APPROACHES, CROSSINGS, linesAtGrade } from "../crossings.ts"
import {
  CHORD,
  DRAWN_RUN,
  type Line,
  LINES,
  linesNear,
  nextStop,
  pointAt,
  runOut,
  SHARED,
  speedAt,
  stopPoint,
} from "../lines.ts"
import { trainLength } from "../models.ts"
import { nearCrossing, SPAWN_CLEAR } from "../roads.ts"

/** A part of the map's railway, by index: what the checks below visit. */
export interface RailwayPart {
  /** The lines with a point in it: indices into `LINES`. */
  readonly lines: ReadonlyArray<number>
  /** Its level crossings: indices into `MAP.railway.crossings` and `CROSSINGS`. */
  readonly boxes: ReadonlyArray<number>
  /** Its stations, by their middle: indices into `MAP.railway.stations`. */
  readonly stations: ReadonlyArray<number>
  /** Whether (x, y) lies in it. */
  readonly holds: (x: number, y: number) => boolean
}

/** The railway within `reach` m of `spot` (all of the map's with no spot). */
export const railwayAround = (
  spot?: { readonly x: number; readonly y: number },
  reach = Infinity,
): RailwayPart => {
  const holds = (x: number, y: number) =>
    spot === undefined || Ops.hypot(x - spot.x, y - spot.y) <= reach
  return {
    lines: LINES.filter((line) => line.x.some((x, k) => holds(x, line.y[k]!))).map((l) => l.index),
    boxes: [...MAP.railway.crossings.keys()].filter((b) =>
      holds(MAP.railway.crossings[b]!.x, MAP.railway.crossings[b]!.y),
    ),
    stations: [...MAP.railway.stations.keys()].filter((s) => {
      const { line, s0, s1 } = MAP.railway.stations[s]!,
        at = pointAt(LINES[line]!, (s0 + s1) / 2)
      return holds(at.x, at.y)
    }),
    holds,
  }
}

/** Whether (x, y) lies on the play area's outline, where the build cuts a line (its bounds are the box round it). */
const onEdge = (x: number, y: number) => outlineDistance(x, y) < 0.5

/**
 * How far the terrain may stand over a run-out's bed over the drawn run, and lie under it, m: as at grade in play, where the
 * rail bed keeps the grid within 0.05 m over the bed (its 0.1 m rounding) and 0.5 m under it (src/tools/rail-bed.ts).
 */
const ON_GROUND = { over: 0.05, under: 0.5 } as const

/** Whether (x, y) lies on the map's own ground, within its bounds: past them the apron is their edge drawn on outward. */
const inBounds = (x: number, y: number) => {
  const { minX, minY, maxX, maxY } = MAP.bounds
  return x >= minX && x <= maxX && y >= minY && y <= maxY
}

/**
 * How far the terrain may lie under the bed at the terminal itself, m: it lies in play, where the at-grade check of
 * src/sim/map/__tests__/rail.map-test.ts lets it lie 1 m under the bed (and more only beside a lower road running along the
 * line, whose core holds the grid): the SS62 runs 7.9 m off the Pontremolese's terminal on the north edge, 2.7 m under it, and
 * the terrain there lies 0.94 m under the bed. Past it, on the run-out's ground, `ON_GROUND` holds.
 */
const IN_PLAY_UNDER = 1

/**
 * The terrain's greatest rise over the bed of `line` from s `s` on `way` over the drawn run, and its greatest fall under it
 * past the terminal's own `IN_PLAY_UNDER`, each with how far on, m: at grade on the map's ground.
 */
const groundPast = (line: Line, s: number, way: 1 | -1) => {
  let over = { by: -Number.MAX_VALUE, at: 0 },
    under = { by: -Number.MAX_VALUE, at: 0 }
  for (let d = 0; d <= DRAWN_RUN; d++) {
    const p = pointAt(line, s + way * d)
    if (p.bridge || p.tunnel || !inBounds(p.x, p.y)) continue
    const up = terrainZ(p.x, p.y) - (p.z - RAIL_LIFT),
      down = -up - (d === 0 ? IN_PLAY_UNDER - ON_GROUND.under : 0)
    if (up > over.by) over = { by: up, at: d }
    if (down > under.by) under = { by: down, at: d }
  }
  return { over, under }
}

/**
 * Its terminus inside the map: a stop position (`railway=stop`) of the station the line calls at last, the end of its
 * platforms' extent along the line or past it, with no run-out past it.
 */
const checkTerminus = (line: Line): void => {
  const at = pointAt(line, line.length)
  assert.deepEqual(MAP.railway.lines[line.index]!.runOuts[1], [], "no run-out past a terminus")
  const last = MAP.railway.stations[line.stations.at(-1)!]!
  const stop = MAP.pois.find(
    (p) =>
      p.kind === "railway=stop" && p.name === last.name && Ops.hypot(p.x - at.x, p.y - at.y) < 0.1,
  )
  assert.ok(
    stop !== undefined,
    `line ${line.index}'s terminus at (${at.x}, ${at.y}) a stop of ${last.name}`,
  )
  assert.ok(last.s1 <= line.length, `${last.name} ends at ${last.s1}, short of ${line.length}`)
}

/**
 * Each of `lines` runs its pieces terminal to terminal from s 0, and past each terminal on the play area's outline its
 * run-out: over the drawn run, out of a tunnel, off a bridge and on the map's ground, its bed on the terrain (`ON_GROUND`; at the
 * terminal itself, in play, `IN_PLAY_UNDER`); along the map's stored track on past the terminal (`runOuts`) vertex by vertex out
 * to the run-out's length, then straight on and level past where it ends. A line to a terminus ends there (`checkTerminus`).
 */
export const checkTerminals = (lines: ReadonlyArray<number>): void => {
  for (const line of lines.map((l) => LINES[l]!)) {
    const pieces = MAP.railway.lines[line.index]!.pieces
    let length = 0
    for (const { rail } of pieces) {
      const { pts } = MAP.rail[rail]!
      for (let k = 2; k < pts.length; k += 2)
        length += Ops.hypot(pts[k]! - pts[k - 2]!, pts[k + 1]! - pts[k - 1]!)
    }
    assert.ok(Math.abs(line.length - length) < 0.01, `${line.length} m against ${length} m`)
    assert.deepEqual(
      [line.start, line.end],
      [
        -runOut(speedAt(line, 0)),
        line.terminus ? line.length : line.length + runOut(speedAt(line, line.length)),
      ],
    )
    if (line.terminus) checkTerminus(line)
    const ends = line.terminus
      ? ([[0, -1, 0]] as const)
      : ([
          [0, -1, 0],
          [line.length, 1, 1],
        ] as const)
    const ground = ends.map(([s, way]) => {
      const end = pointAt(line, s)
      assert.ok(onEdge(end.x, end.y), `terminal at (${end.x}, ${end.y}) on the play area's outline`)
      return { end, ...groundPast(line, s, way) }
    })
    assert.ok(
      ground.every(({ over, under }) => over.by <= ON_GROUND.over && under.by <= ON_GROUND.under),
      ground
        .map(
          ({ end, over, under }) =>
            `past (${end.x}, ${end.y}) the terrain ${over.by.toFixed(2)} m over the bed at ${over.at} m on, ${under.by.toFixed(2)} m under its allowance at ${under.at} m`,
        )
        .join("; "),
    )
    for (const [s, way, which] of ends) {
      const need = way < 0 ? -line.start : line.end - line.length
      let { x, y, z } = pointAt(line, s),
        d = 0
      // Up to the run-out's end: the stored track runs on to the box's edge, 3,748 m past the Genova–Pisa's west ends.
      for (const piece of MAP.railway.lines[line.index]!.runOuts[which]) {
        if (d >= need) break
        assert.deepEqual([piece.pts[0], piece.pts[1]], [x, y], "each stretch on from the last")
        for (let k = 1; k < piece.z.length && d < need; k++) {
          const px = piece.pts[2 * k]!,
            py = piece.pts[2 * k + 1]!,
            step = Ops.hypot(px - x, py - y)
          const mid = pointAt(line, s + way * Math.min(need, d + step / 2))
          assert.deepEqual([mid.bridge, mid.tunnel], [piece.bridge === true, piece.tunnel === true])
          ;[x, y, z, d] = [px, py, piece.z[k]! + RAIL_LIFT, d + step]
          if (d > need) break
          const at = pointAt(line, s + way * d)
          assert.ok(
            Ops.hypot(at.x - x, at.y - y) < 1e-6 && Math.abs(at.z - z) < 1e-6,
            `the run-out ${d.toFixed(1)} m past the terminal at (${x}, ${y}, ${z})`,
          )
        }
      }
      if (d >= need) continue
      // Straight on and level past where it ends, to the run-out's end.
      const far = pointAt(line, s + way * need),
        half = pointAt(line, s + (way * (need + d)) / 2)
      assert.ok(Math.abs(Ops.hypot(far.x - x, far.y - y) - (need - d)) < 1e-6)
      if (need - d > 2 * CHORD) assert.ok(Math.abs(far.angle - half.angle) < 1e-9)
      assert.equal(far.z, z)
      // At grade, but in the bore where the track it runs on from is one (the north terminals leave in a tunnel).
      const last =
        MAP.railway.lines[line.index]!.runOuts[which].at(-1) ??
        MAP.rail[(which === 0 ? pieces[0]! : pieces.at(-1)!).rail]!
      assert.ok(!far.bridge && !half.bridge)
      assert.equal(far.tunnel, last.tunnel === true)
      assert.equal(half.tunnel, last.tunnel === true)
    }
  }
}

/** Its crossings and stations lie at their s, the rail head `RAIL_LIFT` over the bed, and a box's road meets the rail at its level. */
export const checkAtTheirS = ({ boxes, stations }: RailwayPart): void => {
  for (const b of boxes.filter((b) => MAP.railway.crossings[b]!.line >= 0)) {
    const crossing = MAP.railway.crossings[b]!,
      at = pointAt(LINES[crossing.line]!, crossing.s)
    const node = crossing.nodes
      .map((n) => graph.nodes[n]!)
      .find((n) => Ops.hypot(n.x - at.x, n.y - at.y) < 0.05)
    assert.ok(node !== undefined, `a node of the box at s ${crossing.s}`)
    assert.ok(!at.bridge && !at.tunnel, "at grade")
    // the box's road's line, as the game reads it (`MAP.derived.crossings`: bakes.ts checks it is the road's)
    const road = MAP.derived.crossings[b]!
    const k = road.pts.findIndex(
      (v, i) => i % 2 === 0 && v === node.x && road.pts[i + 1] === node.y,
    )
    assert.ok(Math.abs(at.z - RAIL_LIFT - road.z[k / 2]!) < 0.01, `rail and road meet at the box`)
  }
  for (const station of stations.map((s) => MAP.railway.stations[s]!)) {
    const mid = (station.s0 + station.s1) / 2,
      at = pointAt(LINES[station.line]!, mid)
    const platforms = MAP.railway.platforms.flatMap((p, i) =>
      p.name === station.name && p.walkway !== true
        ? [{ ...p, ring: MAP.derived.platforms[i]![0]! }]
        : [],
    )
    assert.ok(platforms.length > 0)
    // A platform's axis is the running track beside it: the line runs along one at the station's middle (of a station with
    // platforms by several tracks, Aulla Lunigiana's, the one by its own), or along an island's other edge, a train's step
    // from it (PLATFORM_EDGE), its axis on the track across it, past its far edge (Vezzano Ligure's and Sarzana's, between
    // two lines' tracks). A side platform's edge lies a step from its own line too: its axis must lie on the line.
    let near = Number.MAX_VALUE,
      island = Number.MAX_VALUE
    for (const { axis, ring } of platforms) {
      let mine = Number.MAX_VALUE,
        edge = Number.MAX_VALUE
      for (let k = 0; k + 3 < axis.length; k += 2) {
        const [ax, ay, bx, by] = axis.slice(k, k + 4) as [number, number, number, number]
        mine = Math.min(mine, Math.sqrt(segDist2(at.x, at.y, ax, ay, bx, by).d2))
      }
      for (let k = 0; k < ring.length; k += 2) {
        const j = (k + 2) % ring.length
        edge = Math.min(
          edge,
          Math.sqrt(segDist2(at.x, at.y, ring[k]!, ring[k + 1]!, ring[j]!, ring[j + 1]!).d2),
        )
      }
      near = Math.min(near, mine)
      if (mine > edge + PLATFORM_EDGE) island = Math.min(island, edge)
    }
    assert.ok(
      near < 0.05 || island <= PLATFORM_EDGE,
      `${station.name}'s platform beside the line at its middle (${near} m, an island's edge ${island} m)`,
    )
  }
}

/**
 * For each of `lines`, `linesNear` finds its s and the distance off it beside its longest straight, and not it out of reach;
 * another line may run there too, on the same track or the next (the Pontremolese's two tracks, 4 m apart).
 */
export const checkLinesNear = (lines: ReadonlyArray<number>): void => {
  for (const line of lines.map((l) => LINES[l]!)) {
    // The middle of its longest straight between its terminals.
    let k = 1
    for (let j = 2; j + 2 < line.s.length; j++)
      if (line.s[j + 1]! - line.s[j]! > line.s[k + 1]! - line.s[k]!) k = j
    const s = (line.s[k]! + line.s[k + 1]!) / 2,
      at = pointAt(line, s)
    const off = {
      x: at.x - 5 * Ops.sin(at.angle),
      y: at.y + 5 * Ops.cos(at.angle),
    }
    const found = linesNear(off.x, off.y, 8).find((near) => near.line === line.index)
    assert.ok(found !== undefined, `line ${line.index} near its point at s ${s}`)
    assert.ok(Math.abs(found.s - s) < 0.05 && Math.abs(found.distance - 5) < 0.05)
    assert.ok(linesNear(off.x, off.y, 4).every((near) => near.line !== line.index))
  }
}

/** On each of `lines` with two stations or more, a train stops centred on the platforms and calls next at the first station ahead past its stop reach. */
export const checkStops = (lines: ReadonlyArray<number>): void => {
  const length = trainLength("atr220")
  for (const line of lines.map((l) => LINES[l]!).filter((l) => l.stations.length >= 2)) {
    const [first, second] = line.stations
    const a = MAP.railway.stations[first!]!
    assert.ok(Math.abs(stopPoint(a, 1, length) - length / 2 - (a.s0 + a.s1) / 2) < 1e-9)
    assert.ok(Math.abs(stopPoint(a, -1, length) + length / 2 - (a.s0 + a.s1) / 2) < 1e-9)
    assert.equal(nextStop(line, 0, 1, length), first)
    assert.equal(nextStop(line, stopPoint(a, 1, length), 1, length), second)
    assert.equal(nextStop(line, stopPoint(a, -1, length), -1, length), -1)
    assert.equal(nextStop(line, line.length, -1, length), line.stations.at(-1))
  }
}

/**
 * Two of `lines` share track exactly where they run the same pieces or past the same terminal (the Pontremolese's two tracks,
 * north of P.P. Chiesaccia's switch, on the single track), and there one's s lands on the other's at the same point.
 */
export const checkSharedTrack = (lines: ReadonlyArray<number>): void => {
  const length = (runs: ReadonlyArray<{ readonly from: number; readonly to: number }>) =>
    runs.reduce((sum, run) => sum + run.to - run.from, 0)
  for (const i of lines)
    for (const j of lines) {
      const onto = LINES[i]!,
        from = LINES[j]!,
        parts = SHARED[i]![j]!
      if (i === j) {
        assert.deepEqual(parts, [])
        continue
      }
      // Every stretch both run is shared, as far as both run it (a run-out as far as the shorter's).
      const runs = new Map(onto.runs.map((run) => [run.key, run.to - run.from]))
      const both = from.runs.flatMap((run) => {
        const mine = runs.get(run.key)
        return mine === undefined ? [] : [Math.min(mine, run.to - run.from)]
      })
      const sum = both.reduce((a, b) => a + b, 0)
      assert.ok(Math.abs(length(parts) - sum) < 1e-6, `lines ${i} and ${j}`)
      for (const part of parts)
        for (const t of [0, 0.5, 1]) {
          const s = part.from + (part.to - part.from) * t,
            a = pointAt(from, s),
            b = pointAt(onto, part.at + part.sign * s)
          assert.ok(Ops.hypot(a.x - b.x, a.y - b.y) < 1e-6, `lines ${i} and ${j} at s ${s}`)
        }
    }
}

/** Each of `boxes` holds every line crossing it at grade, at the map's s, its carriageway's reach along it and its strike-in at line speed. */
export const checkBoxLines = (boxes: ReadonlyArray<number>): void => {
  assert.equal(CROSSINGS.length, MAP.railway.crossings.length)
  for (const i of boxes) {
    const box = CROSSINGS[i]!,
      record = MAP.railway.crossings[i]!
    // The build names the first line through the box (−1 for a loop or siding only); the box holds every line whose track
    // runs through one of its nodes: Santo Stefano di Magra's, on the track the Parma–La Spezia and the Milano–Livorno share.
    const through = MAP.railway.lines.flatMap(({ pieces }, l) =>
      pieces.some(({ rail }) => {
        const { pts } = MAP.rail[rail]!
        return record.nodes.some((n) => {
          for (let k = 0; k < pts.length; k += 2)
            if (pts[k] === graph.nodes[n]!.x && pts[k + 1] === graph.nodes[n]!.y) return true
          return false
        })
      })
        ? [l]
        : [],
    )
    assert.deepEqual(
      box.on.map((at) => at.line),
      through,
    )
    assert.equal(through[0] ?? -1, record.line)
    for (const at of box.on) {
      const p = pointAt(LINES[at.line]!, at.s)
      assert.ok(
        record.nodes.some(
          (n) => Ops.hypot(graph.nodes[n]!.x - p.x, graph.nodes[n]!.y - p.y) < 0.06,
        ),
        `box ${i}: line ${at.line} at s ${at.s} on a node`,
      )
      if (at.line === record.line)
        assert.ok(Math.abs(at.s - record.s) < 0.06, `box ${i}: s ${at.s} against ${record.s}`)
      const width = MAP.roads[record.road]!.w
      assert.ok(at.half >= width / 2 && at.half <= width / 2 / 0.3, `box ${i}: half ${at.half}`)
      assert.equal(at.reach, strikeIn(speedAt(LINES[at.line]!, at.s)))
    }
  }
}

/** Level-aware: a line on a bridge over a traffic road in it crosses nothing there, though it passes right over it; at each of its boxes' nodes the line it crosses is at grade. */
export const checkLevels = ({ lines, boxes, holds }: RailwayPart): void => {
  // Where a line bridges a traffic road.
  let under: { line: number; x: number; y: number } | undefined
  for (const line of lines.map((l) => LINES[l]!))
    for (let k = 0; k + 1 < line.s.length && under === undefined; k++) {
      if (line.level[k] !== 1) continue
      const mid = { x: (line.x[k]! + line.x[k + 1]!) / 2, y: (line.y[k]! + line.y[k + 1]!) / 2 }
      if (!holds(mid.x, mid.y)) continue
      const road = graph.trafficEdges.find((e) => {
        const p = graph.nodes[graph.edges[e]!.a]!,
          q = graph.nodes[graph.edges[e]!.b]!
        return segDist2(mid.x, mid.y, p.x, p.y, q.x, q.y).d2 < 1
      })
      if (road !== undefined) under = { line: line.index, ...mid }
    }
  assert.ok(under !== undefined, "a rail bridge over a traffic road")
  const over = linesNear(under.x, under.y, 0.5).find((p) => p.line === under.line)
  assert.ok(over?.line === under.line && over.distance < 1e-6)
  assert.ok(pointAt(LINES[under.line]!, over.s).bridge)
  assert.deepEqual(linesAtGrade(under.x, under.y), [])
  for (const i of boxes)
    for (const at of CROSSINGS[i]!.on)
      assert.ok(
        MAP.railway.crossings[i]!.nodes.some((n) =>
          linesAtGrade(graph.nodes[n]!.x, graph.nodes[n]!.y).some((g) => g.line === at.line),
        ),
      )
}

/**
 * Each of `boxes`: stop lines 3.5–4 m from the nearest track, arms on the right spanning the road,
 * a foot crossing and a box over track no line runs armless; each traffic step into one (at least `least`) leading in.
 */
export const checkBoxes = (boxes: ReadonlyArray<number>, least: number): void => {
  const near = (x: number, y: number) => {
    let best = Number.MAX_VALUE
    for (const piece of MAP.rail)
      for (let k = 0; k + 3 < piece.pts.length; k += 2)
        best = Math.min(
          best,
          segDist2(x, y, piece.pts[k]!, piece.pts[k + 1]!, piece.pts[k + 2]!, piece.pts[k + 3]!).d2,
        )
    return Math.sqrt(best)
  }
  for (const i of boxes) {
    const c = CROSSINGS[i]!,
      width = MAP.roads[c.road]!.w
    // A road over track no line runs (a yard's siding or loop: the record names no line) has nothing to close it: armless, like a foot crossing.
    if (MAP.railway.crossings[i]!.line < 0)
      assert.ok(c.walk, `box ${i}: no line runs there, yet it has arms`)
    if (c.walk) {
      assert.deepEqual(c.approaches, [])
      continue
    }
    assert.equal(c.approaches.length, 2)
    for (const a of c.approaches) {
      const across = { x: -Ops.sin(a.heading), y: Ops.cos(a.heading) }
      // The stop line's nearer corner.
      const corner = Math.min(
        near(a.stop.x + (across.x * width) / 2, a.stop.y + (across.y * width) / 2),
        near(a.stop.x - (across.x * width) / 2, a.stop.y - (across.y * width) / 2),
      )
      assert.ok(
        corner > 3.5 - 0.05 && corner < 4 + 0.05,
        `box ${i}: stop line ${corner.toFixed(2)} m off`,
      )
      const right = (a.pivot.x - a.entry.x) * -across.x + (a.pivot.y - a.entry.y) * -across.y
      assert.ok(right > width / 2, "the post right of the way in")
      assert.ok(a.arm >= width && a.arm <= 8)
    }
  }
  // Each approach step leads into its box: it ends nearer the box than it starts, its stop line before the entry before the exit.
  let steps = 0
  for (const [key, step] of APPROACHES) {
    if (!boxes.includes(step.box)) continue
    steps++
    const edge = key >> 1,
      forward = (key & 1) === 1
    const { a, b } = graph.edges[edge]!,
      start = forward ? a : b,
      from = graph.nodes[start]!,
      to = graph.nodes[endNode(edge, forward)]!
    const c = CROSSINGS[step.box]!
    assert.ok(step.stop < step.entry && step.entry < step.exit)
    // Between a box's own nodes a step is inside it already; any other comes from outside toward it.
    if (MAP.railway.crossings[step.box]!.nodes.includes(start)) assert.ok(step.entry < 0)
    else assert.ok(Ops.hypot(to.x - c.x, to.y - c.y) < Ops.hypot(from.x - c.x, from.y - c.y))
  }
  assert.ok(steps >= least, `${steps} steps into the boxes`)
}

/** Where one of `boxes` has a plain node 20–60 m along its road, each traffic step with both leads into the box it reaches first. */
export const checkPairs = (boxes: ReadonlyArray<number>): void => {
  const traffic = new Set(graph.trafficEdges)
  const degree = (n: number) => graph.adjacency[n]!.filter((e) => traffic.has(e)).length
  // A second box on a road box's own road, 20–60 m on along a chain of plain nodes, the chain going on beyond it.
  const pair = boxes.flatMap((i): Array<[LevelCrossing, LevelCrossing]> => {
    const real = MAP.railway.crossings[i]!
    if (CROSSINGS[i]!.walk) return []
    for (const start of real.nodes) {
      let node = start,
        back = 0
      const seen = new Set(real.nodes)
      for (;;) {
        const edge = graph.adjacency[node]!.find((e) => {
          const { a, b, road } = graph.edges[e]!
          return traffic.has(e) && road === real.road && !seen.has(a === node ? b : a)
        })
        if (edge === undefined) break
        const { a, b, length } = graph.edges[edge]!
        node = a === node ? b : a
        back += length
        seen.add(node)
        if (back > 60 || degree(node) !== 2) break
        const on = graph.adjacency[node]!.some(
          (e) => e !== edge && traffic.has(e) && graph.edges[e]!.road === real.road,
        )
        if (back >= 20 && on) {
          const { x, y } = graph.nodes[node]!
          return [[real, { road: real.road, nodes: [node], x, y, line: real.line, s: real.s }]]
        }
      }
    }
    return []
  })
  assert.ok(pair.length > 0, "a road box with a plain node 20–60 m along its road")
  for (const [real, other] of pair) {
    const alone = approachesOf([real]),
      lone = approachesOf([other]),
      both = approachesOf([real, other])
    assert.equal(both.size, new Set([...alone.keys(), ...lone.keys()]).size)
    for (const [key, step] of both) {
      const a = alone.get(key),
        b = lone.get(key)
      const first = b === undefined || (a !== undefined && a.stop < b.stop) ? a! : { ...b, box: 1 }
      assert.deepEqual(step, first, `step ${key}`)
    }
  }
}

/** Every traffic step tabled into one of `boxes` has its middle, where traffic is brought out, inside the box's clearance, or is long. */
export const checkStepsClear = (boxes: ReadonlyArray<number>): void => {
  let steps = 0
  for (const [key, entry] of APPROACHES) {
    if (!boxes.includes(entry.box)) continue
    steps++
    const lane = laneOf(key >> 1, (key & 1) === 1),
      mid = lanePoint(lane, lane.length / 2, 0),
      crossing = CROSSINGS[entry.box]!
    if (Ops.hypot(mid.x - crossing.x, mid.y - crossing.y) < SPAWN_CLEAR)
      assert.equal(nearCrossing(mid.x, mid.y), true)
  }
  assert.ok(steps > 0, "steps into the boxes")
}
