// Cesena's building types (docs/map/building-types.md, "The census"): no survey dates or measures a
// home there, so its age and its floors are the census's.
import "./use-cesena-region.ts"
import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"

import { isHome } from "../../sim/map/building-types.ts"
import { mostlyOld, readCensus, sectionsAt } from "../census.ts"
import { centroid } from "../geometry.ts"
import { wholeMap } from "../map-file.ts"
import { censusPath, REGION } from "../region.ts"
import { oldAmong } from "./old-types.ts"

const WHOLE = wholeMap("cesena")

test("Cesena: heights by type where no source gives one, no longer all 6 m, and at least 3 types round its centre", () => {
  const { buildings, districts } = WHOLE,
    centre = districts.find((d) => d.name === "Cesena")!
  const heights = new Set(buildings.map((b) => b.h)),
    types = new Set(
      buildings
        .filter((b) => {
          const [x, y] = centroid(b.outer)
          return Math.hypot(x - centre.x, y - centre.y) <= 100
        })
        .map((b) => b.type),
    )
  assert.ok(heights.size > 5, `heights ${[...heights].join(" ")}`)
  assert.ok(types.size >= 3, `types ${[...types].join(" ")}`)
})

test("Cesena: each census section's homes are old types where the census says so, and stand as many floors as it counts", (t) => {
  const section = sectionsAt(readCensus(join(import.meta.dirname, "../../..", censusPath(REGION)))),
    homes = WHOLE.buildings.flatMap((b) => {
      const held =
        isHome(b.type) && b.type !== "farmhouse" ? section(...centroid(b.outer)) : undefined
      return held === undefined ? [] : [{ type: b.type, h: b.h, section: held }]
    })
  const old = oldAmong(homes.filter((b) => mostlyOld(b.section))),
    later = oldAmong(homes.filter((b) => !mostlyOld(b.section)))
  t.diagnostic(`${old.old} of ${old.of} in old sections old, ${later.old} of ${later.of} elsewhere`)
  assert.ok(old.of > 2000 && old.old >= 0.85 * old.of)
  assert.ok(later.old <= 0.05 * later.of)
  // The whole map's share of homes of three floors or more, against the census's in the same sections.
  const tall = homes.filter((b) => b.h >= 9).length / homes.length,
    expected =
      homes.reduce((sum, { section: { floors } }) => {
        const all = floors.reduce((n, f) => n + f, 0)
        return sum + (floors[2] + floors[3]) / all
      }, 0) / homes.length
  t.diagnostic(
    `${(100 * tall).toFixed(1)}% of three floors or more, ${(100 * expected).toFixed(1)}% by the census`,
  )
  assert.ok(Math.abs(tall - expected) < 0.03)
})
