// The water's checks over the whole of Lunigiana's map: each river's width and bed by reach, its
// catchment along its course and from beyond the grid's edge, and the walls by the water.
import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { pointInRing as inRing } from "../../../tools/geometry.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { OFF_MAP } from "../../../tools/off-map.ts"
import { PARTS } from "../../../tools/region.ts"
import { polygonWidth } from "../../../tools/water-span.ts"
import { PERCH } from "../../../tools/water.ts"
import { MEAN, SPATE } from "../../__tests__/flows.ts"
import { meets } from "../../body.ts"
import { fillPolygon, inRings, segDist2, segmentDistance } from "../../collide.ts"
import { channelOf, SEA_LEVEL, STAGE } from "../../water/channel.ts"
import { waterIndex } from "../../water/rivers.ts"
import { terrainZ } from "../ground.ts"
import { MAP, outlineDistance, wallsNear } from "../index.ts"
import { isWaterArea } from "../kinds.ts"
import { forkShares } from "./fork-checks.ts"
import { inflowsReachPlay } from "./off-map-checks.ts"

/** The dense layers and the vectors live in the tiles: these checks read them all, joined in the whole map's order. */
const WHOLE = wholeMap()

// The width by reach (`reaches` in src/tools/water-reaches.ts) against the beds read on the 2010 and
// 2023 orthophotos, at a point of each reach. Regression: the Magra had one pair of widths from
// Previdè to the Aulella, 25 m of water where its bed is 8-15 m wide; the Lucido's valley was 22 m
// wide all along; and a stream OSM names was 6 m wide however much it drained, the Mangiola's 38 km²
// and the Civiglia's 35 too.
test("water: the rivers' beds are as wide as the orthophotos show them, reach by reach", () => {
  /** The bed's width, m, of the piece of `name` that runs nearest (x, y). */
  const bedAt = (name: string, x: number, y: number) => {
    let best = Infinity,
      width = 0
    for (const { pts, bed, name: own } of WHOLE.water)
      if (own === name)
        for (let k = 0; k + 3 < pts.length; k += 2) {
          const { d2 } = segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!)
          if (d2 < best) [best, width] = [d2, 2 * bed]
        }
    return width
  }
  for (const [name, x, y, least, most] of [
    ["Fiume Magra", -17700, 28400, 8, 16], // below Previdè
    ["Fiume Magra", -19490, 25500, 10, 22], // above Pontremoli
    ["Fiume Magra", -15100, 17000, 26, 27], // at Villafranca, over 100 m of gravel
    ["Torrente Aulella", -5100, 4750, 20, 27], // by Soliera
    ["Torrente Aulella", 1200, 3150, 10, 18], // the wooded channel at Codiponte
    ["Torrente Aulella", 5300, 6250, 6, 12], // the head above Casola
    ["Torrente Lucido", -1700, 2900, 14, 22], // the bars at Pian del Molino
    ["Torrente Lucido", 1900, -3050, 6, 12], // the gorge below Vinca
    ["Torrente Bardine", -10250, 3300, 14, 27], // below Bardine
    ["Torrente Rosaro", -3000, 6100, 12, 18],
    ["Torrente Bagnone", -13240, 14800, 13, 26],
    ["Torrente Taverone", -9900, 9000, 14, 22],
    ["Torrente Verde", -22700, 28250, 13, 20],
    ["Torrente Mangiola", -17000, 17380, 14, 26],
    ["Torrente Civiglia", -13050, 7400, 10, 18],
    ["Torrente Taponecco", -4300, 14800, 8, 14],
  ] as const) {
    const width = bedAt(name, x, y)
    assert.ok(width >= least && width <= most, `${name} at (${x}, ${y}): ${width} m`)
  }
})

test("water: no bed doubles or halves along a way, nor halves into the next way of its name", () => {
  const steps: Array<string> = [],
    starts = new Map<string, Array<(typeof WHOLE.water)[number]>>()
  for (const w of WHOLE.water) {
    const at = `${w.pts[0]},${w.pts[1]}`
    starts.set(at, [...(starts.get(at) ?? []), w])
  }
  let cuts = 0,
    joins = 0
  for (const w of WHOLE.water)
    for (const next of starts.get(`${w.pts.at(-2)},${w.pts.at(-1)}`) ?? []) {
      const along = next.id === w.id
      if (next === w || (!along && (w.name === undefined || next.name !== w.name))) continue
      if (along) cuts++
      else joins++
      // Where ways meet, a river may take in another as large.
      if (w.bed > 2 * next.bed || (along && next.bed > 2 * w.bed))
        steps.push(`${w.name ?? w.id} at ${next.pts[0]}, ${next.pts[1]}: ${w.bed} to ${next.bed}`)
    }
  assert.ok(cuts > 100 && joins > 1000, `${cuts} cuts, ${joins} joins`)
  assert.deepEqual(steps, [])
})

// Issue #21: the Torrente Parmignola, the regional border, is a 5 m channel between its banks all its
// course on the NC5 (146 sections 40 m apart: medians 5.5 m for its upper stream's ways, 4.6 for the
// middle's and 5.2 for the river's); a canal on the plain, under 5 m of mean ground (`PLAIN`), is 4 m
// (360 drawn sections over 37 ways, median 4.0, 2.8-7.2 m between the 10th and 90th percentile), a
// ditch there and a canal above it keep a stream's 2 m (the NC5 draws a ditch's channel at 82 of 169
// sections), and the Canale Lunense its 5 m. The pair is the two unnamed canals nearest the threshold:
// 135653576 (4.57 m of mean ground) and 135653584 (5.13 m).
test("water: the Torrente Parmignola and the Luni plain's canals take their measured widths by reach", () => {
  const size = (id: number) => {
    const o = WHOLE.water.find((v) => v.id === id)
    return [o?.w, o?.bed, o?.depth]
  }
  // Parmignola: 206629834 (103 m of ground) its head, 194259453 (63 m) and 194259545 (48 m) its
  // stream, 135653561 (7 m) its last way to the sea.
  assert.deepEqual([206629834, 194259453, 194259545, 135653561].map(size), [
    [5, 3.5, 1],
    [5, 3.5, 1],
    [5, 3.5, 1],
    [5, 3.5, 2.5],
  ])
  // Canals: 135653576 (4.57 m) under the threshold, 135653584 (5.13 m) over it.
  assert.deepEqual([135653576, 135653584].map(size), [
    [4, 3, 1],
    [2, 3, 1],
  ])
  // A ditch on the plain: 503040141, by Luni station (4.1 m); the Canale Lunense: 319646163 (2.5 m).
  assert.deepEqual([503040141, 319646163].map(size), [
    [2, 3, 1],
    [5, 3.5, 1],
  ])
})

