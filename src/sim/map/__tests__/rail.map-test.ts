import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { MOUTH } from "../../../tools/grid-claims.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { RAIL_PASS } from "../../../tools/profiles.ts"
import { segDist2 } from "../../collide.ts"
import { terrainZ } from "../ground.ts"
import { heightAt, MAP, outlineDistance, RAIL_KINDS, type Rail, type Road } from "../index.ts"
import { isDrivable } from "../kinds.ts"

const { hypot } = Ops
/** The roads, water and buildings live in the tiles: these checks read them all, joined in the whole map's order. */
const WHOLE = wholeMap()
/** A flat polyline's vertices as "x,y" keys: shared vertices are bit-identical (both rounded to 0.1 m). */
const keyAt = (pts: ReadonlyArray<number>, i: number) => `${pts[2 * i]},${pts[2 * i + 1]}`
const ends = (r: Rail) => [keyAt(r.pts, 0), keyAt(r.pts, r.pts.length / 2 - 1)] as const
const running = MAP.rail.filter((r) => r.kind === undefined)
const atGrade = MAP.rail.filter((r) => r.bridge !== true && r.tunnel !== true)

/** Each line's pieces chained end to end (flat x, y), terminal to terminal: the running track as the lines run it. */
const chains = (): Array<Array<number>> =>
  MAP.railway.lines.map(({ pieces }) => {
    const pts: Array<number> = []
    for (const { rail, rev } of pieces) {
      const p = MAP.rail[rail]!.pts,
        n = p.length / 2
      for (let k = pts.length === 0 ? 0 : 1; k < n; k++) {
        const j = rev ? n - 1 - k : k
        pts.push(p[2 * j]!, p[2 * j + 1]!)
      }
    }
    return pts
  })

/** Where segment a of polyline `p` (from vertex i) crosses segment b of `q` (from vertex j): t and u along them. */
const crossingsOf = (p: ReadonlyArray<number>, q: ReadonlyArray<number>) => {
  const out: Array<{ x: number; y: number; i: number; t: number; j: number; u: number }> = []
  for (let i = 0; i + 3 < p.length; i += 2)
    for (let j = 0; j + 3 < q.length; j += 2) {
      const ex = p[i + 2]! - p[i]!,
        ey = p[i + 3]! - p[i + 1]!,
        fx = q[j + 2]! - q[j]!,
        fy = q[j + 3]! - q[j + 1]!,
        den = ex * fy - ey * fx
      if (den === 0) continue
      const t = ((q[j]! - p[i]!) * fy - (q[j + 1]! - p[i + 1]!) * fx) / den,
        u = ((q[j]! - p[i]!) * ey - (q[j + 1]! - p[i + 1]!) * ex) / den
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1)
        out.push({ x: p[i]! + ex * t, y: p[i + 1]! + ey * t, i: i / 2, t, j: j / 2, u })
    }
  return out
}
const box = (pts: ReadonlyArray<number>) => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (let i = 0; i < pts.length; i += 2)
    [x0, y0, x1, y1] = [
      Math.min(x0, pts[i]!),
      Math.min(y0, pts[i + 1]!),
      Math.max(x1, pts[i]!),
      Math.max(y1, pts[i + 1]!),
    ]
  return [x0, y0, x1, y1] as const
}
const meet = (a: ReadonlyArray<number>, b: ReadonlyArray<number>) => {
  const [ax0, ay0, ax1, ay1] = box(a),
    [bx0, by0, bx1, by1] = box(b)
  return ax0 <= bx1 && bx0 <= ax1 && ay0 <= by1 && by0 <= ay1
}
/** The vertices where at-grade rail and an at-grade road share a point: the level crossings. */
const levelCrossings = (() => {
  const out: Array<{ x: number; y: number; rail: Rail; road: Road }> = []
  for (const rail of atGrade) {
    const vs = new Set(rail.pts.map((_, i) => (i % 2 === 0 ? keyAt(rail.pts, i / 2) : "")))
    for (const road of WHOLE.roads)
      if (road.bridge !== true && road.tunnel !== true && meet(rail.pts, road.pts))
        for (let i = 0; i < road.pts.length / 2; i++)
          if (vs.has(keyAt(road.pts, i)))
            out.push({ x: road.pts[2 * i]!, y: road.pts[2 * i + 1]!, rail, road })
  }
  return out
})()

