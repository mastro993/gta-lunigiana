// The surveys' walls, fences and hedges (survey-enclosures.ts) over layers written here as `fetch-rt`
// and `fetch-lig` write them.
import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type TestContext, test } from "node:test"
import { gzipSync } from "node:zlib"

import { DBT_RESIDUAL, gaussBoagaToLatLon, utm32ToLatLon } from "../crs.ts"
import { type P, r1, toLocal } from "../geometry.ts"
import { NC5_LINES, nc5LineFile } from "../nc5-lines.ts"
import { nc5Enclosures, shpEnclosures } from "../survey-enclosures.ts"
import { whole } from "./osm-fixture.ts"
import { shpOf } from "./shp-fixture.ts"

/** Where the lines stand in the CTRs' and the NC5's coordinates (EPSG:6707), and in the DBT's (EPSG:3003), at Pontremoli. */
const UTM: P = [577_010, 4_884_780]
const GAUSS_BOAGA: P = [1_569_500, 4_914_500]
/** A line of 10 m, `k` m north of (e, n). */
const line = (k: number, [e, n] = UTM) => [
  [e, n + k],
  [e + 10, n + k],
]
const local = (k: number, dbt = false) =>
  line(k, dbt ? GAUSS_BOAGA : UTM).flatMap(([e, n]) =>
    toLocal(...(dbt ? gaussBoagaToLatLon(e!, n!, DBT_RESIDUAL) : utm32ToLatLon(e!, n!))).map((v) =>
      r1(v),
    ),
  )
const folder = (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), "enclosures-"))
  t.after(() => rmSync(dir, { recursive: true }))
  return dir
}

test("shpEnclosures reads each source's codes as walls, fences and hedges, and leaves out the terraces' walls, the gates and the crops' edges", (t) => {
  for (const [source, field, codes] of [
    [
      "ctr2019",
      "Cod_CTR",
      {
        "0501": "wall",
        "0502": "fence",
        "0503": "hedge",
        "0510": "fence",
        "0504": undefined,
        "0506": undefined,
        "0508": undefined,
        "0701": undefined,
      },
    ],
    ["ctr2009", "Codice", { "0501": "wall", "0502": "fence", "0205": undefined }],
    [
      "dbt2k",
      "el_div_ty",
      {
        "21": "wall",
        "17": "fence",
        "02": "fence",
        "19": "hedge",
        "20": undefined,
        "33": undefined,
      },
    ],
  ] as const) {
    const dir = folder(t),
      of = Object.entries(codes)
    const { shp, dbf } = shpOf(
      field,
      of.map(([code], k) => ({ code, line: line(k, source === "dbt2k" ? GAUSS_BOAGA : UTM) })),
    )
    writeFileSync(join(dir, "23D11_recinzioni.shp.gz"), gzipSync(shp))
    writeFileSync(join(dir, "23D11_recinzioni.dbf.gz"), gzipSync(dbf))
    assert.deepEqual(
      shpEnclosures(dir, source, whole),
      of.flatMap(([, kind], k) =>
        kind === undefined ? [] : [{ kind, pts: local(k, source === "dbt2k") }],
      ),
      source,
    )
  }
  assert.deepEqual(shpEnclosures(join(folder(t), "nowhere"), "ctr2019"), [])
})

test("nc5Enclosures reads the NC5's walls and fences, a feature two parts' boxes hold once, and leaves out a town's walls", (t) => {
  const feature = (key: string, ref: string, type: string, of: string, k: number) => ({
    properties: { ogr_fid: k, [key]: ref, [type]: of },
    geometry: { type: "LineString", coordinates: line(k).map((p) => [...p, 12.3]) },
  })
  const write = (
    dir: string,
    lines: (typeof NC5_LINES)[keyof typeof NC5_LINES],
    features: ReadonlyArray<ReturnType<typeof feature>>,
  ) =>
    writeFileSync(
      join(dir, `${lines.layer}.json.gz`),
      gzipSync(
        JSON.stringify(
          nc5LineFile(
            { map: "M2052", layer: lines.layer, sortBy: "ogr_fid", filter: {} },
            lines,
            [0, 0, 1, 1],
            features,
          ),
        ),
      ),
    )
  const wall = (ref: string, of: string, k: number) => feature("classref", ref, "mu_div_ty", of, k)
  const [a, b] = [folder(t), folder(t)]
  write(a, NC5_LINES.walls, [wall("248083_1", "02", 0), wall("248083_2", "06", 1)])
  write(b, NC5_LINES.walls, [wall("248083_1", "02", 0), wall("248083_3", "02", 2)])
  write(b, NC5_LINES.dividers, [feature("classid", "248083_9", "el_div_ty", "17", 3)])
  assert.deepEqual(nc5Enclosures([a, b, join(a, "nowhere")], whole), [
    { kind: "wall", pts: local(0) },
    { kind: "wall", pts: local(2) },
    { kind: "fence", pts: local(3) },
  ])
})