/** The pieces of the Magra's way through its estuary that reach it (y below −8183). */
const estuary = () =>
  WHOLE.water.filter((w) => w.id === 23497642 && w.pts.some((v, i) => i % 2 === 1 && v < -8183))

// Issue #21: the Magra's estuary (OSM relation 21151807, water=river) is wide water across its
// polygon: 24 sections 250 m apart along the Magra's line below y −8183, square to the line, read
// 124-340 m (median 170 m) from the polygon's edges. The line keeps 25 m at most for its carve
// and its reach, while
// the water's depth and current read the flow width its vertices in the polygon carry (`Water.span`,
// src/tools/water-span.ts): the widest circle of the polygon that holds the vertex, less its
// islands.
test("water: the Magra's estuary is 124-340 m across its polygon, its line 20-25 m, its vertices' flow width the polygon's", () => {
  const pieces = estuary()
  const indices = new Set(pieces.map((w) => WHOLE.water.indexOf(w)))
  const polygons = WHOLE.areas.filter(
    (a) => a.kind === "river" && a.waters?.some((i) => indices.has(i)),
  )
  assert.ok(polygons.length > 0, "the Magra runs in a river polygon")
  for (const { w, bed } of pieces) assert.ok(w >= 20 && w <= 25 && bed === 13.5, `${w}/${bed} m`)
  const inside = (x: number, y: number) => polygons.some((p) => inRings(p.rings, x, y))
  const widths: Array<number> = []
  for (const magra of pieces) {
    let along = 0,
      next = 0
    for (let k = 0; k + 1 < magra.z.length; k++) {
      const ax = magra.pts[2 * k]!,
        ay = magra.pts[2 * k + 1]!,
        length = Ops.hypot(magra.pts[2 * k + 2]! - ax, magra.pts[2 * k + 3]! - ay)
      if (length < 1e-6) continue
      const ux = (magra.pts[2 * k + 2]! - ax) / length,
        uy = (magra.pts[2 * k + 3]! - ay) / length
      for (; next <= along + length; next += 250) {
        const x = ax + ux * (next - along),
          y = ay + uy * (next - along)
        if (y > -8183) continue
        const at = (t: number) => inside(x - uy * t, y + ux * t)
        let near: number | undefined
        for (let d = 0; d <= 30 && near === undefined; d += 0.5)
          near = at(d) ? d : at(-d) ? -d : undefined
        if (near === undefined) continue
        let lo = near,
          hi = near
        while (lo > -600 && at(lo - 0.5)) lo -= 0.5
        while (hi < 600 && at(hi + 0.5)) hi += 0.5
        widths.push(hi - lo + 0.5)
      }
      along += length
    }
  }
  const median = [...widths].sort((p, q) => p - q)[Math.floor(widths.length / 2)]!
  assert.ok(widths.length >= 20, `${widths.length} sections`)
  assert.ok(Math.min(...widths) > 100 && Math.max(...widths) < 360, `${widths} m`)
  assert.ok(median > 150 && median < 200, `median ${median} m`)
  // The flow width of the Magra's vertices where it drains 1,640 km² and over, the estuary's: 47
  // vertices, 131-343 m, 221 m at the median (the polygon's 170 m chord and its islands' share), never
  // under the line's 25 m.
  const spans = pieces.flatMap((magra) =>
    magra.area.flatMap((area, k) =>
      area >= 1640 && (magra.span?.[k] ?? magra.w) > magra.w ? [magra.span![k]!] : [],
    ),
  )
  const spanMedian = [...spans].sort((p, q) => p - q)[Math.floor(spans.length / 2)]!
  assert.ok(spans.length >= 40, `${spans.length} vertices in the estuary`)
  assert.ok(spanMedian > 200 && spanMedian < 240, `median flow width ${spanMedian} m`)
  assert.ok(Math.min(...spans) > 100, `narrowest flow width ${Math.min(...spans)} m`)
})

// Regression (issue #21): in a 25 m line the Magra's spate (0.6 m³/s per km²) stood 6.76 m deep
// where it drains 1,664 km², 5.46 m over its bed of −1.3 m at the Ponte della Colombiera, over the
// decks of the bridges across the estuary (1.0-2.6 m). In its polygon's width it stands 1.6-2.7 m
// deep (2.05 m at the median): 0.3-1.4 m a.s.l. (0.75 m at the median), under the decks of the
// estuary's bridges.
test("water: the Magra's spate in the estuary stands under 1.5 m a.s.l., 1.5-2.8 m deep, where it drains 1,640 km² and over", () => {
  const levels: Array<number> = [],
    depths: Array<number> = []
  for (const magra of estuary()) {
    const ch = channelOf(magra)
    magra.area.forEach((area, k) => {
      if (area < 1640 || (magra.span?.[k] ?? magra.w) <= magra.w) return
      const depth = ch.stage[k]! * Ops.pow(SPATE, STAGE)
      depths.push(depth)
      levels.push(Math.max(ch.bed[k]! + depth, SEA_LEVEL))
    })
  }
  assert.ok(levels.length >= 20, `${levels.length} vertices`)
  assert.ok(Math.max(...levels) < 1.5, `the spate stands ${Math.max(...levels)} m a.s.l.`)
  assert.ok(
    Math.min(...depths) > 1.5 && Math.max(...depths) < 2.8,
    `${Math.min(...depths)}-${Math.max(...depths)} m deep`,
  )
})

// The flow width (`Water.span`) is read here on every 5th vertex of the pieces and every vertex of
// the Magra's.
test("water: a vertex's flow width is its line's w, or its river polygon's width where that is wider", () => {
  let checked = 0,
    widened = 0
  const polygons = new Map<
    number,
    Array<{ rings: ReadonlyArray<ReadonlyArray<number>>; width: (x: number, y: number) => number }>
  >()
  WHOLE.areas.forEach((a) => {
    if (a.kind !== "river" || a.waters === undefined) return
    const polygon = { rings: a.rings, width: polygonWidth(a.rings) }
    for (const i of a.waters) polygons.set(i, [...(polygons.get(i) ?? []), polygon])
  })
  WHOLE.water.forEach((w, i) => {
    const mine = polygons.get(i) ?? []
    if (w.span === undefined) return
    assert.equal(w.span.length, w.pts.length / 2, `water ${w.id}: a width per vertex`)
    w.span.forEach((s, k) => {
      const x = w.pts[2 * k]!,
        y = w.pts[2 * k + 1]!
      assert.ok(s >= w.w, `water ${w.id} vertex ${k}: ${s} m under its line's ${w.w} m`)
      const among = mine.filter((p) => inRings(p.rings, x, y))
      if (s > w.w) widened++
      if (s > w.w)
        assert.ok(among.length > 0, `water ${w.id} vertex ${k} widened outside its polygons`)
      if (k % 5 !== 0 && w.id !== 23497642) return
      checked++
      const widest = Math.max(w.w, ...among.map((p) => p.width(x, y)))
      assert.ok(
        Math.abs(s - widest) <= 0.05 + 1e-9,
        `water ${w.id} vertex ${k}: ${s} m, its polygon's ${widest} m`,
      )
    })
  })
  assert.ok(widened > 2000, `${widened} vertices widened`)
  assert.ok(checked > 500, `${checked} vertices checked`)
})