test("rail: the running track runs unbroken from the play area's edge to its edge or a terminus, through every station, its loops' ends on it", () => {
  // The build cuts the track at the play area's outline (to 0.1 m): every end of the running track no other running piece
  // shares is a terminal there (out of the strip's east edge at Pieve San Lorenzo, in the Lupacino tunnel; the Pontremolese's
  // two tracks south of Aulla and its one north of P.P. Chiesaccia) or a line's terminus (the Lucca–Aulla line's on Aulla
  // Lunigiana's track 4, which runs on as a loop), and every running piece is on a line.
  const all = chains()
  const termini = new Set(
    MAP.railway.lines.flatMap((l, i) =>
      l.terminus === true ? [keyAt(all[i]!, all[i]!.length / 2 - 1)] : [],
    ),
  )
  const at = new Map<string, number>()
  for (const r of running) for (const k of ends(r)) at.set(k, (at.get(k) ?? 0) + 1)
  const tips = [...at].filter(([, n]) => n === 1).map(([k]) => k)
  assert.ok(tips.length >= 2, `the running track has ${tips.length} free ends`)
  for (const k of tips) {
    const [x, y] = k.split(",").map(Number)
    assert.ok(outlineDistance(x!, y!) < 0.08 || termini.has(k), `a free end at (${k})`)
  }
  const onLines = new Set(MAP.railway.lines.flatMap((l) => l.pieces.map((p) => MAP.rail[p.rail]!)))
  assert.deepEqual(
    running.filter((r) => !onLines.has(r)).map((r) => r.id),
    [],
    "every running piece is on a line",
  )
  for (const station of MAP.railway.stations) {
    const stop = MAP.pois.find(
      (p) => (p.kind === "railway=station" || p.kind === "railway=halt") && p.name === station.name,
    )
    assert.ok(stop !== undefined, station.name)
    let near = Number.MAX_VALUE
    for (const pts of all)
      for (let i = 0; i + 3 < pts.length; i += 2)
        near = Math.min(
          near,
          Math.sqrt(segDist2(stop.x, stop.y, pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!).d2),
        )
    assert.ok(near < 30, `${station.name}'s station ${near.toFixed(1)} m off the line`)
  }
  const pts = all.flat()
  const vertices = new Set(pts.map((_, i) => (i % 2 === 0 ? keyAt(pts, i / 2) : "")))
  const loops = MAP.rail.filter((r) => r.kind === "loop")
  assert.ok(loops.length > 0, "a loop (Gragnola's track 1)")
  // Their pieces (cut where a stub or another loop leaves them) chain end to end, and every end is on a line: Gragnola's, Pieve
  // San Lorenzo's and Aulla's (where track 5 and the Lucca branch meet north of the station, three ends to one network of
  // loops, so their count need not be even).
  const loopEnds = new Map<string, number>()
  for (const r of loops) for (const k of ends(r)) loopEnds.set(k, (loopEnds.get(k) ?? 0) + 1)
  const free = [...loopEnds].filter(([, n]) => n === 1).map(([k]) => k)
  assert.ok(free.length >= 2, `the loops have ${free.length} ends`)
  for (const k of free) assert.ok(vertices.has(k), `a loop ends at ${k}, off the running track`)
  for (const r of MAP.rail)
    assert.ok(r.kind === undefined || RAIL_KINDS.includes(r.kind), `rail ${r.id} kind ${r.kind}`)
  // Gragnola: the loop is the west track by the station building, the through track the east one.
  const station = WHOLE.buildings.find((b) => b.type === "station" && b.name === "Gragnola")!
  const sx =
    station.outer.filter((_, i) => i % 2 === 0).reduce((a, v) => a + v, 0) /
    (station.outer.length / 2)
  const sy =
    station.outer.filter((_, i) => i % 2 === 1).reduce((a, v) => a + v, 0) /
    (station.outer.length / 2)
  // Where a track crosses the building's y nearest it (a line crosses that y elsewhere too).
  const xAt = (p: ReadonlyArray<number>, y: number) => {
    let x = Number.NaN
    for (let i = 0; i + 3 < p.length; i += 2)
      if ((p[i + 1]! - y) * (p[i + 3]! - y) <= 0 && p[i + 1] !== p[i + 3]) {
        const at = p[i]! + ((p[i + 2]! - p[i]!) * (y - p[i + 1]!)) / (p[i + 3]! - p[i + 1]!)
        if (!(Math.abs(x - sx) <= Math.abs(at - sx))) x = at
      }
    return x
  }
  const loop = loops.find((r) => Math.abs(xAt(r.pts, sy) - sx) < 30)
  assert.ok(loop !== undefined, "a loop passes the Gragnola station building")
  const through = all.map((p) => xAt(p, sy)).filter((x) => Math.abs(x - sx) < 30)
  assert.ok(
    through.length > 0 && through.every((x) => xAt(loop.pts, sy) < x),
    "the loop is the track nearer the building, west of the line",
  )
})

