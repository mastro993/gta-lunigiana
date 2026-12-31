import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { wholeMap } from "../../../tools/map-file.ts"
import { PARTS } from "../../../tools/region.ts"
import { pointInRing, segDist2 } from "../../collide.ts"
import { groundZ, platformTop, terrainZ } from "../ground.ts"
import { isDrivable, MAP, outlineDistance, type RailLine } from "../index.ts"
import { RAIL_LIFT } from "../kinds.ts"
import { nodeAt, nodeIndexAt } from "./graph-at.ts"

const { hypot } = Ops
const { railway } = MAP
/** The roads and areas live in the tiles: these checks read them all, joined in the whole map's order. */
const WHOLE = wholeMap()
const running = MAP.rail.flatMap((r, i) => (r.kind === undefined ? [i] : []))

/** A line's vertices in order (flat x, y), their bed z and their arc lengths. */
const chained = (line: RailLine) => {
  const pts: Array<number> = [],
    z: Array<number> = []
  for (const { rail, rev } of line.pieces) {
    const p = MAP.rail[rail]!.pts,
      n = p.length / 2
    for (let k = pts.length === 0 ? 0 : 1; k < n; k++) {
      const j = rev ? n - 1 - k : k
      pts.push(p[2 * j]!, p[2 * j + 1]!)
      z.push(MAP.rail[rail]!.z[j]!)
    }
  }
  const s = [0]
  for (let k = 2; k < pts.length; k += 2)
    s.push(s.at(-1)! + hypot(pts[k]! - pts[k - 2]!, pts[k + 1]! - pts[k - 1]!))
  return { pts, z, s }
}
const lines = railway.lines.map(chained)
/** The area of a polygon's rings (the outer first, then its holes), m². */
const areaOf = (rings: ReadonlyArray<ReadonlyArray<number>>) =>
  rings.reduce((sum, ring, i) => {
    let twice = 0
    for (let k = 0; k < ring.length; k += 2) {
      const j = (k + 2) % ring.length
      twice += ring[k]! * ring[j + 1]! - ring[j]! * ring[k + 1]!
    }
    return sum + (i === 0 ? 1 : -1) * (Math.abs(twice) / 2)
  }, 0)
/** The bed's z at arc length `at` along a chained line. */
const zAt = ({ z, s }: ReturnType<typeof chained>, at: number) => {
  let k = 1
  while (k < s.length - 1 && s[k]! < at) k++
  return z[k - 1]! + ((z[k]! - z[k - 1]!) * (at - s[k - 1]!)) / (s[k]! - s[k - 1]! || 1)
}
/** Where `line` runs in a tunnel, consecutive tunnel pieces merged: from s to s along its chained vertices. */
const tunnelsOf = (line: RailLine): Array<[number, number]> => {
  const out: Array<[number, number]> = []
  let walked = 0
  for (const { rail } of line.pieces) {
    const { pts, tunnel } = MAP.rail[rail]!
    let length = 0
    for (let k = 2; k < pts.length; k += 2)
      length += hypot(pts[k]! - pts[k - 2]!, pts[k + 1]! - pts[k - 1]!)
    const last = out.at(-1)
    if (tunnel === true && last !== undefined && Math.abs(last[1] - walked) < 1e-6)
      last[1] = walked + length
    else if (tunnel === true) out.push([walked, walked + length])
    walked += length
  }
  return out
}
/** The point at arc length `at` along a chained line and its unit direction. */
const pointAt = ({ pts, s }: ReturnType<typeof chained>, at: number) => {
  let k = 1
  while (k < s.length - 1 && s[k]! < at) k++
  const t = (at - s[k - 1]!) / (s[k]! - s[k - 1]! || 1),
    len = s[k]! - s[k - 1]! || 1
  const dx = pts[2 * k]! - pts[2 * k - 2]!,
    dy = pts[2 * k + 1]! - pts[2 * k - 1]!
  return { x: pts[2 * k - 2]! + dx * t, y: pts[2 * k - 1]! + dy * t, dx: dx / len, dy: dy / len }
}
/** The arc length along a chained line of the point of it nearest (x, y), and how far that is. */
const sOf = ({ pts, s }: ReturnType<typeof chained>, x: number, y: number) => {
  let best = { d2: Number.MAX_VALUE, s: 0 }
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const { d2, t } = segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!)
    if (d2 < best.d2) best = { d2, s: s[k / 2]! + (s[k / 2 + 1]! - s[k / 2]!) * t }
  }
  return { s: best.s, d: Math.sqrt(best.d2) }
}
const inside = (rings: ReadonlyArray<ReadonlyArray<number>>, x: number, y: number) =>
  pointInRing(x, y, rings[0]!) && !rings.slice(1).some((h) => pointInRing(x, y, h))