test("water: catchments grow downstream but past a fork; the Lucido drains 47 km² where it meets the Aulella, the Rosaro crosses y 13000 with 14.5, the Aulella drains 202 at Fivizzano's west edge and 318 at its mouth, the Bardine 65 at its", () => {
  // A river running on past a fork leaves its arm a share of its water, and shrinks nowhere else.
  const starts = new Set(WHOLE.water.map(({ pts }) => `${pts[0]},${pts[1]}`))
  for (const w of WHOLE.water)
    w.area.forEach((a, k) =>
      assert.ok(
        k === 0 || a >= w.area[k - 1]! || starts.has(`${w.pts[2 * k]},${w.pts[2 * k + 1]}`),
        `water ${w.id} shrinks at ${k}`,
      ),
    )
  // Regression: a tributary's mouth read the receiving river's node, so a trickle's last vertex took
  // the river's 45 km². A jump over the last segment is that fault where the water it joins reads
  // as much there or more (none joined, it reads 0); one it reads less than can be no area of its,
  // but a D8 path crossing the last segment on a plain: the ditch 812989995 by Santo Stefano di Magra
  // gathers 1.47 km² 86 m before its end, on a last segment of 105 m, where the ditch 896202894 it
  // joins reads 0.
  const joined = new Map<string, number>()
  for (const w of WHOLE.water)
    for (let k = 0; k + 1 < w.area.length; k++) {
      const key = `${w.pts[2 * k]},${w.pts[2 * k + 1]}`
      joined.set(key, Math.max(joined.get(key) ?? 0, w.area[k]!))
    }
  for (const w of WHOLE.water) {
    const [before, mouth] = w.area.slice(-2)
    const receiver = joined.get(`${w.pts.at(-2)},${w.pts.at(-1)}`) ?? 0
    if (before !== undefined)
      assert.ok(
        mouth! <= 1.5 * before + 1 || receiver < mouth!,
        `water ${w.id}: ${before} km² jumps to ${mouth} at its mouth, the water it joins ${receiver}`,
      )
  }
  const lucido = WHOLE.water.filter((w) => w.name === "Torrente Lucido" && w.kind === "river")
  const mouth = Math.max(...lucido.map((w) => w.area.at(-1)!))
  assert.ok(Math.abs(mouth - 47) < 2, `the Lucido drains ${mouth} km²`)
  // Regression: the Rosaro's heads beyond y 13000 were sized as the Soliera gauge's 208 km² less
  // what the map's D8 gathers, 26.2 km², near twice the 14.7 a D8 on the MS 10 m DTM gives them.
  // Then Bagnone's part grew the grid past y 13000 and its entry there came in nowhere: the Rosaro
  // came into play with the 5.08 km² of the grid's ground alone (issue #22). Since Comano's part
  // (issue #23) the heads are the grid's own ground and no entry brings them: the Rosaro crosses
  // y 13000, Fivizzano's north edge, with the 14.5 km² a D8 on the MS 10 m DTM gives it there.
  const head = Math.max(
    ...WHOLE.water
      .filter((w) => w.name === "Torrente Rosaro")
      .flatMap((w) =>
        w.area.filter((_, k) => k > 0 && w.pts[2 * k - 1]! > 13000 && w.pts[2 * k + 1]! <= 13000),
      ),
  )
  assert.ok(Math.abs(head - 14.5) < 0.5, `the Rosaro crosses y 13000 with ${head} km²`)
  // ARPAL gives the gauge 208 km²; the DTMs' own basins are smaller (the MS 10 m DTM's 200.7 at
  // Soliera), and the map's ground and the streams OFF_MAP brings in give 199.9 there, and 202.5
  // where it crosses Fivizzano's west edge, by which it left the play area before Aulla's part
  // (issue #19). It read 199.4 there, and 313.1 at its mouth, until the Fosso Carpineto brought its
  // 1.7 km² across the notch's edge at x 6000 and the Rosaro the ground beside its heads that the
  // grid's edge drained out and the D8 brings back (issue #22).
  const aulella = WHOLE.water.filter((w) => w.name === "Torrente Aulella")
  const seam = PARTS.find((p) => p.key === "fivizzano")!.rects[0]![0]
  const crossing = Math.max(
    ...aulella.flatMap((w) =>
      w.area.filter((_, k) => k > 0 && w.pts[2 * k - 2]! >= seam && w.pts[2 * k]! < seam),
    ),
  )
  assert.ok(Math.abs(crossing - 202.5) < 3, `the Aulella crosses x ${seam} with ${crossing} km²`)
  // ARPAL's gauge at Soliera, 4 km below Gragnola and below the Rosaro's mouth: the DTMs' own basins
  // are smaller than the gauge's 208 km² (the MS 10 m DTM's D8 gives 200.7), and the map reads the
  // Aulella 199.9 at the gauge's sample (-5119, 4715), within 0.5 % of the D8 and 4 % under the
  // gauge. The Rosaro, the one tributary above it that comes from Comano's part, ends there with
  // its own 83 km², 40 % of the gauge's basin.
  const atGauge = Math.max(
    ...aulella.flatMap((w) =>
      w.area.filter((_, k) => Ops.hypot(w.pts[2 * k]! + 5119, w.pts[2 * k + 1]! - 4715) < 30),
    ),
  )
  assert.ok(
    Math.abs(atGauge - 200.7) < 3 && atGauge > 0.95 * 208 && atGauge < 208,
    `the Aulella drains ${atGauge} km² at the Soliera gauge, the D8's 200.7 and ARPAL's 208`,
  )
  const rosaroMouth = Math.max(
    ...WHOLE.water.filter((w) => w.name === "Torrente Rosaro").map((w) => w.area.at(-1)!),
  )
  assert.ok(Math.abs(rosaroMouth - 83) < 3, `the Rosaro meets the Aulella with ${rosaroMouth} km²`)
  // A D8 on the MS 10 m DTM gives it 319.3 km² 100 m above its mouth in the Magra at Aulla, and
  // 200.7 at Soliera: the map reads 318.5 and 199.9, within 0.4 % of it (the Autorità di bacino del
  // Magra gives the Aulella 317.6 km², Piano stralcio "Assetto idrogeologico", Relazione generale,
  // D.C.I. n. 3 of 29/06/2016, p. 27).
  const atMagra = Math.max(...aulella.map((w) => w.area.at(-1)!))
  assert.ok(Math.abs(atMagra - 318.5) < 3, `the Aulella meets the Magra with ${atMagra} km²`)
  // Regression: fosdinovo's north edge cut the Bardine 100 m short of the notch, and its basin
  // drained out up the Canale del Torchio to the box's west edge: the Bardine left with 117.3 km²,
  // its own 58.1 twice and the Torchio's 0.8 (issue #18). It left with 59.0; whole to its mouth in
  // the Aulella (Aulla's part, issue #19), it gains its last 0.4 km of valley and the heads of the
  // Canale del Torchio, the Fosso Acqua Chiara and the Fosso di Faeta west of x −11500, which the
  // grown box holds. Sarzana's part (issue #20) brings the ground west of x −11500 south of y 3900, a
  // notch before whose outlet drained the ground beside it, and the Bardine 2.3 km² of its heads.
  const bardine = Math.max(
    ...WHOLE.water.filter((w) => w.name === "Torrente Bardine").map((w) => w.area.at(-1)!),
  )
  assert.ok(Math.abs(bardine - 65.3) < 2, `the Bardine meets the Aulella with ${bardine} km²`)
  // Regression: fivizzano's west edge cut the Aulella 700 m short of the notch, the fill made its
  // trench a lake for 10 km, and D8 ran the river across it down a 2 m side stream by Soliera (way
  // 140780331, 108.5 km²) and, by Gragnola, Il Canalaccio (55.4); the Torchio drained the Bardine's
  // 59.2 out to the box's west edge.
  const most = (keep: (w: (typeof WHOLE.water)[number]) => boolean) =>
    Math.max(...WHOLE.water.filter(keep).flatMap((w) => w.area))
  assert.ok(most((w) => w.id === 140780331) < 1, "the side stream by Soliera")
  assert.ok(most((w) => w.name === "Il Canalaccio") < 6, "Il Canalaccio")
  // Loosened from 2: the Torchio's head and the Fosso Acqua Chiara's west of x −11500, 1.6 km² the
  // grown box brought in with Aulla's part, take it from 0.82 to 2.45, and the notch south of it,
  // ground since Sarzana's part, to 4.39: still far from the Bardine's.
  assert.ok(most((w) => w.name === "Canale del Torchio") < 5, "the Canale del Torchio")
})

