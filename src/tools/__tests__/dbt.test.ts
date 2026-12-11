// Adapter (c) on a fixture cut from Pontremoli's DBT 1:2000 (DBT2K_045014_PONTREMOLI_2010_2010.7z,
// its shp_dbt layers): records kept with `subsetShp` (shp.ts) by their index in the layer's file,
// in file order (so a record's index here is its place among those kept), gzipped at level 9
// (scratch script, not kept), as fixtures/dbt2k/045014_<layer>:
// - un_vol (020101): #1815 hut (edi_min_ty 01), #1816 garage (07), #1976 house, #2156 loggia (17),
//   #2229 station (edifc_uso 060301), #2238 rural (edifc_ty 09), #2668 tower (edi_min_ty 05), #2732
//   shed (edifc_ty 08), #3472 church (11), #3496 under construction (edifc_stat 01), #4700 disused
//   (02), #6925 bell tower (07), #7012 a courtyard, #7127 chapel (edi_min_ty 18), #7582 por 08,
//   #11079 un_vol_av 1.06 m, #11311 por 03, #11404 por 04;
// - mn_ind (020201): #28 transformer cabin (01), #58 tank (0702), #63 greenhouse (13), #77 silo (0703);
// - ar_str (010104): #22 (no carriageway), #362 "VIA BELMESSERI", #411 "VICOLO SANTA CRISTINA" (no
//   carriageway), #522 (a paved and a dirt carriageway), #548 (a dirt one), #650 "LOCALITÀ GUINADI"
//   (no carriageway); ac_vei (010101): the 4 carriageways of those roads (by ar_str_id) and #1990,
//   the A15's in a tunnel (ac_vei_sed 06); ar_vms (010105): #15, #230; zona_r (000201): #10, its
//   zona_r_dt (the survey firms) blanked.
import assert from "node:assert/strict"
import { copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"

import { DBT_RESIDUAL, gaussBoagaToLatLon } from "../crs.ts"
import { ctrRecords } from "../ctr.ts"
import { kindOf, readDbt, serialOf } from "../dbt.ts"
import { centroid, type P, r1, ringBox, signedArea, toLocal } from "../geometry.ts"
import { partOf, type Rect } from "../region.ts"
import { shapefile } from "./shapefile.ts"

const DIR = fileURLToPath(new URL("fixtures/dbt2k", import.meta.url))
/** A box round every fixture record. */
const ANYWHERE: Rect = [-1e5, -1e5, 1e5, 1e5]
/** A flat ring's vertices. */
const vertices = (ring: ReadonlyArray<number>): Array<P> =>
  Array.from({ length: ring.length / 2 }, (_, i) => [ring[2 * i]!, ring[2 * i + 1]!])

test("kindOf: the building's state, type and use or the minor building's type, the first rule that holds", () => {
  const building = (a: Readonly<Record<string, string>>) =>
    kindOf({ edifc_ty: "01", edifc_uso: "01", edifc_stat: "03", edi_min_ty: "-", ...a })
  const minor = (ty: string) =>
    kindOf({ edifc_ty: "-", edifc_uso: "-", edifc_stat: "-", edi_min_ty: ty })
  assert.equal(building({ edifc_stat: "01", edifc_ty: "11" }), "0204") // under construction first
  assert.equal(building({ edifc_stat: "02", edifc_uso: "-900091" }), "0205")
  assert.equal(minor("06"), "0205") // archaeological
  for (const ty of ["06", "11", "22"]) assert.equal(building({ edifc_ty: ty }), "0203", ty)
  // A bell tower is a tower though it is a place of worship (uso 05), as all 44 of Pontremoli's are.
  assert.equal(building({ edifc_ty: "07", edifc_uso: "05" }), "0217")
  assert.equal(building({ edifc_ty: "01", edifc_uso: "05" }), "0203") // an oratory
  assert.equal(minor("18"), "0203") // chapel
  assert.equal(building({ edifc_ty: "07" }), "0217")
  assert.equal(minor("05"), "0217") // tower or gate
  // 0603, rail services, is the NC5's for a station's other buildings (nc5.ts).
  for (const uso of ["0603", "060301", "060304"])
    assert.equal(building({ edifc_uso: uso }), "0211", uso)
  assert.equal(building({ edifc_uso: "080206" }), "0212")
  const industrial: ReadonlyArray<Record<string, string>> = [
    { edifc_ty: "08" },
    { edifc_uso: "0804" },
    { edifc_uso: "060302" }, // rail depot
  ]
  for (const a of industrial) assert.equal(building(a), "0202", JSON.stringify(a))
  const rural: ReadonlyArray<Record<string, string>> = [
    { edifc_ty: "09" },
    { edifc_uso: "0902" }, // cowshed
    { edifc_uso: "0903" }, // hayloft
    { edifc_ty: "95", edifc_uso: "09" }, // the NC5's farm building: "altro", agricultural use
  ]
  for (const a of rural) assert.equal(building(a), "0216", JSON.stringify(a))
  assert.equal(minor("07"), "0244")
  for (const ty of ["14", "17"]) assert.equal(minor(ty), undefined, ty) // open at the sides
  for (const ty of ["01", "04", "13", "-900095"]) assert.equal(minor(ty), "0207", ty)
  for (const ty of ["01", "03", "10"]) assert.equal(building({ edifc_ty: ty }), "0201", ty)
  assert.equal(kindOf({}), "0201")
})

test("readDbt reads the units standing on the ground and the industrial artefacts: kind, eave, height, courtyards, ids by comune", () => {
  const { buildings } = readDbt(DIR, ANYWHERE)
  // [local id, kind, style, eave = un_vol_qe or mn_ind_qe, h = un_vol_av in 1.5–45 m, courtyards]:
  // the local id is RT's serial (the last 8 digits of un_vol_id, or suolo_id for an artefact, from
  // 1e9), so it holds however a part's box cuts the layer.
  // Dropped: un_vol 3 (a loggia), 14 (por 08), 16 (por 03), 17 (por 04); mn_ind 1 (a tank).
  assert.deepEqual(
    buildings.map((b) => [-(b.id | 0), b.kind, b.style, b.eave, b.h, b.holes?.length ?? 0]),
    [
      [1757932, "shed", undefined, 241.74, 1.71, 0],
      [1757933, "garage", undefined, 258.72, 2.83, 0],
      [1762804, "house", undefined, 261.89, 7.65, 0],
      [1757976, "train_station", "station", 247.02, 13.88, 0],
      [1757985, "barn", undefined, 247.89, 2.52, 0],
      [1758183, "tower", "tower", 282.67, 4.7, 0],
      [1758207, "industrial", "industrial", 251.38, 3.66, 0],
      [1758663, "church", "church", 251.86, 6.98, 0],
      [1758687, "construction", undefined, 240.96, 3.93, 0],
      [1759436, "ruins", "ruin", 253.5, 1.95, 0],
      [1761715, "tower", "tower", 258.52, 23.89, 0], // the bell tower
      [1761803, "house", undefined, 250.35, 17.75, 1],
      [1761920, "church", "church", 268.04, 3.04, 0], // the chapel
      [1768556, "shed", undefined, 869.07, 2.5, 0], // 1.06 m over its foot: the code's height
      [1_000_016_273, "substation", "industrial", 260.03, 4, 0],
      [1_000_016_313, "greenhouse", "industrial", 240.03, 3, 0],
      [1_000_016_327, "silo", "industrial", 204.22, 8, 0],
    ],
  )
  const [unit] = ctrRecords(DIR, "un_vol", "utf8")
  assert.equal(unit!.rec.attrs.un_vol_id, "RT0201010201757932")
  assert.equal(serialOf("RT0201010201757932", "020101"), 1757932)
  assert.throws(() => serialOf("RT0202010200016273", "020101"), /not a DBT 020101 id/)
  assert.throws(() => serialOf(undefined, "020101"), /not a DBT 020101 id/)
  // Source 2, comune 045014: 45 · 512 + 14.
  for (const b of buildings) assert.equal(b.id - (b.id | 0), -(2 ** 32) * (2 * 2 ** 16 + 23054))
  // Pontremoli lies outside lucido's rectangle (the default terrain box, the box round every part,
  // reached it with Bagnone's part: x −20085, y 23360).
  assert.deepEqual(readDbt(DIR, partOf("lucido").rects[0]), {
    buildings: [],
    roadAreas: [],
    mapped: [],
  })
})

test("readDbt reads the road surfaces from the carriageways, the road areas with none and the dirt tracks, and the zones", () => {
  const dbt = readDbt(DIR, ANYWHERE)
  // [name, paved, outer ring's m²]: each carriageway (ac_vei) paved unless ac_vei_fon is 02, named
  // from its own copy of ar_str_uff, and none in a tunnel (sed 06, the A15's 4,257 m²); then each
  // road area (ar_str) whose road has no carriageway, paved; then the dirt tracks. A road area with
  // carriageways is left out: it holds the sidewalks too (RT's catalogue v21).
  assert.deepEqual(
    dbt.roadAreas.map((a) => [a.name, a.paved, r1(Math.abs(signedArea(vertices(a.rings[0]!))))]),
    [
      [undefined, false, 63.2], // "STRADA SENZA NOME", dirt
      ["Via Belmesseri", true, 265.4], // its road area, with the sidewalks, is 406.9 m²
      [undefined, false, 407.8], // a road's dirt carriageway
      [undefined, true, 22.6], // and its paved one
      [undefined, true, 39], // no carriageway
      ["Vicolo Santa Cristina", true, 320.1], // no carriageway
      [undefined, true, 145.3], // "LOCALITÀ GUINADI": a place, not a street name
      [undefined, false, 34.5], // ar_vms
      [undefined, false, 10.8],
    ],
  )
  assert.equal(dbt.mapped.length, 1)
})

test("readDbt reads the tables as UTF-8: an accented street name", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "dbt-"))
  t.after(() => rmSync(dir, { recursive: true }))
  const [e, n] = [1569322, 4912383]
  const ring = [
    [e, n, 0],
    [e, n + 10, 0],
    [e + 10, n + 10, 0],
    [e + 10, n, 0],
    [e, n, 0],
  ] as const
  // The helper writes latin-1: these are the UTF-8 bytes of "À" (c3 80), which latin-1 reads as "Ã\u0080".
  const uff = Buffer.from("VIA DELLA LIBERTÀ", "utf8").toString("latin1")
  const { shp, dbf } = shapefile(15, [
    {
      parts: [ring],
      attrs: { ac_vei_fon: "01", ac_vei_sed: "01", ar_str_id: "1", ar_str_uff: uff },
    },
  ])
  writeFileSync(join(dir, "045014_ac_vei.shp.gz"), gzipSync(shp))
  writeFileSync(join(dir, "045014_ac_vei.dbf.gz"), gzipSync(dbf))
  assert.deepEqual(
    readDbt(dir, ANYWHERE).roadAreas.map((a) => a.name),
    ["Via della Libertà"],
  )
})