const vertexOf = (pts: ReadonlyArray<number>, x: number, y: number) => {
  for (let k = 0; k < pts.length; k += 2) if (pts[k] === x && pts[k + 1] === y) return k / 2
  return -1
}
const ends = (i: number) => {
  const p = MAP.rail[i]!.pts
  return [`${p[0]},${p[1]}`, `${p.at(-2)},${p.at(-1)}`] as const
}

test("railway: each line runs terminal to terminal, its pieces sharing their end vertices bit-identically", () => {
  const degree = new Map<string, number>()
  for (const i of running) for (const k of ends(i)) degree.set(k, (degree.get(k) ?? 0) + 1)
  const covered = new Map<number, number>()
  for (const line of railway.lines) {
    const tip = (k: number, last: boolean) => {
      const { rail, rev } = line.pieces[k]!
      return ends(rail)[rev === last ? 0 : 1]
    }
    for (let k = 0; k + 1 < line.pieces.length; k++)
      assert.equal(tip(k, true), tip(k + 1, false), `pieces ${k} and ${k + 1} meet`)
    assert.equal(degree.get(tip(0, false)), 1, "the first piece starts at a terminal")
    // A terminus lies on through track that runs on as a loop (Aulla Lunigiana's track 5).
    if (line.terminus !== true)
      assert.equal(degree.get(tip(line.pieces.length - 1, true)), 1, "the last ends at one")
    for (const { rail } of line.pieces) covered.set(rail, (covered.get(rail) ?? 0) + 1)
  }
  // A piece two lines run is track they share: the Pontremolese's single track north of P.P. Chiesaccia, which the lines of
  // both its tracks run on to the north edge, and each track the Parma–La Spezia's, the Milano–Livorno's and the Genova–Pisa's
  // lines share south of it.
  assert.deepEqual(
    running.filter((i) => covered.get(i) === undefined),
    [],
    "every running piece is on a line",
  )
  // Each from the play area's outline, where the build cuts it (to 0.1 m), to its outline or to a terminus where OSM's train
  // routes end, a stop position, as OSM's train routes run (`findLines`): the Lucca–Aulla line from Pieve San Lorenzo (in the
  // Galleria del Lupacino, towards Piazza al Serchio) to Aulla Lunigiana's track 4, where the Aulla => Pisa route starts; then
  // from the north edge (towards Pontremoli), on the Pontremolese's down track, the Milano–Livorno's to the Genova–Pisa's
  // eastbound track on the south-east edge (towards Pisa) by the link at Santo Stefano di Magra and the Parma–La Spezia's to the
  // west edge's westbound track (towards La Spezia); on its up track, from the Genova–Pisa's westbound track on the south-east
  // edge, the Livorno–Milano's, and the La Spezia–Parma's from its own track on the west edge; and the Genova–Pisa's two,
  // the Pietrasanta–La Spezia's westbound and the La Spezia–Pietrasanta's eastbound.
  assert.deepEqual(
    railway.lines.map((l) => l.terminus === true),
    [true, false, false, false, false, false, false],
  )
  for (const [l, { pts }] of lines.entries()) {
    const [x, y] = [pts.at(-2)!, pts.at(-1)!]
    assert.ok(outlineDistance(pts[0]!, pts[1]!) < 0.08, `line ${l} starts on the outline`)
    if (railway.lines[l]!.terminus === true)
      assert.ok(
        MAP.pois.some((p) => p.kind === "railway=stop" && hypot(p.x - x, p.y - y) < 0.1),
        `line ${l} ends at a stop position`,
      )
    else assert.ok(outlineDistance(x, y) < 0.08, `line ${l} ends on the outline`)
  }
})