test("rail: at grade, the rail meets roads and water only at vertices they share, level with the road", () => {
  for (const rail of atGrade) {
    for (const other of [
      ...WHOLE.roads.filter((r) => r.bridge !== true && r.tunnel !== true),
      ...WHOLE.water,
    ]) {
      if (!meet(rail.pts, other.pts)) continue
      for (const c of crossingsOf(rail.pts, other.pts)) {
        const atVertex = (t: number) => Math.min(t, 1 - t) < 1e-6
        assert.ok(
          atVertex(c.t) && atVertex(c.u),
          `rail ${rail.id} crosses ${"cls" in other ? "road" : "water"} ${other.id} at (${c.x.toFixed(1)}, ${c.y.toFixed(1)}) between vertices`,
        )
      }
    }
  }
  for (const c of levelCrossings) {
    const i =
      c.rail.pts.findIndex((v, k) => k % 2 === 0 && v === c.x && c.rail.pts[k + 1] === c.y) / 2
    const j =
      c.road.pts.findIndex((v, k) => k % 2 === 0 && v === c.x && c.road.pts[k + 1] === c.y) / 2
    assert.ok(
      Math.abs(c.rail.z[i]! - c.road.z[j]!) < 0.11,
      `rail ${c.rail.id} and road ${c.road.id} at (${c.x}, ${c.y})`,
    )
  }
  // OSM's five road crossings (Via Castel dell'Aquila over both Gragnola tracks) and the Equi Terme foot crossing.
  const named = (name: string) => levelCrossings.filter((c) => c.road.name === name).length
  assert.deepEqual(
    ["Via Riolo", "Viale 20 Settembre", "Via Castel dell'Aquila", "Via Nuova"].map(named),
    [1, 1, 2, 1],
  )
  assert.ok(
    levelCrossings.some((c) => c.road.cls === "path"),
    "the foot crossing at Equi Terme",
  )
})

// Regression: a switch vertex inserted beside the CTR's own
// one drew Gragnola's loop at double width there, and vertices inserted beside the CTR's turned the
// heading 6–9° over 0.5–1.1 m segments on the 0.1 m grid.
test("rail: no polyline repeats a vertex, and a rail segment under 1.85 m joins two shared vertices", () => {
  for (const [what, ls] of [
    ["rail", MAP.rail],
    ["road", WHOLE.roads],
    ["water", WHOLE.water],
  ] as const)
    for (const l of ls)
      for (let i = 2; i < l.pts.length; i += 2)
        assert.ok(
          l.pts[i] !== l.pts[i - 2] || l.pts[i + 1] !== l.pts[i - 1],
          `${what} ${l.id} repeats (${l.pts[i]}, ${l.pts[i + 1]})`,
        )
  // A vertex is shared when another line has it too (a switch, a joint, a level crossing, a culvert).
  const uses = new Map<string, number>()
  for (const l of [...MAP.rail, ...WHOLE.roads, ...WHOLE.water])
    for (const k of new Set(l.pts.flatMap((_, i) => (i % 2 === 0 ? [keyAt(l.pts, i / 2)] : []))))
      uses.set(k, (uses.get(k) ?? 0) + 1)
  const shared = (pts: ReadonlyArray<number>, i: number) => uses.get(keyAt(pts, i))! > 1
  for (const r of MAP.rail)
    for (let i = 1; i < r.pts.length / 2; i++) {
      const d = hypot(r.pts[2 * i]! - r.pts[2 * i - 2]!, r.pts[2 * i + 1]! - r.pts[2 * i - 1]!)
      assert.ok(
        d >= 1.85 || (shared(r.pts, i - 1) && shared(r.pts, i)),
        `rail ${r.id}: a ${d.toFixed(2)} m segment at (${r.pts[2 * i]}, ${r.pts[2 * i + 1]})`,
      )
    }
})

