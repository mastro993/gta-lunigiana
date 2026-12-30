// Issue #12's checks of Regione Liguria's sources, on Sarzana's town in the Sarzana part's inputs
// (issue #20, `sarzana` in region.ts): its window x −14400…−12800 by y −8000…−3600 (TOWN), from the
// Magra plain's quarries through the old town to the hills below Sarzanello, over the raw inputs
// and the terrain tiles alone, not the built map: the NC5 read through adapter (c) (`readNc5`) gives
// one building per polygon of the files whose centroid lies in the window, by its id, and stands on
// the terrain fetch-rt's chain wrote from the LiDAR and Liguria's DTM ed. 2023 (`loadDtm`), at least
// 90% of its buildings 1.5–45 m over their ground, the cathedral a church. `fetch-lig sarzana` wrote
// data/raw/lig/sarzana, `fetch-rt sarzana` the tiles' terrain in data/raw/rt/dtm, and `pnpm
// fetch-raw` restores both. A map test: it walks every building in the window.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { type TestContext, test } from "node:test"
import { gunzipSync } from "node:zlib"

import { latLonToGaussBoaga } from "../crs.ts"
import { local } from "../ctr.ts"
import { loadDtm } from "../dtm.ts"
import { centroid, flatRing, fromLocal, type P, pointInRing, toLocal } from "../geometry.ts"
import { dtmTiles, NC5_LAYERS, type Nc5LayerFile } from "../liguria.ts"
import { readNc5, referenceOf } from "../nc5.ts"
import { dtmDir, inRects, ligDir, PARTS, type Rect, regionFromArgs, tilesOf } from "../region.ts"
import { localOf, SOURCES, surveyId } from "../survey-ids.ts"
import { geoTiffRaster, ligRaster, MAX_SWEEPS, sample, unround } from "../terrain-sources.ts"
import { readUcs } from "../ucs.ts"

const ROOT = join(import.meta.dirname, "../../..")
const REGION = regionFromArgs(["--region", "lunigiana"])
const PART = PARTS.find((p) => p.key === "sarzana")!
/** Sarzana's town: the window the checks read, which was the test region `sarzana-town` until the part. */
const TOWN: Rect = [-14400, -8000, -12800, -3600]
const RECTS = [TOWN]
const NC5 = join(ROOT, ligDir(PART), "nc5")
/** The NC5's buildings, clipped to the town. */
const BUILDINGS = readNc5([NC5], TOWN).buildings
if (BUILDINGS.length === 0)
  throw new Error(`no NC5 buildings under ${relative(ROOT, NC5)}: pnpm fetch-raw restores them`)
/** The terrain of the town's tiles alone (`loadDtm` draws the edge on past them). */
const DEM = loadDtm(join(ROOT, dtmDir(REGION)), { ...REGION, tiles: tilesOf(RECTS) })

/** A layer's file as fetch-lig wrote it. */
const layerFile = (layer: string) =>
  JSON.parse(gunzipSync(readFileSync(join(NC5, `${layer}.json.gz`))).toString()) as Nc5LayerFile

/** Asserts that `hit` of `all` is at least the share `min`, and prints it. */
const atLeast = (t: TestContext, what: string, hit: number, all: number, min: number): void => {
  t.diagnostic(`${what}: ${hit} of ${all}, ${((100 * hit) / all).toFixed(1)}%`)
  assert.ok(all > 0 && hit >= min * all, `${what}: ${hit} of ${all}, under ${100 * min}%`)
}

/** Where the local ids of an NC5 building's layer start (nc5.ts): 0, the minor buildings' 1e9, the structures' 2e9. */
const baseOf = (id: number) => Math.floor((-id % 2 ** 32) / 1e9) * 1e9

/** The whole plane: the outlines unclipped, for their centroids. */
const PLANE: Rect = [-Infinity, -Infinity, Infinity, Infinity]

test("the reader gives every NC5 building, minor building and structure it reads in the window as one building, by its id", (t) => {
  const unclipped = readNc5([NC5], PLANE).buildings
  for (const [layer, base] of [
    [NC5_LAYERS.buildings, 0],
    [NC5_LAYERS.minor, 1e9],
    [NC5_LAYERS.structures, 2e9],
  ] as const) {
    const file = layerFile(layer)
    // fetch-lig checked the pages against the server's count; the file keeps every feature.
    assert.equal(file.features.length, file.numberMatched, layer)
    // Each polygon of a feature whose outline's centroid lies in the window (the build keeps a
    // building by its centroid, play-area.ts), but a sliver under 0.5 m², which every survey's
    // reader drops (`flatRing`).
    let slivers = 0
    const expected = file.features.flatMap(({ properties, polygons }) => {
      // Of the structures, the greenhouses, silos and transformer cabins above ground.
      if (
        layer === NC5_LAYERS.structures &&
        !(
          properties.mn_ind_so === "01" &&
          ["13", "0703", "01"].includes(String(properties.mn_ind_ty))
        )
      )
        return []
      const { section, serial } = referenceOf(String(properties.classref))
      return polygons.flatMap((rings, k) => {
        const outer: Array<P> = []
        for (let i = 0; i + 2 < rings[0]!.length; i += 3)
          outer.push(local([rings[0]![i]!, rings[0]![i + 1]!]))
        const ring = flatRing(outer, true)
        if (ring === undefined) slivers++
        return ring !== undefined && inRects(RECTS, ...centroid(ring))
          ? [surveyId("nc5", section, base + localOf(serial, k))]
          : []
      })
    })
    const built = unclipped
      .filter((b) => baseOf(b.id) === base && inRects(RECTS, ...centroid(b.outer)))
      .map((b) => b.id)
    t.diagnostic(`${layer}: ${expected.length} in the window, ${slivers} slivers in the file`)
    assert.deepEqual(
      built.sort((a, b) => a - b),
      expected.sort((a, b) => a - b),
      layer,
    )
    assert.ok(expected.length > 0, `${layer}: none in the window`)
    assert.equal(new Set(built).size, built.length, `${layer}: an id twice`)
  }
})

