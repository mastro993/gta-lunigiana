import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { type Dem, loadDtm } from "../../../tools/dtm.ts"
import { pointInRing as inRing } from "../../../tools/geometry.ts"
import { ROAD_PASSES } from "../../../tools/profiles.ts"
import { dtmDir, regionFromArgs } from "../../../tools/region.ts"
import { PERCH } from "../../../tools/water.ts"
import { segmentDistance } from "../../collide.ts"
import { SEA_LEVEL } from "../../water/channel.ts"
import { heightAt, MAP, ROAD_CLASSES, type Road } from "../index.ts"
import { UNDERPASS } from "../kinds.ts"
import { bucketed, segsOf, WHOLE } from "./map-checks.ts"
import { overpassShortfalls } from "./overpass-checks.ts"

const { hypot } = Ops
/** Crossing points of two flat polylines with the parameter along each segment. */
const crossings = (a: ReadonlyArray<number>, b: ReadonlyArray<number>) => {
  const out: Array<{ x: number; y: number; i: number; t: number; j: number; u: number }> = []
  segsOf(a).forEach((p, i) =>
    segsOf(b).forEach((q, j) => {
      const ex = p.bx - p.ax,
        ey = p.by - p.ay,
        fx = q.bx - q.ax,
        fy = q.by - q.ay,
        den = ex * fy - ey * fx
      if (den === 0) return
      const t = ((q.ax - p.ax) * fy - (q.ay - p.ay) * fx) / den,
        u = ((q.ax - p.ax) * ey - (q.ay - p.ay) * ex) / den
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1)
        out.push({ x: p.ax + ex * t, y: p.ay + ey * t, i, t, j, u })
    }),
  )
  return out
}
const zAt = (z: ReadonlyArray<number>, i: number, t: number) => z[i]! + (z[i + 1]! - z[i]!) * t