test("railway: OSM's speed limits run along each line, 80 km/h from Equi Terme's stop to Gragnola's", () => {
  // Each line's from its start, in order, each on from the last but over track OSM tags no limit on (the game reads it at its
  // lower neighbour's), which lies only in a station (Aulla Lunigiana's tracks, which the Lucca–Aulla line runs in on) or is a
  // crossover between two tracks of one formation, CROSSOVER m long or less with another track within SIDE m of it all along:
  // the Parma–La Spezia's 106.6 m at Vezzano Ligure's west throat (ways 1574014371 and 423877056), onto the Genova–Pisa's
  // track, 560 m from the station.
  const inStation = (x: number, y: number) =>
    MAP.pois.some((p) => p.kind === "railway=station" && hypot(p.x - x, p.y - y) < 500)
  const CROSSOVER = 150,
    SIDE = 6
  /** Whether another track than the one at (x, y) runs within SIDE m of it. */
  const beside = (x: number, y: number) =>
    MAP.rail.some((r) => {
      let d = Number.MAX_VALUE
      for (let k = 0; k + 3 < r.pts.length; k += 2)
        d = Math.min(d, segDist2(x, y, r.pts[k]!, r.pts[k + 1]!, r.pts[k + 2]!, r.pts[k + 3]!).d2)
      return d > 0.01 && d <= SIDE * SIDE
    })
  const crossover = (chain: ReturnType<typeof chained>, a: number, b: number) =>
    b - a <= CROSSOVER &&
    Array.from({ length: Math.floor((b - a) / 2) + 1 }, (_, k) => a + 2 * k).every((t) => {
      const p = pointAt(chain, t)
      return beside(p.x, p.y)
    })
  for (const [l, { maxspeed }] of railway.lines.entries()) {
    const chain = lines[l]!,
      gaps: Array<readonly [number, number]> = []
    let at = 0
    for (const [from, to, kmh] of maxspeed) {
      assert.ok(from > at - 0.11 && to > from && kmh > 0, `line ${l}: ${kmh} km/h at ${from}–${to}`)
      if (from > at + 0.11) gaps.push([at, from])
      at = to
    }
    if (at < chain.s.at(-1)! - 0.11) gaps.push([at, chain.s.at(-1)!])
    for (const [a, b] of gaps.filter(([a, b]) => !crossover(chain, a, b)))
      for (const t of [a, (a + b) / 2, b]) {
        const p = pointAt(chain, t)
        assert.ok(inStation(p.x, p.y), `line ${l}: no limit at ${a}–${b}, by no station`)
      }
  }
  // Monzone's line from Pieve San Lorenzo to Gassano's halt: 80 or 85 km/h, unbroken; OSM tags the Galleria del Lupacino, in
  // from the line's start, 140.
  const line = railway.lines[0]!,
    gassano = railway.stations.find((st) => st.line === 0 && st.name === "Fivizzano-Gassano")!
  const tunnels = tunnelsOf(line)
  let at = 0
  for (const [from, to, kmh] of line.maxspeed.filter(([from]) => from < gassano.s1)) {
    assert.ok(Math.abs(from - at) < 0.11 && to > from, `span ${from}–${to} follows on from ${at}`)
    const bored = tunnels.some(([a, b]) => from > a - 0.11 && to < b + 0.11)
    assert.ok(kmh === 80 || kmh === 85 || (kmh === 140 && bored), `${kmh} km/h at ${from}–${to}`)
    at = to
  }
  assert.ok(at > gassano.s1, "the spans run past Gassano's halt")
  // OSM tags the line 85 up to Equi Terme's stop, 80 to Gragnola's track-2 stop, 85 beyond.
  const stopS = (name: string) =>
    MAP.pois
      .filter((p) => p.kind === "railway=stop" && p.name === name)
      .map((p) => sOf(lines[0]!, p.x, p.y))
      .filter((f) => f.d < 0.1)
      .map((f) => f.s)
  const slow = line.maxspeed.find(([, , kmh]) => kmh === 80)!
  assert.ok(
    stopS("Equi Terme").some((x) => Math.abs(x - slow[0]) < 0.11),
    "the 80 km/h stretch starts at Equi Terme's stop",
  )
  assert.ok(
    stopS("Gragnola").some((x) => Math.abs(x - slow[1]) < 0.11),
    "and ends at Gragnola's",
  )
})

/**
 * The stations whose platforms are shorter than the 60 m the check asks, a train's length (the ATR 220's 55.6 m) and more: the
 * coast part's Luni (issue #21),
 * whose platform OSM draws 88 m long (way 1426257733; 1426257737, on the other side, 109 m). The steps of its footway
 * subway (381510718, 381510721) are drawn across the bands, and their approaches lower the ground across the south-east
 * half of the first (10.3 m against its 15.2 m top at (−9095, −9703)), which `PLATFORM_DROP` cuts off, as Arcola's platform 2
 * is: 45.7 m of platform are left. A platform has no stairwell of its own, so the station stays 45.7 m long. Each must still
 * be short, so a fix drops it.
 */
const SHORT: ReadonlySet<string> = new Set(["Luni"])