test("rail: no terrain stands over at-grade track more than 6 m from a level crossing", () => {
  let worst = { d: -Number.MAX_VALUE, x: 0, y: 0, id: 0 }
  for (const r of atGrade)
    for (let k = 0; k + 1 < r.z.length; k++) {
      const ax = r.pts[2 * k]!,
        ay = r.pts[2 * k + 1]!,
        bx = r.pts[2 * k + 2]!,
        by = r.pts[2 * k + 3]!
      const n = Math.max(1, Math.ceil(hypot(bx - ax, by - ay) / 0.5))
      for (let q = 0; q <= n; q++) {
        const t = q / n,
          x = ax + (bx - ax) * t,
          y = ay + (by - ay) * t
        if (levelCrossings.some((c) => hypot(c.x - x, c.y - y) <= 6)) continue
        const d = Math.max(terrainZ(x, y), heightAt(x, y)) - (r.z[k]! + (r.z[k + 1]! - r.z[k]!) * t)
        if (d > worst.d) worst = { d, x, y, id: r.id }
      }
    }
  assert.ok(
    worst.d <= 0.05 + 1e-9,
    `terrain ${worst.d.toFixed(2)} m over rail ${worst.id} at (${worst.x.toFixed(1)}, ${worst.y.toFixed(1)})`,
  )
})

// Regression: where the CTR maps a bridge OSM drew the track at grade, 12 m of it
// hung 12 m over the Fosso di Rubiana; bridge ends short of a river or a tertiary road's core left
// track over the carved cells. A lower road running along the line keeps its cells, its core
// (w/2 + 2.3 m) reaching a corner of a cell the line runs through (up to 5.7 m off it): the 4 m
// grid holds one level (by the Aiola tunnel's west portal the tertiary 542115787 runs 5.4 m beside
// the line, 6 m below; south of Gragnola the Via Provinciale 9.6 m off, 6.7 m below). So does a
// road tunnel's mouth, the grid round it held at its approach's level (`mouthClaim`): its bore's
// last MOUTH m runs along the line as a lower road would. By Aulla station the Lucca–Aulla line runs
// 5.8 m past the north mouth of Via Roberto Accorsi's underpass (92904277), whose bore runs at 24°
// to it and whose approach turns off at 30.5°: the mouth's cells hold 70.9–71.5 m, the line 77.9 m.
/**
 * Pontremoli's part's one place no rule clears (issue #24; the user's choice, after three rounds of
 * fixes, to list it as a known limit), within 2 m of which the track must still stand over the
 * ground, so a fix drops it: the rail 417863522 0.5 m past the east end of its bridge over the track
 * 210633854's bore, where the Fosso dell'Ardoglia (788274659, sized 4 m) runs under the bridge at
 * 58° and its bed node (−21004, 23948), 2.2 m off its line, which no claim writes, is a corner of the
 * 4 m cell the at-grade track enters, the cell's triangle 1.0 m under the rail; the 2023 orthophoto
 * shows an embankment unbroken past the bridge.
 */
const KNOWN_OVER = [{ id: 417863522, x: -21000.4, y: 23949.6 }]