// Map check (pnpm test:map): the whole map's profiles (the rest of the map's checks are in map.map-test.ts).
test("profiles: class grades (1.5x relaxed at most), deck and underpass clearances, no perched water", () => {
  // 1.5 x each class's grade limit (ROAD_PASSES), plus the 0.1 m the map rounds elevations to over
  // the 8 m measured; the rail's, plus slack where two junction pins conflict.
  const limit: Record<string, number> = {
    ...Object.fromEntries(
      ROAD_PASSES.flatMap((p) => p.classes.map((cls) => [cls, 1.5 * p.grade + 0.1 / 8])),
    ),
    rail: 0.0425,
  }
  for (const cls of ROAD_CLASSES)
    assert.ok(
      limit[cls] !== undefined || cls === "path" || cls === "steps",
      `${cls} has no grade limit`,
    )
  const ends = bucketed(WHOLE.roads, (r) => r.pts, 0.1)
  /** Whether vertex k of `pts` lies on another road: a junction a road profiled before it may pin. */
  const shared = (pts: ReadonlyArray<number>, k: number) => {
    const x = pts[2 * k]!,
      y = pts[2 * k + 1]!
    return ends(x, y).some(
      (q) => q.pts !== pts && segsOf(q.pts).some((sg) => segmentDistance(sg, x, y) < 0.1),
    )
  }
  /** Both ends on another road: a link whose two junctions were set by roads profiled before it. */
  const pinned = (pts: ReadonlyArray<number>) => shared(pts, 0) && shared(pts, pts.length / 2 - 1)
  /** The survey's ground (the uncarved DTM the build starts from), read only for a steep pinned stretch. */
  let dem: Dem | undefined
  const LUNIGIANA = regionFromArgs([])
  /**
   * Whether vertices i…j of `r` (arc lengths `s`) lie in a stretch between two junctions that the fit
   * drew straight (pins it cannot meet within the grade: the line between them), over ground the
   * survey reads climbing steeper than `max` itself: old lanes straight up a village's hillside
   * (Sercognano's Via Vittorio Emanuele at 29 % on the LiDAR, the lane down from Posara at 43 %).
   */
  const steepPinned = (r: Road, s: ReadonlyArray<number>, i: number, j: number, max: number) => {
    let a = i,
      b = j
    while (a > 0 && !shared(r.pts, a)) a--
    while (b + 1 < r.z.length && !shared(r.pts, b)) b++
    if (!shared(r.pts, a) || !shared(r.pts, b)) return false
    const line = (k: number) => r.z[a]! + ((r.z[b]! - r.z[a]!) * (s[k]! - s[a]!)) / (s[b]! - s[a]!)
    for (let k = a; k <= b; k++) if (Math.abs(r.z[k]! - line(k)) >= 0.15) return false
    dem ??= loadDtm(join(import.meta.dirname, "../../../..", dtmDir(LUNIGIANA)), LUNIGIANA)
    const ground = (k: number) => dem!.at(r.pts[2 * k]!, r.pts[2 * k + 1]!)
    return Math.abs(ground(b) - ground(a)) / (s[b]! - s[a]!) > max
  }
  // Sarzana's part's three links drawn straight between two junctions they cannot meet within the
  // grade, over ground the survey reads gentler (issue #20; the user's choice, after three rounds of
  // fixes, to list them as known limits): Via Emiliana 135711072 at 59.1% and 205932313 at 53.5%,
  // each between a junction pinned at the ground and a deck's end whose clearance was fitted later,
  // and the 16 m secondary 1571048638 in a junction's knot at (−22214, −911), 21.1% where the
  // survey climbs 15.6%, the road it leaves (42178953) ending 1.65 m under the ground. Each must
  // still climb past its limit, so a fix drops it from here.
  const steepKnown = new Map<number, boolean>([
    [135711072, false],
    [205932313, false],
    [1571048638, false],
  ])
  const steep: string[] = []
  for (const r of [...WHOLE.roads, ...MAP.rail.map((q) => ({ ...q, cls: "rail" }))]) {
    const max = limit[r.cls]
    if (max === undefined) continue
    const s = [0]
    for (let i = 1; i < r.z.length; i++)
      s.push(
        s[i - 1]! + hypot(r.pts[2 * i]! - r.pts[2 * i - 2]!, r.pts[2 * i + 1]! - r.pts[2 * i - 1]!),
      )
    // A track shortcut between two bends of one quarry road (Carrara side of the Sagro) can only be the straight line between them.
    const straight = r.z.every(
      (z, i) => Math.abs(z - r.z[0]! - ((r.z.at(-1)! - r.z[0]!) * s[i]!) / s.at(-1)!) < 0.15,
    )
    if (r.cls === "track" && straight && pinned(r.pts)) continue
    for (let i = 0; i < r.z.length; i++)
      for (let j = i + 1; j < r.z.length; j++)
        if (s[j]! - s[i]! >= 8) {
          const g = Math.abs(r.z[j]! - r.z[i]!) / (s[j]! - s[i]!)
          const within: boolean =
            g <= max || (r.cls !== "rail" && steepPinned(r as Road, s, i, j, max))
          if (r.cls !== "rail" && steepKnown.has(r.id)) {
            if (!within) steepKnown.set(r.id, true)
          } else if (!within)
            steep.push(
              `${r.cls} ${r.id} grade ${(g * 100).toFixed(1)}% at ${r.pts[2 * i]},${r.pts[2 * i + 1]}`,
            )
          break
        }
  }
  assert.deepEqual(steep, [], `${steep.length} links climb past their class grade`)
  for (const [id, climbs] of steepKnown)
    assert.ok(climbs, `${id} keeps its class grade now: drop it from the known steep links`)
  const decks = [
    ...WHOLE.roads.filter((r) => r.bridge === true),
    ...MAP.rail.filter((r) => r.bridge === true),
  ]
  for (const w of WHOLE.water)
    for (const d of decks)
      for (const c of crossings(w.pts, d.pts)) {
        const gap = zAt(d.z, c.j, c.u) - zAt(w.z, c.i, c.t)
        // The build keeps the clearance by lowering the water under the deck (`capUnderDecks`), but
        // none under the sea's level (`aboveSea`): the 24 decks of the coast's plain over a canal or
        // the Magra's estuary held at 0 m (the Ponte della Colombiera 162856704 at 2.0 m, the
        // Luni plain's bridges at 0.5-2.2 m, 0.65 m the least) stand where the ground does, over the water.
        const held = zAt(w.z, c.i, c.t) <= SEA_LEVEL
        assert.ok(
          held ? gap > 0 : gap >= 2.4,
          `bridge ${d.id} only ${gap.toFixed(1)} m over water ${w.id}`,
        )
      }
  // A road under the rail keeps its maxheight (UNDERPASS untagged) plus 0.6 m: a sign gives a lower
  // clearance under Sarzana's tracks (Via Ghiarettolo's and Via Madonna dei Mari's underpasses at
  // 2 m, Via Caduti del Lavoro's and Via Penten's at 2.9 m: rail-levels.ts).
  for (const rl of MAP.rail)
    for (const rd of WHOLE.roads)
      if (rl.bridge === true || rd.tunnel === true)
        for (const c of crossings(rl.pts, rd.pts)) {
          const gap = zAt(rl.z, c.i, c.t) - zAt(rd.z, c.j, c.u)
          assert.ok(
            gap >= (rd.maxheight ?? UNDERPASS) + 0.6,
            `rail ${rl.id} only ${gap.toFixed(1)} m over road ${rd.id}`,
          )
        }
  // A road under a road bridge keeps its maxheight (4 m untagged) plus a 1.5 m deck (road-levels.ts).
  // The track bridge 99473194 over the A12's two carriageways at (−15376, −4706), a known limit
  // (levels.map-test.ts), must still fall short, so a fix drops it from here.
  const shortfalls = overpassShortfalls(WHOLE.roads),
    shortKnown = (s: string) => s.startsWith("track bridge 99473194 ")
  assert.deepEqual(
    shortfalls.filter((s) => !shortKnown(s)),
    [],
  )
  assert.ok(
    shortfalls.some(shortKnown),
    "99473194 clears the A12 now: drop it from the known shortfalls",
  )
  // A road bridge over the rail clears the ATR 220 (4.185 m over the rail head, 0.12 m over the
  // bed) under its 0.9 m deck, with 0.3 m to spare (rail-levels.ts; the Equi Terme overpass left
  // the roof 0.46 m in the deck). Pontremoli's part's one crossing no rule clears (issue #24; the
  // user's choice, after three rounds of fixes, to list it as a known limit): Via Ai Cappuccini's
  // bridge 285979342 over the rail 54568025 by Pontremoli's station, 5.25 m, a straight 16.9 m deck
  // from the junction the oneways pin on the cutting's bank to its east end at 241.2 m, which the
  // junction-reach limit (the rail and 5.5 m, less the class's grade back to the end) leaves 0.15 m
  // short; over its twin 417607892 it clears (5.58 m). It must still fall short, so a fix drops it.
  const railKnown = new Map([["285979342/54568025", false]])
  for (const rl of MAP.rail)
    for (const rd of WHOLE.roads)
      if (rd.bridge === true && rl.tunnel !== true && rl.bridge !== true)
        for (const c of crossings(rl.pts, rd.pts)) {
          const gap = zAt(rd.z, c.j, c.u) - zAt(rl.z, c.i, c.t),
            pair = `${rd.id}/${rl.id}`
          if (railKnown.has(pair)) {
            if (gap < 5.4) railKnown.set(pair, true)
          } else assert.ok(gap >= 5.4, `road ${rd.id} only ${gap.toFixed(2)} m over rail ${rl.id}`)
        }
  for (const [pair, short] of railKnown)
    assert.ok(short, `${pair} clears now: drop it from the known shortfalls over the rail`)
  const channels = bucketed(
    WHOLE.water.flatMap((o) => segsOf(o.pts).map((s) => ({ ...s, w: o.w }))),
    (s) => [s.ax, s.ay, s.bx, s.by],
    Math.max(...WHOLE.water.map((o) => o.w / 2 + 1)),
  )
  // A lake's water stands over its carved bed, up to 3 m under its level (water-areas.ts): a stream
  // within PERCH of the level of a lake round it is the lake's (dropPerched), as the stream through
  // the pond 560 m east of Soliera, 0.3 m under its level and 2.6 m over its bed.
  const lakes = bucketed(
    WHOLE.areas.filter((a) => a.level !== undefined),
    (a) => a.rings[0]!,
    0,
  )
  const lakeWater = (x: number, y: number, z: number) =>
    lakes(x, y).some(
      (a) => a.rings.filter((r) => inRing(x, y, r)).length % 2 === 1 && z <= a.level! + PERCH,
    )
  for (const w of WHOLE.water)
    for (let i = 0; i < w.z.length; i++) {
      const x = w.pts[2 * i]!,
        y = w.pts[2 * i + 1]!
      const joins = channels(x, y).some((s) => s.w > w.w && segmentDistance(s, x, y) < s.w / 2 + 1)
      if (!joins && !lakeWater(x, y, w.z[i]!))
        assert.ok(
          w.z[i]! - heightAt(x, y) <= 2.5,
          `water ${w.id} perched ${(w.z[i]! - heightAt(x, y)).toFixed(1)} m at ${x},${y}`,
        )
    }
})