test("readDbt places the DBT's EPSG:3003 vertices with the DBT's residual", () => {
  // The greenhouse's first vertex, as the file holds it.
  const [e, n] = [1569322.28, 4912383.28]
  assert.deepEqual(ctrRecords(DIR, "mn_ind", "utf8")[2]!.rec.parts[0]![0], [e, n])
  const at = (residual?: typeof DBT_RESIDUAL) =>
    toLocal(...gaussBoagaToLatLon(e, n, residual)).map(r1)
  assert.deepEqual(at(DBT_RESIDUAL), [-20829.3, 22167.6])
  assert.deepEqual(at(), [-20829.8, 22167.8]) // the LiDAR's residual: 0.5 m off
  const greenhouse = readDbt(DIR, ANYWHERE).buildings.find((b) => b.kind === "greenhouse")!
  assert.ok(vertices(greenhouse.outer).some(([x, y]) => x === -20829.3 && y === 22167.6))
})

// Regression: Minucciano's and Giuncugnano's DBT of 2011, one survey, both hold the 982 units of the
// land between them, and the map drew 528 buildings twice, under each comune's ids.
test("readDbt reads a record two comuni's archives both hold once, under the first comune's ids", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "dbt-twice-"))
  t.after(() => rmSync(dir, { recursive: true }))
  for (const file of readdirSync(DIR))
    for (const istat of ["045014", "045099"])
      copyFileSync(join(DIR, file), join(dir, file.replace("045014", istat)))
  const once = readDbt(DIR, ANYWHERE),
    twice = readDbt(dir, ANYWHERE)
  assert.deepEqual(twice.buildings, once.buildings)
  assert.deepEqual(twice.roadAreas, once.roadAreas)
  // The zones are all read: their union, the mapped area, is the same.
  assert.deepEqual(twice.mapped, [...once.mapped, ...once.mapped])
})