test("railway: each line calls at each station along its platforms, on their side", () => {
  // OSM's seven from Pieve San Lorenzo to Aulla on the Lucca–Aulla line (Fivizzano-Gassano a halt), the last its terminus; the
  // Pontremolese's lines call at Aulla Lunigiana and Santo Stefano di Magra, then Sarzana (by the link) or Vezzano Ligure, the
  // Genova–Pisa's at Sarzana and Vezzano Ligure, and the westbound track's at Arcola's halt, whose platform 1 OSM draws beside
  // it (its platform 2, which the ramp down to its subway runs inside, falls into pieces under `MIN_AREA`: no eastbound call).
  // The coast's part runs the Genova–Pisa on to its south-east terminal at the play area's outline, past Luni's halt, and
  // renumbers the lines (by their first piece): 3 is now the eastbound La Spezia–Pietrasanta, 4 the westbound Livorno–Milano
  // (it called at Sarzana, Arcola, Santo Stefano di Magra and Aulla Lunigiana as 3), 5 the Pietrasanta–La Spezia and 6 the
  // La Spezia–Parma. Luni's calls are the westbound lines' alone, 4 and 5: OSM draws its eastbound platform 3.17 m from the track.
  // Pontremoli's part (issue #24) runs the Pontremolese's lines on north through Villafranca-Bagnone, Filattiera and
  // Pontremoli: 1 and 2 from the north edge call there first, 4 and 6 last.
  assert.deepEqual(
    railway.stations.map((st) => [st.name, st.line]),
    [
      ["Minucciano-Pieve-Casola", 0],
      ["Equi Terme", 0],
      ["Monzone-Monte dei Bianchi-Isolano", 0],
      ["Gragnola", 0],
      ["Fivizzano-Gassano", 0],
      ["Fivizzano-Rometta-Soliera", 0],
      ["Aulla Lunigiana", 0],
      ["Pontremoli", 1],
      ["Filattiera", 1],
      ["Villafranca-Bagnone", 1],
      ["Aulla Lunigiana", 1],
      ["Santo Stefano di Magra", 1],
      ["Sarzana", 1],
      ["Pontremoli", 2],
      ["Filattiera", 2],
      ["Villafranca-Bagnone", 2],
      ["Aulla Lunigiana", 2],
      ["Santo Stefano di Magra", 2],
      ["Vezzano Ligure", 2],
      ["Vezzano Ligure", 3],
      ["Sarzana", 3],
      ["Luni", 4],
      ["Sarzana", 4],
      ["Arcola", 4],
      ["Santo Stefano di Magra", 4],
      ["Aulla Lunigiana", 4],
      ["Villafranca-Bagnone", 4],
      ["Filattiera", 4],
      ["Pontremoli", 4],
      ["Luni", 5],
      ["Sarzana", 5],
      ["Arcola", 5],
      ["Vezzano Ligure", 5],
      ["Vezzano Ligure", 6],
      ["Santo Stefano di Magra", 6],
      ["Aulla Lunigiana", 6],
      ["Villafranca-Bagnone", 6],
      ["Filattiera", 6],
      ["Pontremoli", 6],
    ],
  )
  const ringNear = (ring: ReadonlyArray<number>, x: number, y: number) => {
    let d2 = Number.MAX_VALUE
    for (let k = 0; k < ring.length; k += 2) {
      const j = (k + 2) % ring.length
      d2 = Math.min(d2, segDist2(x, y, ring[k]!, ring[k + 1]!, ring[j]!, ring[j + 1]!).d2)
    }
    return Math.sqrt(d2)
  }
  for (const st of railway.stations) {
    const line = lines[st.line]!
    // Aulla Lunigiana's platforms run 410 m along the Pontremolese's tracks, the others' 60–200 m, but the SHORT ones.
    if (SHORT.has(st.name))
      assert.ok(st.s1 - st.s0 < 60, `${st.name} is long enough now: drop it from SHORT`)
    else assert.ok(st.s1 - st.s0 > 60 && st.s1 - st.s0 < 450, `${st.name}: ${st.s0}–${st.s1}`)
    const own = railway.platforms.filter((p) => p.name === st.name)
    // The station or halt node (on the building) lies beside the extent, by the line or by one of its platforms: Aulla
    // Lunigiana's building stands by its track 1, which no line runs.
    const node = MAP.pois.find(
      (p) => (p.kind === "railway=station" || p.kind === "railway=halt") && p.name === st.name,
    )!
    const f = sOf(line, node.x, node.y),
      by = own.some((p) => ringNear(WHOLE.areas[p.area]!.rings[0]!, node.x, node.y) < 20)
    assert.ok(f.s > st.s0 - 20 && f.s < st.s1 + 20 && (f.d < 20 || by), `${st.name}'s station node`)
    // Its platforms beside the line project inside the extent, and the side 2.1 m off its middle is on one.
    for (const p of own) {
      const ring = WHOLE.areas[p.area]!.rings[0]!
      const fs = Array.from({ length: ring.length / 2 }, (_, k) =>
        sOf(line, ring[2 * k]!, ring[2 * k + 1]!),
      )
      if (Math.min(...fs.map((q) => q.d)) > 2.5) continue
      for (const q of fs) assert.ok(q.s >= st.s0 - 0.11 && q.s <= st.s1 + 0.11, st.name)
    }
    // Across the line from its middle, on its side, within 4 m: one of its platforms.
    const mid = pointAt(line, (st.s0 + st.s1) / 2)
    const across = Array.from({ length: 24 }, (_, k) => 1.6 + 0.1 * k).map((d) => ({
      x: mid.x + mid.dy * st.side * d,
      y: mid.y - mid.dx * st.side * d,
    }))
    assert.ok(
      across.some(({ x, y }) => own.some((p) => inside(WHOLE.areas[p.area]!.rings, x, y))),
      `${st.name}: a platform on side ${st.side} of (${mid.x.toFixed(1)}, ${mid.y.toFixed(1)})`,
    )
  }
})

