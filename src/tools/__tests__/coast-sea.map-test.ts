// Issue #13's checks of the sea on the shipped map's coast (part 5, `coast`: the nine tiles of
// `COAST`, coast-map.ts) as built: the sea's floor under 0 m and on Regione Liguria's survey, the
// beaches over it, the Magra and every stream meeting it at 0 m, and the catchments draining into
// it, read through the game's own lookups. They were the coast test region's until it
// retired with part 5 (#21), and read the same coast, whole, from the built Lunigiana map.
// The survey's isobaths are fetch-lig's (data/raw/lig/coast), which `pnpm fetch-raw` restores.
import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { join, relative } from "node:path"
import { test } from "node:test"

import { MEAN, SPATE } from "../../sim/__tests__/flows.ts"
import { coverName } from "../../sim/map/cover.ts"
import { terrainZ } from "../../sim/map/ground.ts"
import { heightAt } from "../../sim/map/index.ts"
import { reachOf } from "../../sim/map/kinds.ts"
import { waterAt } from "../../sim/water/rivers.ts"
import { BLEND, coreHalf } from "../grid-claims.ts"
import { ligDir, PARTS } from "../region.ts"
import { segIndex } from "../spatial-index.ts"
import { inAreas } from "../water-areas.ts"
import { coastWindow, intoSea, pastEnd } from "./coast-map.ts"
import { checkSeaUnderZero, coastline, distanceTo, floorErrors, seaNodes } from "./sea-checks.ts"

/** The coast's tiles, joined. */
const WHOLE = coastWindow()

const ROOT = join(import.meta.dirname, "../../..")
const ISOBATHS = join(ROOT, ligDir(PARTS.find((part) => part.key === "coast")!), "isobaths.json.gz")

test("the sea: every node of its areas stands under 0 m, but at the coastline (no cut along a tile's side or the map's bounds), where the beach face rounds to 0 m, and where a breakwater, a groyne or a pier's area raises it to its top (the islets are holes in it)", () => {
  const { nodes, atCoast, tops } = checkSeaUnderZero(WHOLE)
  // 695,905 sea nodes, 281 at the coastline, 333 raised (measured 2026-12-09: the sea of the nine
  // tiles is the retired test region's to the node, as measured on 2026-11-17)
  assert.ok(nodes > 600_000, `${nodes} sea nodes`)
  assert.ok(tops > 300 && atCoast <= 300, `${tops} raised, ${atCoast} at the coastline`)
})

test("the sea's floor: at every vertex of the survey's isobaths in the sea the ground stands at its depth, the median within 2 cm and 95 % or more within 0.25 m", () => {
  if (!existsSync(ISOBATHS))
    throw new Error(`no isobaths at ${relative(ROOT, ISOBATHS)}: pnpm fetch-raw restores them`)
  const errors = floorErrors(WHOLE, heightAt, [ISOBATHS])
  const median = errors[errors.length >> 1]!,
    within = errors.filter((e) => Math.abs(e) <= 0.25).length / errors.length
  // 16,234 vertices (the tiles hold more of the survey's sea than the test region did): median 0.00
  // m, 97.4 % within 0.25 m, p1 −0.31 and p99 +0.27, the extremes −1.45 and +1.18 (measured 2026-12-09)
  assert.ok(errors.length > 15_000, `${errors.length} vertices`)
  assert.ok(Math.abs(median) <= 0.02, `the median vertex stands ${median.toFixed(3)} m off`)
  assert.ok(within >= 0.95, `${(100 * within).toFixed(1)} % within 0.25 m`)
})

/** The ground the claims of the roads shape, m: a road's core and the blend back to the terrain (grid-claims.ts). */
const claims = segIndex<null>()
for (const { pts, w } of WHOLE.roads)
  claims.addLine(pts, coreHalf(w, WHOLE.heightmap.cell) + BLEND, null)
/** A stream's carved bed and its banks: its bed's reach and a cell past it, m. */
const banks = segIndex<null>()
for (const w of WHOLE.water) banks.addLine(w.pts, reachOf(w) + WHOLE.heightmap.cell, null)

/**
 * Why the beach cell (i, j), its centre (x, y) at z m on the drawn mesh, may stand outside 0–3 m:
 * "shore" where the beach face dips into the sea (a sea node of `sea` among its corners), "bed"
 * where a stream's bed crosses it (the game finds the stream's water there, or the cell lies
 * within a cell of the bed's reach, where the carving shapes the banks), "road" where a road's
 * claim reaches one of its corners (the ground there is the road's, fitted to the terrain the
 * sources read before the beach's was held to 0–3 m), else undefined.
 */