test("rail: at-grade track stands on the ground, but beside a lower road running along it", () => {
  const roads = WHOLE.roads.filter((r) => r.bridge !== true)
  const over = new Set<(typeof KNOWN_OVER)[number]>()
  // A tunnel's mouths: its pieces' ends no other tunnel piece shares.
  const tunnelEnds = new Map<string, number>()
  for (const r of roads)
    if (r.tunnel === true)
      for (const key of new Set([keyAt(r.pts, 0), keyAt(r.pts, r.pts.length / 2 - 1)]))
        tunnelEnds.set(key, (tunnelEnds.get(key) ?? 0) + 1)
  const mouthsOf = (road: Road) =>
    road.tunnel === true
      ? [0, road.pts.length / 2 - 1].flatMap((i) =>
          tunnelEnds.get(keyAt(road.pts, i)) === 1
            ? [{ x: road.pts[2 * i]!, y: road.pts[2 * i + 1]! }]
            : [],
        )
      : []
  const alongside = (x: number, y: number, z: number, dx: number, dy: number) =>
    roads.some((road) => {
      const mouths = mouthsOf(road)
      if (road.tunnel === true && mouths.length === 0) return false
      for (let k = 0; k + 1 < road.z.length; k++) {
        const ax = road.pts[2 * k]!,
          ay = road.pts[2 * k + 1]!,
          bx = road.pts[2 * k + 2]!,
          by = road.pts[2 * k + 3]!
        const reach = road.w / 2 + 8
        if (Math.min(ax, bx) > x + reach || Math.max(ax, bx) < x - reach) continue
        if (Math.min(ay, by) > y + reach || Math.max(ay, by) < y - reach) continue
        const l = hypot(bx - ax, by - ay) || 1,
          cos = Math.abs(((bx - ax) * dx + (by - ay) * dy) / l)
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (l * l)))
        const px = ax + (bx - ax) * t,
          py = ay + (by - ay) * t,
          d = hypot(x - px, y - py)
        const rz = road.z[k]! + (road.z[k + 1]! - road.z[k]!) * t
        const open = road.tunnel !== true || mouths.some((m) => hypot(px - m.x, py - m.y) <= MOUTH)
        if (open && d <= reach && cos >= Ops.cos(Math.PI / 6) && rz < z - 1) return true
      }
      return false
    })
  for (const r of atGrade)
    for (let k = 0; k + 1 < r.z.length; k++) {
      const ax = r.pts[2 * k]!,
        ay = r.pts[2 * k + 1]!,
        bx = r.pts[2 * k + 2]!,
        by = r.pts[2 * k + 3]!,
        l = hypot(bx - ax, by - ay)
      const n = Math.max(1, Math.ceil(l / 0.5))
      for (let q = 0; q <= n; q++) {
        const t = q / n,
          x = ax + (bx - ax) * t,
          y = ay + (by - ay) * t,
          z = r.z[k]! + (r.z[k + 1]! - r.z[k]!) * t
        if (z - terrainZ(x, y) <= 1 || levelCrossings.some((c) => hypot(c.x - x, c.y - y) <= 6))
          continue
        if (alongside(x, y, z, (bx - ax) / l, (by - ay) / l)) continue
        const known = KNOWN_OVER.find((o) => o.id === r.id && hypot(o.x - x, o.y - y) <= 2)
        assert.ok(
          known !== undefined,
          `rail ${r.id} ${(z - terrainZ(x, y)).toFixed(1)} m over the ground at (${x.toFixed(1)}, ${y.toFixed(1)})`,
        )
        over.add(known)
      }
    }
  for (const o of KNOWN_OVER)
    assert.ok(over.has(o), `rail ${o.id} stands on the ground now: drop it from the known limits`)
})

/** Where a line changes track at a switch and keeps a corner, as the limits say: what it turns there at most, degrees. */
const CORNERS = [
  { x: -19650, y: -4234, most: 9.5 }, // Vezzano Ligure's west throat
  { x: -14537, y: 14478, most: 7.5 }, // Villafranca-Bagnone's south one
]

// Regression: the lines turned at each vertex the survey draws a bend with, 6.1-6.4° at the worst of five of them (58 to 250
// vertices a line over 3°), and no check saw it: the curve below measures 40 m chords.
test("rail: no line turns more than 5.5° at a vertex, or has over 50 over 3°, but at the switches named", () => {
  const met = new Set<(typeof CORNERS)[number]>()
  for (const [line, pts] of chains().entries()) {
    let over = 0
    for (let i = 2; i + 3 < pts.length; i += 2) {
      const ax = pts[i]! - pts[i - 2]!,
        ay = pts[i + 1]! - pts[i - 1]!,
        bx = pts[i + 2]! - pts[i]!,
        by = pts[i + 3]! - pts[i + 1]!,
        turn = (Math.abs(Ops.atan2(ax * by - ay * bx, ax * bx + ay * by)) * 180) / Math.PI
      if (turn > 3) over++
      if (turn <= 5.5) continue
      const corner = CORNERS.find((c) => hypot(c.x - pts[i]!, c.y - pts[i + 1]!) < 2)
      assert.ok(
        corner !== undefined && turn <= corner.most,
        `line ${line} turns ${turn.toFixed(1)}° at (${pts[i]}, ${pts[i + 1]})`,
      )
      met.add(corner)
    }
    assert.ok(over <= 50, `line ${line} turns over 3° at ${over} vertices`)
  }
  for (const corner of CORNERS)
    assert.ok(met.has(corner), `no corner at (${corner.x}, ${corner.y}): drop it from the limits`)
})