type Piece = (typeof WHOLE.water)[number]

/** The vertex of `w` at (x, y), −1 where none is. */
const vertexAt = (w: Piece, x: number, y: number) =>
  w.z.findIndex((_, k) => w.pts[2 * k] === x && w.pts[2 * k + 1] === y)

/** The pieces of the water named `name`. */
const named = (name: string) => WHOLE.water.filter((w) => w.name === name)

/** The most the pieces of `name` read where they cross y = `y` southward, km². */
const crossing = (name: string, y: number) =>
  Math.max(
    ...named(name).flatMap((w) =>
      w.area.filter((_, k) => k > 0 && w.pts[2 * k - 1]! > y && w.pts[2 * k + 1]! <= y),
    ),
  )

// Regression: the Magra and the Taverone came in over the box's north edge with nothing, so the
// Magra left the play area with 412.6 km² and the Taverone met it with 33.9 (issue #19). Then
// Bagnone's part grew the grid past y 13000, OFF_MAP's points there lay inside it, and they came in
// nowhere again: the Magra came into the play area with 4.27 km² and the Taverone with 12.8 (#22).
// Pontremoli's part (#24) filled the notch the Magra's entry lay on (−14776, 14000, 418.2 km²), and
// the Magra rises in the grid (the Cisa part's, #25) and its source's ground drains to it: no entry
// brings it, it is the Canale di Ronco's and the Fosso del Morasco's, which meet at (−12757, 30369).
// Comano's part (issue #23) fills the grid up to y 24000 east of x −4000: the Taverone rises in play
// and no entry of OFF_MAP brings it, so its area is the grid's ground along its whole course.
test("water: the Magra and the Taverone bring their heads: the Magra crosses y 26000 with 54 km², the Taverone crosses x −4500 with 68, 87 1.3 km above its mouth; the Magra 937 at y 3900", () => {
  // A D8 on a 10 m DEM (the build's tiles and the MS 10 m DTM) gives the Magra 54.13 km² where it
  // crosses y 26000, as it gave it as an entry there (off-map.ts's OFF_MAP) before the Cisa
  // part grew the grid past it: the map's own ground gathers 53.96 there now. It gives the Taverone
  // 67.9 where it crosses x -4500, Bagnone's east edge before Comano's part, the 68.2 the map's
  // ground alone gathers there now.
  const magra = crossing("Fiume Magra", 26000)
  assert.ok(Math.abs(magra - 54.1) < 0.5, `the Magra crosses y 26000 with ${magra} km²`)
  const main = WHOLE.water.filter((w) => w.id === 700556145)
  const taverone = Math.max(
    ...main.flatMap((w) =>
      w.area.filter((_, k) => k > 0 && w.pts[2 * k - 2]! > -4500 && w.pts[2 * k]! <= -4500),
    ),
  )
  assert.ok(Math.abs(taverone - 67.9) < 0.5, `the Taverone crosses x -4500 with ${taverone} km²`)
  // It rises in play: its head is a rivulet under 0.1 km², not an entry, and no piece of it starts
  // on the outline's cut with an area.
  const heads = named("Torrente Taverone").filter((w) => w.area[0]! < 0.1)
  assert.ok(heads.length >= 3, `${heads.length} heads of the Taverone rise under 0.1 km²`)
  // The 10 m DTM's D8 gives 86.7 km² where its way from the edge ends, and the Autorità di bacino del
  // Magra 87.2 to the Taverone (Piano stralcio "Assetto idrogeologico", Relazione generale, D.C.I.
  // n. 3 of 29/06/2016, p. 27), the Civiglia, which joins it 84 m above its mouth, left out. It read
  // 82.5 while the map's 4 m grid drained 3.4 km² of the land by its entry out across the box's
  // edge, which OFF_MAP's entries left out before Bagnone's part.
  const end = Math.max(...main.map((w) => w.area.at(-1)!))
  assert.ok(Math.abs(end - 86.7) < 2, `the Taverone drains ${end} km² 1.3 km above its mouth`)
  // A D8 on a 10 m DEM (the build's tiles over the grid, the MS 10 m DTM beyond it, 2026-12-10, the
  // Zeri part's grid) gives 937.55 km² at (−14430, 3900), where the Magra left the play area before
  // Sarzana's part made it a seam (issue #20; the gauge at Calamazza, a little downstream, 932 by
  // sources not checked), and the map reads 936.03, 0.16 % under it. With the part before it read
  // 930.06 (the D8 of that part gave 930.5): the Gordana, the Teglia, the Orsara and the Betigna came
  // in as heads (off-map.ts) and now the grid holds their basins, so the Magra at (−14776, 14000)
  // reads 421.39 (the D8's 421.82) where it read 414.4. It
  // read 918.0 while OFF_MAP left out the ground the grid's edge drains out and the rivulets that
  // join the Taverone and the Rosaro beyond the play area (issue #22), and 928.9 with Pontremoli's
  // part, whose grid holds the heads and takes the Magra in at y 26000.
  const seam = crossing("Fiume Magra", 3900)
  assert.ok(Math.abs(seam - 937.5) < 5, `the Magra crosses y 3900 with ${seam} km²`)
})