const excuse = (sea: Uint8Array, i: number, j: number, x: number, y: number, z: number) => {
  const { cell, cols, x0, y0 } = WHOLE.heightmap
  if ([0, 1, cols, cols + 1].some((d) => sea[j * cols + i + d] === 1)) return "shore"
  if (waterAt(x, y, z, MEAN) !== undefined || banks.covers(x, y)) return "bed"
  return [0, 1].some((dj) =>
    [0, 1].some((di) => claims.covers(x0 + (i + di) * cell, y0 + (j + dj) * cell)),
  )
    ? "road"
    : undefined
}

test("sand beaches: every sand cell stands 0–3 m over the sea at its centre, but where the beach face dips into the sea (a sea node among its corners) or a stream's bed crosses it (the game finds the stream's water there)", () => {
  const { cell, cols, rows, x0, y0 } = WHOLE.heightmap
  const sea = seaNodes(WHOLE),
    // The sand's cover byte.
    value = Array.from({ length: 256 }, (_, v) => v).find((v) => coverName(v) === "sand")
  let cells = 0,
    shore = 0,
    beds = 0,
    roads = 0
  for (let j = 0; j + 1 < rows; j++)
    for (let i = 0; i + 1 < cols; i++) {
      if (WHOLE.cover[j * (cols - 1) + i] !== value) continue
      cells++
      const x = x0 + (i + 0.5) * cell,
        y = y0 + (j + 0.5) * cell,
        z = terrainZ(x, y)
      if (z >= 0 && z <= 3) continue
      const why = excuse(sea, i, j, x, y, z)
      if (why === undefined) assert.fail(`the sand cell at ${x}, ${y} stands at ${z.toFixed(2)} m`)
      if (why === "shore") shore++
      else if (why === "bed") beds++
      else roads++
    }
  // 12,377 sand cells (16,581 on the retired test region, whose box held the beaches of Marinella
  // and Luni Mare alone), none dipping into the sea (the beach face rule lifts them: 277 stood under
  // 0 m and 209 over 3 m on the sources' ground), 2 in a stream's bed and 25 by a road's claim
  // (measured 2026-12-09)
  assert.ok(cells > 10_000, `${cells} sand cells`)
  assert.ok(
    shore + beds + roads < cells / 100,
    `${shore} cells at the sea, ${beds} in a bed and ${roads} by a road`,
  )
})

/**
 * Within this of the coastline, m, a pebble beach's cells stand 0–3 m as sand's do: the cells at
 * the waterline. Further in they stand on Liguria's DTM, which ramps from the coastline's 0 m up to
 * the cliffs' contours (docs/map.md's Known data limitations).
 */
const PEBBLE_FACE = 2

test("pebble beaches (the pebble areas meeting the sea): every cell stands 0 m or more over the sea at its centre and, within 2 m of the coastline, 3 m or less, with sand's exceptions; further in, where Liguria's DTM ramps up to the cliffs, at most 7 % of them stand over 3 m and none over 9 m", () => {
  const { cell, cols, rows, x0, y0 } = WHOLE.heightmap
  const sea = seaNodes(WHOLE),
    coast = coastline(WHOLE)
  // A pebble area meets the sea where a vertex of its rings lies within two cells of the coastline:
  // the coves under Montemarcello and Punta Bianca and Bocca di Magra's beach.
  const meets = (r: ReadonlyArray<number>) =>
      r.some((_, k) => k % 2 === 0 && distanceTo(coast, r[k]!, r[k + 1]!) <= 2 * cell),
    beaches = WHOLE.areas.filter((a) => a.kind === "pebble" && a.rings.some(meets)),
    inBeach = inAreas(beaches, () => true)
  let cells = 0,
    shore = 0,
    beds = 0,
    roads = 0,
    inland = 0,
    high = 0,
    top = 0
  for (let j = 0; j + 1 < rows; j++)
    for (let i = 0; i + 1 < cols; i++) {
      const x = x0 + (i + 0.5) * cell,
        y = y0 + (j + 0.5) * cell
      if (!inBeach(x, y)) continue
      cells++
      const z = terrainZ(x, y),
        face = distanceTo(coast, x, y) < PEBBLE_FACE
      if (!face) inland++
      if (!face && z > 3) {
        high++
        top = Math.max(top, z)
        continue
      }
      if (z >= 0 && z <= 3) continue
      const why = excuse(sea, i, j, x, y, z)
      if (why === undefined)
        assert.fail(`the pebble beach's cell at ${x}, ${y} stands at ${z.toFixed(2)} m`)
      if (why === "shore") shore++
      else if (why === "bed") beds++
      else roads++
    }
  // 8 areas, 5,310 cells (counted once where two overlap), 242 within 2 m of the coastline; of the
  // 5,068 further in 320 stand over 3 m (6.3 %), the highest 8.70 m 35–40 m from the sea under
  // Montemarcello; 243 dip into the sea and 22 lie in a bed (measured 2026-12-09)
  assert.ok(beaches.length >= 8 && cells > 4000, `${beaches.length} areas, ${cells} cells`)
  assert.ok(high <= 0.07 * inland, `${high} of ${inland} cells over 3 m`)
  assert.ok(top <= 9, `a pebble beach's cell at ${top.toFixed(2)} m`)
  assert.ok(
    shore + beds + roads < cells / 10,
    `${shore} cells at the sea, ${beds} in a bed and ${roads} by a road`,
  )
})