test("railway: each level-crossing box holds the vertices its road shares with the rail, the line's s at one", () => {
  const roadNames: Array<string> = []
  for (const c of railway.crossings) {
    const road = WHOLE.roads[c.road]!
    roadNames.push(road.name ?? road.cls)
    for (const n of c.nodes) {
      const { x, y } = nodeAt(n)
      assert.ok(vertexOf(road.pts, x, y) >= 0, `node ${n} is a vertex of road ${road.id}`)
      assert.ok(
        MAP.rail.some((r) => r.bridge !== true && r.tunnel !== true && vertexOf(r.pts, x, y) >= 0),
        `node ${n} is a rail vertex`,
      )
      for (const m of c.nodes)
        assert.ok(hypot(nodeAt(m).x - x, nodeAt(m).y - y) <= 10, "nodes within 10 m")
    }
    const mx = c.nodes.reduce((a, n) => a + nodeAt(n).x, 0) / c.nodes.length,
      my = c.nodes.reduce((a, n) => a + nodeAt(n).y, 0) / c.nodes.length
    assert.ok(hypot(c.x - mx, c.y - my) < 0.08, "x, y is the nodes' mean")
    // A box over a loop or siding alone names no line (−1): Pieve San Lorenzo's foot crossing of its loop.
    if (c.line < 0) {
      assert.equal(c.s, -1)
      continue
    }
    const p = pointAt(lines[c.line]!, c.s)
    assert.ok(
      c.nodes.some((n) => hypot(nodeAt(n).x - p.x, nodeAt(n).y - p.y) < 0.1),
      `${road.name}: the line at s ${c.s} is on a node`,
    )
  }
  // OSM's twelve road crossings (Via Castel dell'Aquila over both Gragnola tracks, one box; an unnamed road by Gassano; from
  // Rometta to Aulla the SS63's, unnamed way 172808470, with full barriers, Via Filippo Turati, Via Guido Rossa, the SP57 and
  // an unnamed tertiary road with half barriers, and a track with none) and two foot crossings, Equi Terme's and Pieve San
  // Lorenzo's.
  assert.deepEqual(roadNames.sort(), [
    "Strada Provinciale 35 Caprio",
    "Strada Provinciale 57 Ponzanello",
    "Via Castel dell'Aquila",
    "Via Filippo Turati",
    "Via Guido Rossa",
    "Via Nuova",
    "Via Riolo",
    "Viale 20 Settembre",
    "path",
    "path",
    "path",
    "path",
    "primary",
    "service",
    "service",
    "tertiary",
    "track",
    "unclassified",
  ])
  assert.equal(
    railway.crossings.find((c) => WHOLE.roads[c.road]!.name === "Via Castel dell'Aquila")!.nodes
      .length,
    2,
  )
  // Every vertex an at-grade road shares with at-grade rail is in a box, but where one road alone ends on it, crossing nothing
  // (the driveway 1455968336 on the Pontremolese at Santo Stefano di Magra).
  const boxed = new Set(railway.crossings.flatMap((c) => c.nodes))
  const roadsAt = new Map<string, Array<{ readonly end: boolean }>>()
  for (const road of WHOLE.roads)
    for (let k = 0; k < road.pts.length; k += 2) {
      const key = `${road.pts[k]},${road.pts[k + 1]}`
      roadsAt.set(key, [...(roadsAt.get(key) ?? []), { end: k === 0 || k === road.pts.length - 2 }])
    }
  const endNodes = new Set<number>()
  for (const r of MAP.rail) {
    if (r.bridge === true || r.tunnel === true) continue
    for (const road of WHOLE.roads) {
      if (road.bridge === true || road.tunnel === true) continue
      for (let k = 0; k < road.pts.length; k += 2) {
        if (vertexOf(r.pts, road.pts[k]!, road.pts[k + 1]!) < 0) continue
        const n = nodeIndexAt(road.pts[k]!, road.pts[k + 1]!)
        const at = roadsAt.get(`${road.pts[k]},${road.pts[k + 1]}`)!
        if (at.length === 1 && at[0]!.end) {
          assert.ok(
            !boxed.has(n),
            `road ${road.id} ending on rail ${r.id} at node ${n} makes no box`,
          )
          endNodes.add(n)
          continue
        }
        assert.ok(boxed.has(n), `rail ${r.id} × road ${road.id} at node ${n} is in a box`)
      }
    }
  }
  assert.equal(endNodes.size, 1, "one road ends on the track")
})