// The bound was 250 m, from RFI's 300 m for the Lucca–Aulla line ("nei tratti più difficili") and
// 252 m at the least between Pieve San Lorenzo and Rometta; loosened to 200 m, one bound for every
// line, since the map took in Aulla's part: the CTR surveys about 212 m on the line's approach to
// Aulla (way 183923138, 562 m of it on the CTR, at (−11624, 4328)), the tunnel 221235472 west of
// it, smoothed onto the CTR's headings at both its portals, curves at about 221 m (−11796, 4469),
// and the tunnel 140772193, whose OSM corner `roundCorners` rounds, at about 218 m (−11770, 5203).
// The Pontremolese's north bends (since the Cisa's part) come nearest the bound, at about 210 m in
// the tunnel 417863136 (−22090, 24408).
test("rail: every line curves no tighter than 200 m over 40 m chords", () => {
  for (const pts of chains()) {
    const s = [0]
    for (let i = 2; i < pts.length; i += 2)
      s.push(s.at(-1)! + hypot(pts[i]! - pts[i - 2]!, pts[i + 1]! - pts[i - 1]!))
    const at = (d: number) => {
      let i = 1
      while (i < s.length - 1 && s[i]! < d) i++
      const t = (d - s[i - 1]!) / (s[i]! - s[i - 1]! || 1)
      return [
        pts[2 * i - 2]! + (pts[2 * i]! - pts[2 * i - 2]!) * t,
        pts[2 * i - 1]! + (pts[2 * i + 1]! - pts[2 * i - 1]!) * t,
      ] as const
    }
    const L = 40
    for (let d = L; d <= s.at(-1)! - L; d += 2) {
      const [ax, ay] = at(d - L),
        [bx, by] = at(d),
        [cx, cy] = at(d + L)
      const area2 = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax))
      if (area2 < 1e-9) continue
      const r =
        (hypot(bx - ax, by - ay) * hypot(cx - bx, cy - by) * hypot(cx - ax, cy - ay)) / (2 * area2)
      assert.ok(r >= 200, `radius ${r.toFixed(0)} m at (${bx.toFixed(1)}, ${by.toFixed(1)})`)
    }
  }
})

// Regression: the Pontremolese's two tracks north of Aulla, 3.9–5.6 m apart, were profiled one at a
// time, and stood 1.5 m apart in level at its twin tunnels' south portals and 2.8 m at their north
// ones, on the viaduct over the Magra between them (rail-twins.ts).
test("rail: two tracks side by side within 6 m stand within 0.3 m of each other in level", () => {
  // Of one kind (both on a bridge, both in a tunnel, both at grade) and within 15° of parallel: a
  // track crossing another, or one on a bridge over one at grade, is none.
  const kind = (r: Rail) => (r.bridge === true ? 1 : r.tunnel === true ? 2 : 0)
  /** The point of r nearest (x, y): its distance, its level and its segment's unit heading. */
  const nearest = (r: Rail, x: number, y: number) => {
    let out = { d: Number.MAX_VALUE, z: 0, hx: 1, hy: 0 }
    for (let k = 0; k + 3 < r.pts.length; k += 2) {
      const ex = r.pts[k + 2]! - r.pts[k]!,
        ey = r.pts[k + 3]! - r.pts[k + 1]!,
        l2 = ex * ex + ey * ey,
        t =
          l2 > 0
            ? Math.max(0, Math.min(1, ((x - r.pts[k]!) * ex + (y - r.pts[k + 1]!) * ey) / l2))
            : 0,
        d = hypot(r.pts[k]! + ex * t - x, r.pts[k + 1]! + ey * t - y)
      if (d < out.d)
        out = {
          d,
          z: r.z[k / 2]! + (r.z[k / 2 + 1]! - r.z[k / 2]!) * t,
          hx: ex / (Math.sqrt(l2) || 1),
          hy: ey / (Math.sqrt(l2) || 1),
        }
    }
    return out
  }
  const bad: Array<string> = []
  const boxes = MAP.rail.map((r) => box(r.pts))
  MAP.rail.forEach((a, i) =>
    MAP.rail.forEach((b, j) => {
      const [ax0, ay0, ax1, ay1] = boxes[i]!,
        [bx0, by0, bx1, by1] = boxes[j]!
      if (j <= i || kind(a) !== kind(b)) return
      if (ax0 > bx1 + 6 || bx0 > ax1 + 6 || ay0 > by1 + 6 || by0 > ay1 + 6) return
      let worst = { gap: 0.3, x: 0, y: 0 }
      for (let k = 0; k + 3 < a.pts.length; k += 2) {
        const n = Math.ceil(hypot(a.pts[k + 2]! - a.pts[k]!, a.pts[k + 3]! - a.pts[k + 1]!) / 2)
        for (let m = 0; m <= n; m++) {
          const x = a.pts[k]! + ((a.pts[k + 2]! - a.pts[k]!) * m) / n,
            y = a.pts[k + 1]! + ((a.pts[k + 3]! - a.pts[k + 1]!) * m) / n,
            own = nearest(a, x, y),
            o = nearest(b, x, y)
          if (o.d > 6 || Math.abs(own.hx * o.hx + own.hy * o.hy) < Ops.cos(Math.PI / 12)) continue
          if (Math.abs(own.z - o.z) > worst.gap) worst = { gap: Math.abs(own.z - o.z), x, y }
        }
      }
      if (worst.gap > 0.3)
        bad.push(
          `${a.id} and ${b.id} ${worst.gap.toFixed(2)} m apart at (${worst.x.toFixed(0)}, ${worst.y.toFixed(0)})`,
        )
    }),
  )
  assert.deepEqual(bad, [])
})