test("the Magra meets the sea at 0 m: its line ends at 0 m at its mouth, where the sea holds its water at 0 m at the mean flow and never lets it under in a spate, the sea past it at 0 m; no water of the coast stands under 0 m, and each piece ending in the sea ends at 0 m", () => {
  const ending = intoSea(WHOLE),
    magra = ending.filter((w) => w.name === "Fiume Magra")
  assert.equal(magra.length, 1, "the Magra's mouth")
  const { pts, z } = magra[0]!,
    mouth = { x: pts.at(-2)!, y: pts.at(-1)! }
  assert.equal(z.at(-1), 0, "its line's last vertex")
  // Under the deepest floor, so the level is the water's wherever it stands.
  assert.equal(waterAt(mouth.x, mouth.y, -100, MEAN)?.level, 0, "at the mean flow")
  // With the 6 km² of its basin the map holds (the rest past the map: #21), a spate's stage stays
  // under the sea's level and the sea holds it at 0 m too.
  assert.ok(waterAt(mouth.x, mouth.y, -100, SPATE)!.level >= 0, "in a spate")
  const sea = pastEnd(pts, 20)
  for (const q of [MEAN, SPATE]) assert.equal(waterAt(sea.x, sea.y, -100, q)?.level, 0, "the sea")
  // Every water piece: its surface at every vertex, and the level waterAt answers there.
  for (const w of WHOLE.water)
    w.z.forEach((h, k) => {
      assert.ok(h >= 0, `water ${w.id}'s vertex ${k} at ${h} m`)
      for (const q of [0, MEAN, SPATE]) {
        const level = waterAt(w.pts[2 * k]!, w.pts[2 * k + 1]!, -100, q)?.level
        assert.ok(level === undefined || level >= 0, `water ${w.id}'s vertex ${k}: ${level} m`)
      }
    })
  for (const w of ending)
    assert.equal(w.z.at(-1), 0, `water ${w.id} ends in the sea at ${w.z.at(-1)} m`)
  // the Magra, the Parmignola, the Fossa Maestra, a stream across Marinella's beach and two of
  // Montemarcello's
  assert.equal(ending.length, 6, "pieces ending in the sea")
})

test("catchments: the sea drains the land, the Magra reaching it with the 1,691 km² of its basin (the Autorità di bacino's 1,698.5) and the Parmignola with 24.9; every water's area grows downstream", () => {
  const water = WHOLE.water
  for (const w of water)
    w.area.forEach((a, k) =>
      assert.ok(k === 0 || a >= w.area[k - 1]!, `water ${w.id} shrinks at ${k}`),
    )
  const leaves = (name: string) =>
    Math.max(...water.filter((w) => w.name === name).map((w) => w.area.at(-1)!))
  // As measured on the shipped coast (2026-12-09); the 6.06 km² the retired test region's
  // ground gave the Magra are its 1,700 now, the Parmignola's 1.0 its 24.9 (the Carrara wedge's
  // catchments reach the sea there).
  const magra = leaves("Fiume Magra"),
    parmignola = leaves("Torrente Parmignola")
  assert.ok(Math.abs(magra - 1691.2) <= 5, `the Magra reaches the sea with ${magra} km²`)
  assert.ok(Math.abs(parmignola - 24.9) <= 0.5, `the Parmignola with ${parmignola} km²`)
})

// Water stream's (issue #21): two Luni plain canals gain their catchment at the last vertex, not
// along their course: the Fosso Acque Medie 0.02 km² to 1.63 and the Fosso degli Stagni 0 to 1.89.
test("catchments: no water's area jumps at its mouth", () => {
  for (const w of WHOLE.water) {
    const [before, mouth] = w.area.slice(-2)
    if (before !== undefined)
      assert.ok(
        mouth! <= 1.5 * before + 1,
        `water ${w.id} (${w.name}): ${before} km² jumps to ${mouth} at its mouth`,
      )
  }
})