test("railway: platforms stand 1.55 m clear of every track and 0.5 m off the carriageways, their top over the rail head", () => {
  const tracks = MAP.rail.filter((r) => r.tunnel !== true)
  const roads = WHOLE.roads.filter(
    (r) => isDrivable(r.cls) && r.bridge !== true && r.tunnel !== true,
  )
  const dist = (pts: ReadonlyArray<number>, x: number, y: number) => {
    let d2 = Number.MAX_VALUE
    for (let k = 0; k + 3 < pts.length; k += 2)
      d2 = Math.min(d2, segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!).d2)
    return Math.sqrt(d2)
  }
  const boxOf = (pts: ReadonlyArray<number>) => {
    const xs = pts.filter((_, k) => k % 2 === 0),
      ys = pts.filter((_, k) => k % 2 === 1)
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const
  }
  const near = <T extends { readonly pts: ReadonlyArray<number> }>(
    list: ReadonlyArray<T>,
    [x0, y0, x1, y1]: readonly [number, number, number, number],
  ) =>
    list.filter((l) => {
      const [a0, b0, a1, b1] = boxOf(l.pts)
      return a0 < x1 + 20 && a1 > x0 - 20 && b0 < y1 + 20 && b1 > y0 - 20
    })
  for (const p of railway.platforms) {
    const area = WHOLE.areas[p.area]!
    assert.equal(area.kind, p.walkway === true ? "paved" : "platform")
    const box = boxOf(area.rings[0]!),
      byTracks = near(tracks, box),
      byRoads = near(roads, box)
    for (const ring of area.rings)
      for (let k = 0; k < ring.length; k += 2) {
        const j = (k + 2) % ring.length,
          n = Math.ceil(hypot(ring[j]! - ring[k]!, ring[j + 1]! - ring[k + 1]!) / 0.1)
        for (let q = 0; q <= n; q++) {
          const x = ring[k]! + ((ring[j]! - ring[k]!) * q) / n,
            y = ring[k + 1]! + ((ring[j + 1]! - ring[k + 1]!) * q) / n
          for (const t of byTracks)
            assert.ok(dist(t.pts, x, y) >= 1.55, `${p.name} (${x}, ${y}) by rail ${t.id}`)
          for (const r of byRoads)
            // 0.5 m off the carriageway (platforms.ts), less the 0.06 m the rings are simplified by.
            assert.ok(dist(r.pts, x, y) >= r.w / 2 + 0.44, `${p.name} (${x}, ${y}) on road ${r.id}`)
        }
      }
    // The top is the rail head of the line beside it plus 0.25 m (a walkway's plus 0.02 m).
    const rise = RAIL_LIFT + (p.walkway === true ? 0.02 : 0.25)
    for (let k = 0; k < p.top.length; k++) {
      const x = p.axis[2 * k]!,
        y = p.axis[2 * k + 1]!
      const bed = running
        .map((i) => MAP.rail[i]!)
        .flatMap((r) =>
          Array.from({ length: r.z.length - 1 }, (_, v) => {
            const f = segDist2(
              x,
              y,
              r.pts[2 * v]!,
              r.pts[2 * v + 1]!,
              r.pts[2 * v + 2]!,
              r.pts[2 * v + 3]!,
            )
            return { d2: f.d2, z: r.z[v]! + (r.z[v + 1]! - r.z[v]!) * f.t }
          }),
        )
        .reduce((a, b) => (b.d2 < a.d2 ? b : a))
      assert.ok(bed.d2 < 0.01, "the axis follows the running track")
      assert.ok(
        Math.abs(p.top[k]! - bed.z - rise) < 0.011,
        `${p.name}: top ${p.top[k]} over ${bed.z}`,
      )
    }
    // People stand on it: inside (every 1 m), the ground is its top, or the terrain where that is higher; outside, no top.
    let probes = 0
    for (let x = Math.floor(box[0]); x <= box[2]; x++)
      for (let y = Math.floor(box[1]); y <= box[3]; y++) {
        const top = platformTop(x, y)
        if (!inside(area.rings, x, y)) {
          if (!railway.platforms.some((q) => inside(WHOLE.areas[q.area]!.rings, x, y)))
            assert.equal(top, undefined, `(${x}, ${y}) off every platform`)
          continue
        }
        probes++
        assert.ok(top !== undefined, `(${x}, ${y}) on ${p.name}`)
        // Or a footway OSM draws on it, as at Fivizzano-Gassano and Fivizzano-Rometta-Soliera: a path stands 0.06 m over the
        // terrain at its centreline and level across it, so where the terrain falls across it, its edge 0.75 m off lies
        // higher over the top: 0.12 m where it falls 8% (0.09 m at Gassano; 0.106 m, 6.1%, by footway 1352994572 at
        // Rometta's (−5638, 4445)).
        const ground = groundZ(x, y),
          top0 = Math.max(top, terrainZ(x, y))
        assert.ok(
          ground >= top0 && ground - top0 < 0.06 + 0.75 * 0.08,
          `(${x}, ${y}) on ${p.name}: ${ground}`,
        )
      }
    assert.ok(probes > 100, `${p.name}: ${probes} probes`)
  }
  // Gragnola's strip between its two tracks is a walkway at the rails' level, and so is the strip the
  // CTR maps north of Pieve San Lorenzo's line, 2.45 m off it (bare ground in 2010, the line's
  // equipment in 2023: no train's step reaches it); the other fifteen are platforms, the CTR's at Serricciolo (23C07 AGE#98)
  // with no station or stop node within 300 m. Aulla Lunigiana's six are the CTR's three on 24C60's sheet (AGE#173–175),
  // then OSM's three (public_transport=platform areas) on south of that sheet, where no 2019 sheet maps the ground: 1,865,
  // 2,062 and 2,505 m², each with an edge 1.63–1.69 m off its track, as a train's step reaches. Sarzana's part's are OSM's
  // areas, Sarzana's shelter roof on its island, Vezzano Ligure's three (one cut in two by its subway's stairs until the
  // paths over its stubs were fitted from their clearance, issue #20), Santo Stefano di Magra's four and Pontremoli's three (the
  // middle one cut in two until the footway at its lift's door kept off the subway's floor, issue #247), and the coast's part's
  // Luni: OSM's platform 25.1 (164 m², 5.90 m wide, 1.66 m from a track) and 26.1 (244 m², 3.39 m wide, 3.17 m from the nearest
  // track, past `PLATFORM_EDGE`, so no train's step reaches it: a walkway),
  // then the bands about the platforms OSM draws as lines (`platformLines`), last: Sarzana's (its platform 4's two pieces, by a
  // siding and loops 2.21 m off or more where the railway's bends are curves, walkways, and the rest platforms) and Arcola's
  // platform 1. On those curves Filattiera's loop 288919995 passes 1.78 m from its platform there (2.31 m on the corners OSM
  // draws), so that is no walkway.
  // Each with its area, m², to a tenth: a hole of 24 m in Sarzana's roofed platform took it from 253 to 149 m² and no check saw it,
  // where the rectangle about a siding over the station's subway made the main track beside the platform a bridge.
  const built: ReadonlyArray<readonly [name: string | undefined, walkway: boolean, area: number]> =
    [
      [undefined, false, 233],
      ["Fivizzano-Rometta-Soliera", false, 819],
      ["Fivizzano-Gassano", false, 604],
      ["Gragnola", true, 186],
      ["Gragnola", false, 595],
      ["Minucciano-Pieve-Casola", false, 461],
      ["Minucciano-Pieve-Casola", false, 362],
      ["Minucciano-Pieve-Casola", true, 341],
      ["Equi Terme", false, 929],
      ["Monzone-Monte dei Bianchi-Isolano", false, 615],
      ["Monzone-Monte dei Bianchi-Isolano", false, 200],
      ["Villafranca-Bagnone", false, 326],
      ["Villafranca-Bagnone", false, 865],
      ["Aulla Lunigiana", false, 564],
      ["Aulla Lunigiana", false, 440],
      ["Aulla Lunigiana", false, 240],
      [undefined, false, 666],
      ["Filattiera", false, 125],
      ["Filattiera", false, 298],
      ["Filattiera", true, 175],
      ["Filattiera", false, 421],
      ["Filattiera", false, 282],
      ["Sarzana", false, 269],
      ["Vezzano Ligure", false, 719],
      ["Vezzano Ligure", false, 1313],
      ["Vezzano Ligure", false, 1323],
      ["Santo Stefano di Magra", false, 1779],
      ["Santo Stefano di Magra", false, 2634],
      ["Santo Stefano di Magra", false, 2560],
      ["Santo Stefano di Magra", false, 1203],
      ["Pontremoli", false, 1150],
      ["Pontremoli", false, 1235],
      ["Pontremoli", false, 1899],
      ["Aulla Lunigiana", false, 1750],
      ["Aulla Lunigiana", false, 2008],
      ["Aulla Lunigiana", false, 2373],
      ["Luni", false, 164],
      ["Luni", true, 243],
      ["Sarzana", true, 468],
      ["Sarzana", true, 977],
      ["Sarzana", false, 534],
      ["Sarzana", false, 330],
      ["Arcola", false, 400],
    ]
  assert.deepEqual(
    railway.platforms.map((p) => [p.name, p.walkway === true]),
    built.map(([name, walkway]) => [name, walkway]),
  )
  railway.platforms.forEach((p, i) => {
    const [name, , recorded] = built[i]!,
      area = areaOf(WHOLE.areas[p.area]!.rings)
    assert.ok(
      Math.abs(area - recorded) < 0.1 * recorded,
      `platform ${i}, ${name}: ${area.toFixed(0)} m²`,
    )
  })
})