// Regression: the arm of a braid D8 runs down carried the whole river and the other half of it, and the rejoin added them: past
// its braids the Verde met the Magra with 119.5 km² of its 68 and the Gordana with 53.9 of its 50.
test("water: no fork's arms carry more than the river brings them, and the braided Verde and Gordana keep their basins", () => {
  const { forks, over } = forkShares(WHOLE.water)
  assert.ok(forks > 30, `${forks} forks`)
  assert.deepEqual(over, [])
  // The Autorità di bacino del Magra's basins (Piano stralcio "Assetto idrogeologico", Relazione generale, p. 27).
  for (const [name, km2] of [
    ["Torrente Verde", 68],
    ["Torrente Gordana", 50],
  ] as const) {
    const most = Math.max(...named(name).flatMap((w) => w.area))
    assert.ok(Math.abs(most - km2) < 2, `the ${name} drains ${most} km², not ${km2}`)
  }
})

// Issue #24: the Torrente Bagnone no longer leaves the play area at x −13500: it runs on in
// Pontremoli's part and meets the Magra at (−14849, 14198), where the Magra's pieces end on it.
test("water: the Torrente Bagnone meets the Magra with 60 km² of its 59", () => {
  // The Autorità di bacino del Magra gives the Bagnone 59 km² (Piano stralcio "Assetto
  // idrogeologico", Relazione generale, D.C.I. n. 3 of 29/06/2016, p. 27), and a D8 on a 10 m DEM
  // (the MS 10 m DTM) 59.9 above its mouth: the map reads the same, its 4 m grid and the entry's
  // 12 m inset cancelling here.
  const mouths = named("Torrente Bagnone").flatMap((b) =>
    named("Fiume Magra").flatMap((m) =>
      vertexAt(m, b.pts.at(-2)!, b.pts.at(-1)!) > 0 ? [b.area.at(-1)!] : [],
    ),
  )
  assert.equal(mouths.length, 1, "the Bagnone meets the Magra once")
  assert.ok(Math.abs(mouths[0]! - 59.9) < 2, `the Bagnone meets the Magra with ${mouths[0]} km²`)
})

/** The rounding of the grid's heights (whole decimetres), m, and a float's slack. */
const ROUND = 0.05 + 1e-9

/** The lake of `name` in the map's areas, with the heights of the nodes inside its ring (decimetres read as metres). */
const lakeNamed = (name: string) => {
  const lake = WHOLE.areas.find((a) => a.kind === "lake" && a.name === name)
  assert.ok(lake?.level !== undefined, `${name} is a lake with a level`)
  const hm = WHOLE.heightmap,
    ring = lake.rings
  const xs = ring[0]!.filter((_, k) => k % 2 === 0),
    ys = ring[0]!.filter((_, k) => k % 2 === 1)
  const heights: Array<number> = []
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += hm.cell)
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += hm.cell) {
      if (ring.filter((r) => inRing(x, y, r)).length % 2 === 0) continue
      const i = Math.round((x - hm.x0) / hm.cell),
        j = Math.round((y - hm.y0) / hm.cell)
      heights.push(hm.data[j * hm.cols + i]! / 10)
    }
  return { level: lake.level, ring: ring[0]!, heights }
}

// Issue #23: Lago Paduli, the Lagastrello reservoir (OSM relation 1363347, no `ele`), is flat at its
// level: one level over its ring, its nodes carved under it or left as a bank 1 m over it, but its
// edge's. The surface model of 2021 and the 10 m DTM read its water 1,147.9-1,156.5 m, 1,150.2 m at
// the median, and its edge's lowest node, its spill, 1,149.7 m, which the level takes (`levelOf`).
// The issue says about 1,150 m; Wikipedia gives about 1,157 m and a 38.6 ha lake, where OSM's ring
// holds 28.3 ha, and no height of the surface model supports the 7 m (left open). Lago Padule
// (93986030) and Lago Lungo (145113816) read flat on LiDAR, 1,166.8 and 1,182.7 m; Lago Squincio
// (46848921), 11 of whose 24 vertices lie in play, is kept whole at 1,241.5 m, under the 1,242.1 m
// the 10 m DTM reads at its median.
test("water: Lago Paduli, Lago Padule, Lago Lungo and Lago Squincio stand at one level each, flat over their ring", () => {
  for (const [name, real, tolerance] of [
    ["Lago Paduli", 1150, 0.5],
    ["Lago Padule", 1166.8, 0.2],
    ["Lago Lungo", 1182.7, 0.2],
    ["Lago Squincio", 1242.1, 1],
  ] as const) {
    const { level, heights } = lakeNamed(name)
    assert.ok(Math.abs(level - real) <= tolerance, `${name} stands at ${level} m, not ${real}`)
    assert.ok(heights.length > 100, `${name} holds ${heights.length} nodes`)
    // Only its edge nodes, which the carve raises to the level (by a rounding at most, but the
    // level is no higher than the spill, so the ground there may read up to a metre over), stand
    // between the water and a bank: 0.4 % of Paduli's ring, 3.8-6.4 % of the others'.
    const between = heights.filter((z) => z > level + ROUND && z < level + 1 - ROUND).length
    assert.ok(
      between / heights.length < 0.08,
      `${name}: ${between} of ${heights.length} nodes between its level ${level} and a bank over it`,
    )
    // Held: carved down to its floor, 3 m under the level at most, and most of the ring is water.
    assert.ok(Math.min(...heights) >= level - 3 - ROUND, `${name}: carved under ${level - 3} m`)
    const wet = heights.filter((z) => z <= level + ROUND).length / heights.length
    assert.ok(wet > 0.6, `${name}: ${(100 * wet).toFixed(0)} % of its ring's nodes hold water`)
  }
  // Lago Squincio straddles the regional border: the build keeps its whole ring (the terrain holds
  // Emilia-Romagna's ground there, so its level and its carve are the lake's), 11 of its vertices in
  // play and the rest beyond the outline, which walls the player off from the far shore.
  const { ring } = lakeNamed("Lago Squincio")
  let inside = 0
  for (let k = 0; k < ring.length; k += 2)
    if (MAP.outline.filter((r) => inRing(ring[k]!, ring[k + 1]!, r)).length % 2 === 1) inside++
  assert.equal(inside, 11, "11 of Lago Squincio's vertices lie in play")
  assert.ok(ring.length / 2 > inside, "the rest of its ring lies beyond the outline")
  // Lago Paduli is the 1,150 m reservoir of the issue: its ring is over 1 km long.
  const paduli = lakeNamed("Lago Paduli").ring
  const ys = paduli.filter((_, k) => k % 2 === 1)
  assert.ok(Math.max(...ys) - Math.min(...ys) > 1000, "Lago Paduli's ring is 1.1 km long")
})