// Issue #25's acceptance: the Pontremolese climbs the Cisa part's valleys to the 8 km Borgallo
// tunnel near Grondola, which runs on under Emilia, within the rail pass's 2.5%: every window that
// starts north of Pontremoli's south edge, where the climb up the Magra begins. The lines run on
// south over other parts' track, which the rail's 4.25% check reads (`map.map-test.ts`): the
// Genova–Pisa line humps 3.5% at Luni over the road under its bridges (77287956 and 237130900,
// the coast's part, #21), outside this criterion.
const CLIMB_FROM = 11900
test("rail: every line climbs or falls at most the rail pass's 2.5% over any 100 m, plus the rounding, from Pontremoli's part up to the Borgallo tunnel at the Emilia border", () => {
  const limit = RAIL_PASS.grade + 0.1 / RAIL_PASS.half
  const out: Array<string> = []
  let north = -Infinity
  for (const { pieces } of MAP.railway.lines) {
    const p: Array<readonly [number, number, number]> = []
    for (const { rail, rev } of pieces) {
      const r = MAP.rail[rail]!,
        n = r.z.length
      for (let k = p.length === 0 ? 0 : 1; k < n; k++) {
        const j = rev ? n - 1 - k : k
        p.push([r.pts[2 * j]!, r.pts[2 * j + 1]!, r.z[j]!])
      }
    }
    const s = [0]
    for (let i = 1; i < p.length; i++)
      s.push(s[i - 1]! + hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]))
    north = Math.max(north, ...p.map(([, y]) => y))
    let worst = 0,
      at = 0
    for (let i = 0, j = 0; i < p.length; i++) {
      while (j < p.length && s[j]! - s[i]! < RAIL_PASS.half) j++
      if (j === p.length) break
      if (p[i]![1] < CLIMB_FROM) continue
      const g = Math.abs(p[j]![2] - p[i]![2]) / (s[j]! - s[i]!)
      if (g > worst) [worst, at] = [g, i]
    }
    if (worst > limit)
      out.push(
        `${(worst * 100).toFixed(2)}% at ${p[at]![0]},${p[at]![1]} (${pieces.length} pieces)`,
      )
  }
  assert.deepEqual(out, [])
  // The line's tracks run into the Borgallo tunnel (479012114, 419207030) up to the border.
  assert.ok(north > 32100, `the lines reach y ${north}, not the Borgallo tunnel's end`)
})