// Regression: the rail was pinned to each crossing road's natural level, a V of
// 3.8–5.1% within ±5 m (an 82 m vertical curve at Via Nuova, 6.8 m/s² at 85 km/h).
test("railway: the line's grade changes by under 4% over 20 m, under 2% through a level crossing", () => {
  const L = 20
  railway.lines.forEach((_, l) => {
    const chain = lines[l]!,
      { s } = chain
    const change = (at: number) =>
      Math.abs(
        (zAt(chain, at + L) - zAt(chain, at)) / L - (zAt(chain, at) - zAt(chain, at - L)) / L,
      )
    for (let at = L; at <= s.at(-1)! - L; at += 1)
      assert.ok(change(at) < 0.04, `grade changes ${(change(at) * 100).toFixed(1)}% at s ${at}`)
    for (const c of railway.crossings.filter((x) => x.line === l))
      assert.ok(
        change(c.s) < 0.02,
        `grade changes ${(change(c.s) * 100).toFixed(1)}% at the crossing at s ${c.s}`,
      )
  })
})

// Issue #17: the rail stays within 2.5% through its tunnels, the rail's grade limit (`RAIL_PASS`). Each stretch of 100 m or
// more (the whole of a shorter tunnel) climbs or falls 2.5% of its length at most, and 0.1 m more, the bed's rounding: lucido's
// tunnels average 2.51–2.54% over 67–271 m, and the Galleria del Lupacino, which the outline cuts, runs level from its portal.
test("railway: the line climbs or falls 2.5% at most through its tunnels, over 100 m or more", () => {
  railway.lines.forEach((line, l) => {
    const chain = lines[l]!
    for (const [from, to] of tunnelsOf(line)) {
      const n = Math.floor(to - from),
        zs = Array.from({ length: n + 1 }, (_, m) => zAt(chain, from + m))
      const shortest = Math.min(100, n),
        widths = [
          ...Array.from(
            { length: Math.floor((n - shortest) / 10) + 1 },
            (_, k) => shortest + 10 * k,
          ),
          n,
        ]
      for (const w of widths)
        for (let a = 0; a + w <= n; a++) {
          const rise = Math.abs(zs[a + w]! - zs[a]!)
          assert.ok(
            rise <= 0.025 * w + 0.1,
            `${((100 * rise) / w).toFixed(2)}% over ${w} m from s ${(from + a).toFixed(0)}`,
          )
        }
    }
  })
})