// Issue #26: Lago degli Aracci and Lago Peloso by the Zum Zeri ski area, Lago Grande by Monte Gottero
// and the Villaggio's artificial pond are OSM water=pond polygons, and each stands at the level of
// the water the LiDAR (Zeri's, 2010) reads over it: Aracci 1,170.4 m (the median of its nodes 1,170.6),
// the Villaggio's pond 1,193.3, Peloso 1,240.1 (its spill, 1,240.2 the median of 155 nodes read flat
// within 0.9 m) and Lago Grande 1,521.4 (its spill, the median 1,522.3). OSM's `ele` is 1,168 m on the
// Aracci (2.4 m under the LiDAR's, not taken), 1,244 m on Peloso (3.8 m over every node the lake
// holds: it stood there, its shore raised round a pond at 1,240) and 1,550 m on Lago Grande (27 m
// over every node it holds, 1,521.4-1,527.1 m).
test("water: Lago degli Aracci, the Villaggio's pond, Lago Peloso and Lago Grande stand at the water the LiDAR reads over them, their shores not raised over it", () => {
  for (const [name, real, tolerance] of [
    ["Lago degli Aracci", 1170.6, 0.5],
    ["Laghetto artificiale del Villaggio Aracci", 1193.5, 0.5],
    ["Lago Peloso", 1240.2, 0.5],
    ["Lago Grande", 1522.3, 1.5],
  ] as const) {
    const { level, heights } = lakeNamed(name)
    assert.ok(Math.abs(level - real) <= tolerance, `${name} stands at ${level} m, not ${real}`)
    // It holds water: a node of its ring carved under the level (Lago Grande lies on a slope, 39 %
    // of its nodes wet, the rest the bank over its spill).
    assert.ok(
      heights.some((z) => z < level - ROUND),
      `${name} holds no water at ${level} m`,
    )
  }
})

// Regression: the Torrente Dorgia's 1.8 km² came in over the west edge in OFF_MAP, though no piece
// of it is in play (it runs down La Spezia's side to the gulf), so the build added it nowhere and
// nothing failed (issue #20). Then Bagnone's part grew the grid past the north edge's entries, and
// the check passed them by as off the box's edge (issue #22). Pontremoli's part listed the Torrente
// Pilaca twice, and the check read the larger entry's area off the name's maximum: the second entry
// reached no water in play, and nothing failed (issue #24). Then the Cisa part moved the Gordana's,
// the Teglia's, the Orsara's and the Betigna's entries from x −24700 to x −26000, 1.3 km beyond the
// play area: a piece of the name a long way down read the area whatever became of the entry on its
// way, so an entry no piece starts at is read where its stream reaches the play area, at the piece
// whose first sample is nearest it. Each entry is read at the piece that starts within 10 m of its
// point, where its area comes in; an entry beyond the outline has none, and stands alone under its
// name (the Fosso Carpineto, the Vara and the Durasca). The Zeri part (#26) grew the grid over the
// Gordana's, the Teglia's, the Orsara's, the Betigna's and the Verde's entries, which add nothing
// there and are gone (off-map.test.ts checks every entry lies on an edge of the grid).
test("water: every stream OFF_MAP brings into Lunigiana is in play, and reads its area", () => {
  inflowsReachPlay(WHOLE.water, OFF_MAP.lunigiana)
})

/** Where the Vara meets the Magra at Fornola: its last piece, ending on vertex `k` of the Magra's `into`. */
const fornola = () => {
  const ends = named("Fiume Vara").flatMap((mouth) =>
    named("Fiume Magra").flatMap((into) => {
      const k = vertexAt(into, mouth.pts.at(-2)!, mouth.pts.at(-1)!)
      return k > 0 ? [{ mouth, into, k }] : []
    }),
  )
  assert.equal(ends.length, 1, "the Vara meets the Magra once")
  return ends[0]!
}