// Regression: parked spot 408 stood 2.2 m from OSM's Gragnola loop, its car in a train's way; on
// the CTR's tracks its box stood 2.02 m from the through track.
test("rail: a parked car's box keeps 2.8 m from at-grade running track, 1.94 m from a siding", () => {
  // The clearance rule (rail-clear.ts) by running track; the ATR 220's half-width plus 0.5 m by a siding.
  const clear = (r: Rail) => (r.kind === undefined ? 2.8 : 1.44 + 0.5)
  const HL = 3.7 / 2,
    HW = 1.7 / 2 // spawns.ts parks a 3.7 x 1.7 m car box
  for (const p of MAP.spawns.parked) {
    const c = Ops.cos(p.angle),
      s = Ops.sin(p.angle)
    const corners = [
      [HL, HW],
      [HL, -HW],
      [-HL, -HW],
      [-HL, HW],
    ].map(([u, v]) => ({ x: p.x + c * u! - s * v!, y: p.y + s * u! + c * v! }))
    const edges = corners.map((a, i) => [a, corners[(i + 1) % 4]!] as const)
    for (const r of atGrade) {
      for (let k = 0; k + 3 < r.pts.length; k += 2) {
        const a = { x: r.pts[k]!, y: r.pts[k + 1]! },
          b = { x: r.pts[k + 2]!, y: r.pts[k + 3]! }
        if (Math.min(a.x, b.x) > p.x + 6 || Math.max(a.x, b.x) < p.x - 6) continue
        if (Math.min(a.y, b.y) > p.y + 6 || Math.max(a.y, b.y) < p.y - 6) continue
        const toSeg = (
          q: { x: number; y: number },
          e: readonly [{ x: number; y: number }, { x: number; y: number }],
        ) => {
          const dx = e[1].x - e[0].x,
            dy = e[1].y - e[0].y,
            t = Math.max(
              0,
              Math.min(1, ((q.x - e[0].x) * dx + (q.y - e[0].y) * dy) / (dx * dx + dy * dy || 1)),
            )
          return hypot(q.x - e[0].x - dx * t, q.y - e[0].y - dy * t)
        }
        const cut = edges.some(
          ([e0, e1]) => crossingsOf([a.x, a.y, b.x, b.y], [e0.x, e0.y, e1.x, e1.y]).length > 0,
        )
        const d = cut
          ? 0
          : Math.min(
              ...edges.flatMap((e) => [toSeg(a, e), toSeg(b, e)]),
              ...corners.map((q) => toSeg(q, [a, b])),
            )
        assert.ok(
          d >= clear(r) - 1e-9,
          `parked car at (${p.x}, ${p.y}) ${d.toFixed(2)} m from rail ${r.id}`,
        )
      }
    }
  }
})

// Regression: the track at grade buried the south mouth of the underpass at s 6324.6 under its bank, 5.4 m over
// the floor; a car that drove in at the open north mouth met it and was thrown 80 m up.
test("rail: a drivable road tunnel under the track opens at both mouths, the terrain there within 1.5 m of its floor", () => {
  const cross = (a: ReadonlyArray<number>, b: ReadonlyArray<number>) => {
    for (let i = 0; i + 3 < a.length; i += 2)
      for (let j = 0; j + 3 < b.length; j += 2) {
        const [ax, ay, bx, by] = [a[i]!, a[i + 1]!, a[i + 2]!, a[i + 3]!],
          [cx, cy, dx, dy] = [b[j]!, b[j + 1]!, b[j + 2]!, b[j + 3]!]
        const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx)
        if (d === 0) continue
        const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d,
          u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true
      }
    return false
  }
  const under = WHOLE.roads.filter(
    (r) =>
      r.tunnel === true &&
      isDrivable(r.cls) &&
      MAP.rail.some((rail) => rail.tunnel !== true && cross(r.pts, rail.pts)),
  )
  assert.ok(under.length >= 3, `${under.length} tunnels under the track`)
  // A tunnel's mouths are the ends of its chain of ways: where another tunnel way carries on (the
  // SS62's three ways under Pontremoli's station, 175 m in all) the end is a joint inside the bore.
  const joint = (road: Road, k: number) =>
    WHOLE.roads.some(
      (o) =>
        o !== road &&
        o.tunnel === true &&
        isDrivable(o.cls) &&
        [0, o.z.length - 1].some(
          (e) => o.pts[2 * e] === road.pts[2 * k] && o.pts[2 * e + 1] === road.pts[2 * k + 1],
        ),
    )
  for (const road of under)
    for (const k of [0, road.z.length - 1]) {
      if (joint(road, k)) continue
      const bank = heightAt(road.pts[2 * k]!, road.pts[2 * k + 1]!) - road.z[k]!
      // Within a cell of the floor: the 4 m grid holds Pieve San Lorenzo's north mouth 0.9 m over
      // it, a cell from Via Bugliatico's carriageway.
      assert.ok(bank < 1.5, `road ${road.id}: its mouth ${bank.toFixed(1)} m under the terrain`)
    }
})