// Issue #17: the rail is continuous through Gragnola, over lucido's seam with fivizzano (lucido's north edge): one line runs on
// across it, between stations on either side, its grade there within the line's 2.5% over 100 m either way.
test("railway: the line runs on through Gragnola over lucido's seam with fivizzano, its grade there within 2.5%", () => {
  const [x0, , x1, y1] = PARTS.find((p) => p.key === "lucido")!.rects[0]!
  const chain = lines[0]!,
    { pts, s } = chain
  const over: Array<number> = []
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const [ax, ay, bx, by] = [pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!]
    if (ay < y1 === by < y1) continue
    const t = (y1 - ay) / (by - ay),
      x = ax + (bx - ax) * t
    if (x >= x0 && x <= x1) over.push(s[k / 2]! + (s[k / 2 + 1]! - s[k / 2]!) * t)
  }
  assert.equal(over.length, 1, `the line crosses the seam ${over.length} times`)
  const at = over[0]!
  assert.ok(
    railway.stations.some((st) => st.s1 < at) && railway.stations.some((st) => st.s0 > at),
    "a station on either side",
  )
  for (const way of [-1, 1]) {
    const rise = Math.abs(zAt(chain, at + 100 * way) - zAt(chain, at))
    assert.ok(rise <= 2.5 + 0.1, `${rise.toFixed(2)} m over 100 m ${way > 0 ? "on" : "back"}`)
  }
})