// Regression: Pontremoli's and Zeri's DBT is pinned once, cut to the boxes round both parts, and a
// zone of it (454 vertices, 3 km wide) straddling that box's north edge mapped the Cisa part's
// Groppodalosio, Casalina and Previdè, where the DBT holds no unit: their OSM and 1:10 000 buildings
// were dropped and the villages lost their parked cars.
test("readDbt with a reach keeps a comune's units whole where their centroid lies in it, and clips its road surfaces and zone to it", () => {
  const whole = readDbt(DIR, ANYWHERE)
  // The part's ground by the town, and a slice of the zone's frame (x −25117…−24711, y 27226…27630).
  const town: Rect = [-20300, 23000, -19540, 24300],
    slice: Rect = [-25000, 27300, -24800, 27500]
  const dbt = readDbt(DIR, ANYWHERE, new Map([["045014", [town, slice]]]))
  const inside = whole.buildings.filter((b) => {
    const [x, y] = centroid(b.outer)
    return x >= town[0] && x <= town[2] && y >= town[1] && y <= town[3]
  })
  assert.ok(inside.length > 5 && inside.length < whole.buildings.length)
  assert.deepEqual(dbt.buildings, inside)
  // The road areas across the town's east edge are cut at it, those outside it are gone.
  const roads = dbt.roadAreas.map((a) => ringBox(a.rings[0]!))
  assert.ok(roads.length > 0 && roads.length < whole.roadAreas.length)
  for (const [x0, y0, x1, y1] of roads)
    assert.ok(
      x0 >= town[0] && x1 <= town[2] && y0 >= town[1] && y1 <= town[3],
      `${[x0, y0, x1, y1]}`,
    )
  assert.ok(
    roads.some(([, , x1]) => x1 === town[2]),
    "one is cut at the edge",
  )
  // The zone is the slice of it the reach holds, and no more.
  assert.deepEqual(
    dbt.mapped.map((m) => ringBox(m)),
    [[...slice]],
  )
  // A comune the reach lacks applies nowhere.
  assert.deepEqual(readDbt(DIR, ANYWHERE, new Map([["045999", [town]]])), {
    buildings: [],
    roadAreas: [],
    mapped: [],
  })
})