test("at least 90% of the NC5's buildings in the town stand 1.5–45 m over their lowest ground", (t) => {
  // The eave over the lowest ground at the outline, as the build measures it (assemble-map.ts),
  // on the terrain the chain wrote.
  const rise = (b: (typeof BUILDINGS)[number]) => {
    let z0 = Infinity
    for (let i = 0; i < b.outer.length; i += 2)
      z0 = Math.min(z0, DEM.at(b.outer[i]!, b.outer[i + 1]!))
    return b.eave! - z0
  }
  const plausible = (b: (typeof BUILDINGS)[number]) => {
    const r = rise(b)
    return r >= 1.5 && r <= 45
  }
  const buildings = BUILDINGS.filter((b) => baseOf(b.id) === 0 && b.eave !== undefined)
  atLeast(
    t,
    "buildings 1.5–45 m over their ground",
    buildings.filter(plausible).length,
    buildings.length,
    0.9,
  )
  // A shed's eave stands about a metre over Liguria's DTM (docs/map.md): most take their default 2.5 m.
  const sheds = BUILDINGS.filter((b) => baseOf(b.id) === 1e9)
  t.diagnostic(
    `minor buildings 1.5–45 m over their ground: ${sheds.filter(plausible).length} of ${sheds.length}`,
  )
})

test("Sarzana's cathedral is a church, its station a station, and every id in the NC5's slot", (t) => {
  // OSM's relation 14443127, the Basilica Cattedrale di Santa Maria Assunta, at its Nominatim point;
  // the station's passenger building, between its forecourt and its platforms.
  for (const [what, [x, y], claim] of [
    ["the cathedral's nave", toLocal(44.1121353, 9.9623806), "worship"],
    ["the station", [-13564, -5850], "station"],
  ] as const)
    assert.deepEqual(
      BUILDINGS.filter((b) => pointInRing(x, y, b.outer)).map((b) => b.claim),
      [claim],
      what,
    )
  const claims = new Map<string, number>()
  const slot = SOURCES.nc5 * 2 ** 16
  for (const b of BUILDINGS) {
    const section = Math.floor(-b.id / 2 ** 32) - slot
    assert.ok(
      Number.isSafeInteger(b.id) && section >= 0 && section < 2 ** 16,
      `id ${b.id} is not in the NC5's slot`,
    )
    claims.set(b.claim, (claims.get(b.claim) ?? 0) + 1)
  }
  t.diagnostic(
    [...claims]
      .sort((a, b) => b[1] - a[1])
      .map(([claim, n]) => `${claim} ${n}`)
      .join(", "),
  )
})

test("the land use's kept classes in the town: the Magra plain's basins and quarries, the hills' woods, olive groves and vineyards", () => {
  const areas = readUcs([join(ROOT, ligDir(PART), "uds.json.gz")], TOWN)
  const count = (kind: string) => areas.filter((a) => a.kind === kind).length
  // Fetched with the woods' (#14) and the groves' and vineyards' (#15) classes kept, which the
  // test region's file of 2026-11-03 predated (it held the lakes and quarries alone).
  assert.deepEqual(
    ["lake", "quarry", "forest", "mixed", "olive", "vineyard"].map(count),
    [8, 2, 29, 3, 16, 9],
  )
  assert.equal(areas.length, 67)
  // The basins and quarries on the plain south of the old town.
  for (const a of areas)
    if (a.kind === "lake" || a.kind === "quarry")
      assert.ok(centroid(a.rings[0]!)[1] < -6800, `${a.kind} at ${centroid(a.rings[0]!)}`)
})

test("away from the LiDAR the terrain is Liguria's DTM itself: its bend onto the LiDAR fades", async () => {
  const dir = join(ROOT, ligDir(PART), "dtm")
  const crops = dtmTiles(RECTS).map(({ i, j }) => readFileSync(join(dir, `${i}_${j}.tif`)))
  const { raster } = (await ligRaster(crops))!
  // South of y −6000, away from the LiDAR on the hills at the town's north-east corner.
  const off: Array<number> = []
  for (let y = -8000; y <= -6000; y += 50)
    for (let x = -14400; x <= -12800; x += 50) {
      const [e, n] = latLonToGaussBoaga(...fromLocal(x, y))
      const v = DEM.at(x, y) - sample(raster, e, n)
      if (DEM.source!(x, y) === "lig" && !Number.isNaN(v)) off.push(Math.abs(v))
    }
  off.sort((a, b) => a - b)
  const median = off[Math.floor(off.length / 2)]!
  assert.ok(off.length > 1000 && median < 0.1, `${median.toFixed(2)} m off at the median`)
})

test("unround settles on Liguria's crops, raised 1,500 m too, where 32 bits never did", async () => {
  const crop = await geoTiffRaster(readFileSync(join(ROOT, ligDir(PART), "dtm", "-7_-3.tif")), 3003)
  for (const lift of [0, 1500]) {
    const { sweeps } = unround({ ...crop, z: crop.z.map((v) => v + lift) })
    assert.ok(sweeps < MAX_SWEEPS, `${sweeps} sweeps ${lift} m up`)
  }
})