// Issue #20: the Vara comes in from beyond the box's west edge (off-map.ts's OFF_MAP) and
// meets the Magra at Fornola.
test("water: the Vara brings its 552 km² over the west edge and meets the Magra with 603; the Magra reaches the sea with 1,696 of its 1,700", () => {
  // The Vara's first piece starts where the play area's outline cuts it, inside the box: the
  // 552.6 km² a D8 on Liguria's DTM and the MS 10 m DTM gives it where it crosses the box's west
  // edge (x −24000, Pontremoli's part, issue #24; 552.4 at x −23100 before it), and the 4.0 km² of
  // the grid's own ground in between; that edge is the Cisa part's too, so the entry stands.
  const first = named("Fiume Vara").find((w) => outlineDistance(w.pts[0]!, w.pts[1]!) < 1)
  assert.ok(first !== undefined, "a piece of the Vara starts on the play area's outline")
  assert.ok(Math.abs(first.area[0]! - 556.6) < 2, `the Vara brings ${first.area[0]} km²`)
  // The Autorità di bacino del Magra's PGRA gives the Vara about 600 km² at the Magra, and the
  // D8 on Liguria's DTM 605.6: its last piece ends on a vertex of the Magra's, which adds it.
  const { mouth, into, k } = fornola()
  const varaIn = mouth.area.at(-1)!
  assert.ok(Math.abs(varaIn - 605.6) < 5, `the Vara meets the Magra with ${varaIn} km²`)
  const below = into.area.slice(k + 1).find((a) => a > into.area[k - 1]! + 1)
  assert.ok(
    below !== undefined && Math.abs(below - (into.area[k - 1]! + varaIn)) < 1,
    `the Magra ${into.area[k - 1]} km² above Fornola, ${below} below`,
  )
  // The Autorità di bacino gives the Magra about 1,700 km² at its mouth, 1,000 of them Tuscan and
  // 700 Ligurian (1,698.5 in the Piano stralcio's Relazione generale, 2016). It left the play area
  // at y −8500, 4.8 km above its mouth, with 1,632.8 before the coast's part (issue #21). A D8 on a
  // 10 m DEM (the build's tiles over the grid, the MS 10 m DTM beyond it; Liguria's Vara beyond the
  // tiles is nodata, an outlet) gives the Magra without the Vara 1,088.28 km² at (−13400, −8650),
  // and the Vara brings the 556.6 above: 1,644.9. The map crosses y −8500 with 1,642.24 (0.16 %
  // under) and reaches the sea at (−11280, −12780) with 1,696.42, 0.12 % under the basin: the part
  // before read 1,637.0 and 1,691.2, 0.4 % under, with the Gordana, the Teglia, the Orsara and the
  // Betigna coming in as heads and the Zeri part's grid (issue #26) holding their basins now.
  const mouthArea = Math.max(...named("Fiume Magra").map((w) => w.area.at(-1)!))
  assert.ok(
    Math.abs(mouthArea - 1698.5) < 5 && mouthArea < 1698.5,
    `the Magra reaches the sea with ${mouthArea} km²`,
  )
  const through = crossing("Fiume Magra", -8500)
  assert.ok(Math.abs(through - 1644.9) < 5, `the Magra crosses y −8500 with ${through} km²`)
})

/** How far round Fornola the confluence's water is read, m: the plain from Ceparana to Santo Stefano di Magra and Arcola. */
const CONFLUENCE = 3000

// Issue #20's acceptance: the Vara meets the Magra on a plain at 2–10 m (Liguria's DTM, whole
// metres the build's unround smooths), where the water falls a few decimetres a kilometre.
// Regression: a braid of the Vara at (−21347, 1960), rejoining it over the end of the way it
// continues, stood 0.5 m over its first vertex (24.9 m after 24.4).
test("water: the Vara–Magra confluence at Fornola is monotone, each water meeting the one it joins at its level, with no perched water", () => {
  const { mouth, into, k } = fornola()
  assert.equal(mouth.z.at(-1), into.z[k], "the Vara meets the Magra at its level")
  const cx = into.pts[2 * k]!,
    cy = into.pts[2 * k + 1]!
  const round = (x: number, y: number) => Ops.hypot(x - cx, y - cy) <= CONFLUENCE
  // The water round it, and the Vara's down its whole course in the box, its braids too.
  const here = WHOLE.water.filter(
    (w) => w.name === "Fiume Vara" || w.z.some((_, v) => round(w.pts[2 * v]!, w.pts[2 * v + 1]!)),
  )
  // Perched is the build's rule (`dropPerched` in tools/water.ts): a surface more than PERCH over
  // its bed's top, where it runs on the plain's own ground. In a river polygon or a lake their carve
  // sets the ground under it, and a vertex in a wider water's channel is that water's.
  const areas = WHOLE.areas.filter((a) => isWaterArea(a.kind))
  const onPlain = (w: Piece, x: number, y: number) =>
    !areas.some((a) => a.rings.filter((r) => inRing(x, y, r)).length % 2 === 1) &&
    !here.some(
      (o) =>
        o.w > w.w &&
        o.z.some(
          (_, v) =>
            v + 1 < o.z.length &&
            segmentDistance(
              {
                ax: o.pts[2 * v]!,
                ay: o.pts[2 * v + 1]!,
                bx: o.pts[2 * v + 2]!,
                by: o.pts[2 * v + 3]!,
              },
              x,
              y,
            ) <=
              o.w / 2 + 1,
        ),
    )
  const faults: Array<string> = []
  for (const w of here) {
    w.z.forEach((z, v) => {
      if (v > 0 && z > w.z[v - 1]!) faults.push(`${w.id} rises to ${z} at vertex ${v}`)
      const x = w.pts[2 * v]!,
        y = w.pts[2 * v + 1]!
      if (round(x, y) && z > w.floor[v]! + w.depth / 2 + PERCH && onPlain(w, x, y))
        faults.push(
          `${w.id} perched at (${x}, ${y}): ${z} over its bed at ${w.floor[v]!.toFixed(2)}`,
        )
    })
    // Each water ending on another's vertex meets it at its level, in whole decimetres.
    for (const o of WHOLE.water) {
      const v = o === w ? -1 : vertexAt(o, w.pts.at(-2)!, w.pts.at(-1)!)
      if (v >= 0 && v + 1 < o.z.length && Math.abs(o.z[v]! - w.z.at(-1)!) > 0.1 + 1e-9)
        faults.push(`${w.id} meets ${o.id} at ${w.z.at(-1)}, ${o.z[v]} there`)
    }
  }
  assert.deepEqual(faults, [])
  assert.ok(here.length > 5, `${here.length} pieces round the confluence`)
})

/** The Magra's and the Vara's water under this level lies on the plain they meet on, m: Fornola's 12.3 m and on down. */
const PLAIN = 15
/** The lattice the plain's polygons are read on, m. */
const STEP = 16

/** The nearest of `reaches` to (x, y) (one at least), and where along it. */
const nearestReach = <R extends { ax: number; ay: number; bx: number; by: number }>(
  reaches: ReadonlyArray<R>,
  x: number,
  y: number,
) => {
  let best = { reach: reaches[0]!, t: 0, d2: Number.MAX_VALUE }
  for (const reach of reaches) {
    const { d2, t } = segDist2(x, y, reach.ax, reach.ay, reach.bx, reach.by)
    if (d2 < best.d2) best = { reach, t, d2 }
  }
  return best
}