// Regression: each archive cuts its copy of a record at its own edge, and the copy read first, the
// cut one, left 3 ha of a Minucciano zone unmapped, so 7 OSM buildings stood on the DBT's own there,
// and kept 17 m² of an 80 m² unit.
test("readDbt reads the larger copy of a record two archives hold, every zone, and a road's areas but an identical copy", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "dbt-cut-"))
  t.after(() => rmSync(dir, { recursive: true }))
  const [e, n] = [1569322, 4912383]
  /** A w x h m rectangle at (e + de, n). */
  const rect = (w: number, h: number, de = 0) =>
    [
      [e + de, n, 0],
      [e + de, n + h, 0],
      [e + de + w, n + h, 0],
      [e + de + w, n, 0],
      [e + de, n, 0],
    ] as const
  const unit = {
    un_vol_id: "RT0201010201051763",
    un_vol_por: "01",
    un_vol_av: "6",
    un_vol_qe: "0",
    edifc_ty: "01",
    edifc_uso: "01",
    edifc_stat: "03",
    edi_min_ty: "-",
  }
  const write = (istat: string, name: string, records: Parameters<typeof shapefile>[1]) => {
    const { shp, dbf } = shapefile(15, records)
    writeFileSync(join(dir, `${istat}_${name}.shp.gz`), gzipSync(shp))
    writeFileSync(join(dir, `${istat}_${name}.dbf.gz`), gzipSync(dbf))
  }
  // Giuncugnano's copies, read first, are cut to 10 x 2 m and 100 x 50 m.
  write("046016", "un_vol", [{ parts: [rect(10, 2)], attrs: unit }])
  write("046019", "un_vol", [{ parts: [rect(10, 8)], attrs: unit }])
  write("046016", "zona_r", [{ parts: [rect(100, 50)], attrs: { zona_r_id: "Z" } }])
  write("046019", "zona_r", [{ parts: [rect(100, 100)], attrs: { zona_r_id: "Z" } }])
  // One road's two areas in Giuncugnano's archive, the second of them in Minucciano's too.
  const road = (de: number) => ({ parts: [rect(5, 20, de)], attrs: { ar_str_id: "R" } })
  write("046016", "ar_str", [road(200), road(300)])
  write("046019", "ar_str", [road(300)])
  const dbt = readDbt(dir, ANYWHERE)
  const m2 = (ring: ReadonlyArray<number>) => Math.round(Math.abs(signedArea(vertices(ring))))
  assert.deepEqual(
    dbt.buildings.map((b) => m2(b.outer)),
    [80],
  )
  // In hundreds of m²: local metres are 0.2% longer than EPSG:3003's here.
  assert.deepEqual(
    dbt.mapped.map((ring) => Math.round(m2(ring) / 100)),
    [50, 100],
  )
  assert.deepEqual(
    dbt.roadAreas.map((a) => m2(a.rings[0]!)),
    [100, 100],
  )
})
