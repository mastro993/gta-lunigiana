import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { gzipSync } from "node:zlib"

import { latLonToGaussBoaga } from "../crs.ts"
import { readDatedFootprints, stoodIn1954 } from "../dated-footprints.ts"
import { fromLocal } from "../geometry.ts"
import type { Footprint } from "../overlap.ts"
import { shapefile } from "./shapefile.ts"

/** The `w` × `h` m rectangle from (x, y). */
const at = (x: number, y: number, w: number, h = w): Footprint => ({
  outer: [x, y, x + w, y, x + w, y + h, x, y + h],
})
const old = (f: Footprint) => ({ ...f, stood: true }),
  later = (f: Footprint) => ({ ...f, stood: false })

test("a building stood in 1954 as the footprints over the greater part of it did, where they cover half of it", () => {
  const stood = stoodIn1954([
    old(at(0, 0, 10)),
    later(at(20, 0, 10)),
    // A terrace's four houses, three of them old
    ...[40, 45, 50].map((x) => old(at(x, 0, 5, 10))),
    later(at(55, 0, 5, 10)),
  ])
  assert.equal(stood(at(0, 0, 10)), true)
  assert.equal(stood(at(20, 0, 10)), false)
  assert.equal(stood(at(5, 0, 10)), true) // half of it covered
  assert.equal(stood(at(6, 0, 10)), undefined) // 40% of it
  assert.equal(stood(at(2, 2, 4)), true) // a small unit of a larger footprint
  assert.equal(stood(at(40, 0, 20, 10)), true) // one outline over the whole terrace
  assert.equal(stood(at(50, 0, 14, 10)), true) // a tie between an old house and a later one
  assert.equal(stood(at(100, 0, 10)), undefined)
})

test("readDatedFootprints: ofc1954 1 stood, 0, 2 and 3 came later, 8 and 9 say nothing; a footprint two parts hold is read once", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sedimi-"))
  t.after(() => rmSync(dir, { recursive: true }))
  const record = (id: number, ofc1954: string) => ({
    parts: [
      (
        [
          [0, 0],
          [0, 10],
          [10, 10],
          [10, 0],
          [0, 0],
        ] as const
      ).map(([x, y]) => {
        const [e, n] = latLonToGaussBoaga(...fromLocal(id * 20 + x, y))
        return [e, n, 0] as const
      }),
    ],
    attrs: { pk_uid: String(id), ofc1954 },
  })
  const write = (name: string, records: ReadonlyArray<ReturnType<typeof record>>) => {
    const { shp, dbf } = shapefile(15, records)
    writeFileSync(join(dir, `${name}.shp.gz`), gzipSync(shp))
    writeFileSync(join(dir, `${name}.dbf.gz`), gzipSync(dbf))
    return join(dir, name)
  }
  const files = [
    write(
      "a",
      ["0", "1", "2", "3", "8", "9"].map((value, id) => record(id, value)),
    ),
    write("b", [record(1, "1"), record(6, "1")]),
  ]
  const dated = readDatedFootprints(files)
  assert.deepEqual(
    dated.map((f) => f.stood),
    [false, true, false, false, true],
  )
  // On the ground: the second record's 10 m square from (20, 0), to the decimetre.
  assert.deepEqual(
    [...dated[1]!.outer].sort((a, b) => a - b),
    [0, 0, 10, 10, 20, 20, 30, 30],
  )
})