// Issue #20's acceptance, over the river polygons the Magra and the Vara run in (OSM's relation
// 1328370 and the Vara's own): their water is that of the nearest of their waterways where they run
// in them (`insideOf` in water/rivers.ts, as `nearestOn` in tools/water-areas.ts carves them).
// Regression: read on the whole course of a ditch on the terrace beside the Magra's plain
// (1070845492), 259 m off outside the polygon, the Magra's polygon held its water at (−15744, −4608)
// at 8.6 m, 7.3 m over the Magra's and 2.6 m deep.
test("water: on the plain the Magra's and the Vara's polygons hold their waterways' water where they run in them, over the rivers' by more than 1 m only a tributary's that meets them", () => {
  const index = waterIndex(WHOLE.water, WHOLE.areas)
  const rivers = new Set(
    WHOLE.water.flatMap((w, i) => (w.name === "Fiume Magra" || w.name === "Fiume Vara" ? [i] : [])),
  )
  // The waters that meet them: ending on a vertex of theirs, or of a water that does.
  const at = new Map<string, Array<number>>()
  WHOLE.water.forEach((w, i) =>
    w.z.forEach((_, v) => {
      const key = `${w.pts[2 * v]},${w.pts[2 * v + 1]}`
      at.set(key, [...(at.get(key) ?? []), i])
    }),
  )
  const meet = new Set(rivers)
  for (let size = 0; size !== meet.size;) {
    size = meet.size
    WHOLE.water.forEach((w, i) => {
      const on = at.get(`${w.pts.at(-2)},${w.pts.at(-1)}`) ?? []
      if (on.some((j) => j !== i && meet.has(j))) meet.add(i)
    })
  }
  /** The level of the water of `reach` `t` along it at the mean flow, as `waterAt` reads it. */
  const levelOn = (r: (typeof index.pools)[number]["reaches"][number], t: number) =>
    Math.max(
      SEA_LEVEL,
      r.bedA +
        (r.bedB - r.bedA) * t +
        (r.stageA + (r.stageB - r.stageA) * t) * Ops.pow(MEAN, STAGE),
    )
  const faults: Array<string> = []
  let wet = 0,
    over = 0
  for (const pool of index.pools) {
    const own = pool.reaches.filter((r) => rivers.has(r.piece))
    // The plain's part of the polygon: round the rivers' reaches under PLAIN, as far as its width.
    const low = own.filter((r) => Math.min(r.bedA, r.bedB) < PLAIN)
    if (pool.level !== undefined || low.length === 0) continue
    const [x0, y0, x1, y1] = pool.box
    const c0 = Math.floor(x0 / STEP),
      r0 = Math.floor(y0 / STEP),
      cols = Math.ceil(x1 / STEP) - c0 + 1
    fillPolygon(
      pool.rings,
      -STEP / 2,
      -STEP / 2,
      STEP,
      { c0, r0, cols, rows: Math.ceil(y1 / STEP) - r0 + 1 },
      (k) => {
        const x = (c0 + (k % cols)) * STEP,
          y = (r0 + Math.floor(k / cols)) * STEP
        const river = nearestReach(own, x, y),
          base = levelOn(river.reach, river.t)
        if (base >= PLAIN) return
        const here = index.at(x, y, terrainZ(x, y), MEAN)
        if (here === undefined) return
        wet++
        const { reach: r } = nearestReach(pool.reaches, x, y),
          id = WHOLE.water[r.piece]!.id
        const mx = (r.ax + r.bx) / 2,
          my = (r.ay + r.by) / 2
        if (pool.rings.filter((ring) => inRing(mx, my, ring)).length % 2 === 0)
          faults.push(`(${x}, ${y}) holds ${id}'s water from outside its polygon`)
        if (here.level <= base + PERCH) return
        over++
        if (!meet.has(r.piece))
          faults.push(
            `(${x}, ${y}) holds ${id}'s water at ${here.level.toFixed(2)}, the rivers' ${base.toFixed(2)}, and it meets neither`,
          )
      },
    )
  }
  assert.deepEqual(faults, [])
  // 5,173 wet points, 8 of them over the rivers by more than 1 m, at most 2.24: the Calcandola's,
  // 375205186's and 238380857's water where they fall into the Magra's polygon (2026-11-21)
  assert.ok(wet > 5000, `${wet} wet points on the plain, ${over} over the rivers by more than 1 m`)
})

test("walls: water stops neither feet nor wheels; the shore walls ring it, and people and animals keep to them", () => {
  // The middle of every wide river's reach away from the roads and the map's edge: no walk or drive wall within 2 m, a shore wall
  // within its bed, or within 5 m past the nearest ground in no lake or river polygon, whose edge
  // the shore walls ring (the Aulella runs 17–51 m from its polygon's outline from x −8390 to its
  // mouth in the Magra). A river's reach under a bridge on supports is left out: they stand in its water.
  const { minX, minY, maxX, maxY } = MAP.bounds
  const areas = WHOLE.areas.filter((a) => isWaterArea(a.kind))
  const wet = (x: number, y: number) =>
    areas.some((a) => a.rings.filter((r) => inRing(x, y, r)).length % 2 === 1)
  /** How far the nearest ground in no water area lies from (x, y), to the metre, 64 ways round; Infinity past 400 m. */
  const dry = (x: number, y: number) => {
    for (let r = 0; r <= 400; r++)
      for (let t = 0; t < 64; t++)
        if (!wet(x + r * Ops.cos((t * Math.PI) / 32), y + r * Ops.sin((t * Math.PI) / 32))) return r
    return Number.POSITIVE_INFINITY
  }
  const held = [...WHOLE.roads, ...WHOLE.rail].filter((r) => r.supports !== undefined)
  const underBridge = (x: number, y: number) =>
    held.some(({ pts }) => {
      for (let k = 0; k + 3 < pts.length; k += 2)
        if (segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!).d2 < 10 * 10) return true
      return false
    })
  let checked = 0
  for (const w of WHOLE.water.filter((o) => o.w >= 12))
    for (let k = 0; k < w.pts.length / 2; k += 5) {
      const x = w.pts[2 * k]!,
        y = w.pts[2 * k + 1]!
      if (
        Math.min(x - minX, maxX - x, y - minY, maxY - y) < 30 ||
        outlineDistance(x, y) < 30 ||
        WHOLE.roads.some((r) =>
          r.pts.some((v, i) => i % 2 === 0 && Ops.hypot(v - x, r.pts[i + 1]! - y) < 30),
        ) ||
        underBridge(x, y)
      )
        continue
      checked++
      // A wall a body in the water meets (`meets`): one with no level, or one on the water's level.
      // A bridge's parapet stands at its deck's top and stops no swimmer under it: the A15's over the
      // Magra by Caprigliola, at 69.8 m, passes 0.005 m from a vertex of the river at 41.5 m.
      const near = (kind: "walk" | "land" | "drive", r: number) =>
        wallsNear(kind, x - r, y - r, x + r, y + r).some(
          (s) => segmentDistance(s, x, y) < r && meets(s, w.z[k]!),
        )
      assert.ok(!near("walk", 2) && !near("drive", 2), `a wall in the water at ${x}, ${y}`)
      assert.ok(
        near("land", w.bed + 5) || near("land", dry(x, y) + 5),
        `no shore wall by the water at ${x}, ${y}`,
      )
    }
  assert.ok(checked > 20, `${checked} river points checked`)
})
