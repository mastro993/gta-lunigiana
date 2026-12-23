import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import type { Road } from "../../sim/map/index.ts"
import { VIEW_REACH } from "../../sim/view.ts"
import { yOf } from "../ground.ts"
import { endsOf, type Mouth, standingAt } from "../mouths/__tests__/mouth-checks.ts"
import {
  bakedAt,
  CASOLA,
  PATH,
  PIEVE,
  SR445,
  SS665,
  TRACK,
  tunnelAt,
} from "../mouths/__tests__/tunnels.ts"
import { measured } from "../mouths/index.ts"
import { PALETTE } from "../palette.ts"
import { followThroats, THROAT_UNIFORMS } from "../throats.ts"
import { checkHeadWall, checkNoPortal, checkPortal, drawn, portalAt } from "./portal-checks.ts"
import { checkBore, checkRibbon } from "./tunnel-checks.ts"

// Road tunnels as drawn, found by geometry (src/render/mouths/__tests__/tunnels.ts): the SR445's
// 172 m tunnel by Groppoli, west of Gragnola, the 196 m track tunnel south-east of Equi Terme, the
// 87 m path under the line at Equi Terme, Pieve San Lorenzo's 29 m underpass under the station,
// Via Casola's building passage in Casola and the SS665's 36 m tunnel; where their portals stand is render/mouths' test
// (mouths.test.ts), and the tunnels map tests check every road tunnel of each built region.

test("the SR445's tunnel by Groppoli: its road drawn through the hill at its floor, between dark walls that never stand out of it", () => {
  const [road] = tunnelAt(SR445)
  assert.equal(road.cls, "primary")
  assert.ok(checkRibbon(road) > 80)
  const walls = checkBore(road)
  assert.ok(walls > 100, `${walls} wall triangles`)
})

test("both mouths of the SR445's tunnel by Groppoli: a concrete portal, its mouth open to its throat's end", () => {
  const [road, id] = tunnelAt(SR445)
  for (const mouth of endsOf(road, id)) checkPortal(road, mouth, PALETTE.plasterGrey)
})

// Regression: with the mouth open, the hill's surface ran through the SR445's west throat, over
// its road, as the map's ground over a tunnel's first metres stands lower than a throat's top.
test("both mouths of the SR445's tunnel by Groppoli: each portal, drawn, hands the terrain's clip its throat, from its sill to its top, while it is the nearest the focus in sight, and none out of sight", () => {
  const [road, id] = tunnelAt(SR445)
  for (const mouth of endsOf(road, id)) {
    drawn(portalAt(mouth.x, mouth.y))
    const at = standingAt(mouth.x, mouth.y),
      { thick, throat } = at.portal,
      [face, box] = THROAT_UNIFORMS.uThroats.value
    followThroats(mouth.x, mouth.y, VIEW_REACH)
    assert.deepEqual(
      [face!.x, face!.y, face!.z, face!.w],
      [at.x, -at.y, Ops.cos(at.angle), Ops.sin(at.angle)],
      "its face and the way out of the hill",
    )
    assert.deepEqual(
      [box!.x, box!.y, box!.z, box!.w],
      [
        -thick - measured(at).throat,
        throat.half,
        yOf(at.z) + throat.high,
        // the sill, 0.3 m under the floor, falling with it to the far end
        yOf(at.z) - 0.3 - measured(at).fall * (thick + measured(at).throat),
      ],
      "its far end, its half width, its top and its sill",
    )
    followThroats(mouth.x + 2000, mouth.y, VIEW_REACH)
    assert.equal(box!.y, 0, "none 2 km off")
  }
})

// Regression (PR #267 review): the throat's sill lay level with the mouth, over a road falling into the hill.
test("both mouths of the SS665's tunnel, whose road falls 1 m over its first 17 m in: the road shows over its throat's sill to the throat's end", () => {
  const [road, id] = tunnelAt(SS665)
  const falls = endsOf(road, id).map((end) => {
    const mouth = bakedAt(end, id),
      { fall, throat } = measured(standingAt(mouth.x, mouth.y))
    checkPortal(road, mouth, PALETTE.plasterGrey)
    return fall * throat
  })
  assert.ok(Math.max(...falls) > 0.5, `falls ${falls.map((f) => f.toFixed(2)).join(" and ")} m`)
})

test("both mouths of the 196 m track's tunnel: an old stone portal, its mouth open to its throat's end", () => {
  const [road, id] = tunnelAt(TRACK)
  assert.equal(road.cls, "track")
  for (const mouth of endsOf(road, id)) checkPortal(road, mouth, PALETTE.stoneMid)
})

test("the 87 m path under the line at Equi Terme: an old stone portal where each stands, its mouth open to its throat's end", () => {
  const [road, id] = tunnelAt(PATH)
  for (const end of endsOf(road, id)) checkPortal(road, bakedAt(end, id), PALETTE.stoneMid)
})

test("Pieve San Lorenzo's underpass under the station: an old stone head wall at its south mouth, its opening open at the road's clear height to its throat's end; no portal at its north mouth", () => {
  const [road, id] = tunnelAt(PIEVE)
  const [south, north] = endsOf(road, id).sort((a, b) => a.y - b.y) as [Mouth, Mouth]
  checkHeadWall(road, south, PALETTE.stoneMid)
  checkNoPortal(north.x, north.y)
})

test("Via Casola's building passage: its road drawn on under the house at its floor, with no walls and no portal", () => {
  const [road, id] = tunnelAt(CASOLA)
  assert.equal(road.name, "Via Casola")
  checkRibbon(road)
  assert.equal(checkBore(road), 0)
  for (const { x, y } of endsOf(road, id)) checkNoPortal(x, y)
})

// Regression: Giucano's path under its houses (OSM 1326730181), 12% down through an 85° turn, drew
// its ribbon 3 cm under its profile past the bend: a mitred section holds one height across a line
// that slopes along it, and a whole quad's two triangles there tilt off the profile.
const turning = (flag: "tunnel" | "bridge"): Road => ({
  id: 1,
  cls: "path",
  w: 1.5,
  surface: "unpaved",
  [flag]: true,
  pts: [0, 0, -2.1, 0.9, -2.9, -0.6],
  z: [309.1, 308.9, 308.7],
})

test("a ribbon on its profile (a tunnel's, a deck's) holds it along its line through a sharp bend on a slope", () => {
  assert.equal(checkRibbon(turning("tunnel")), 7)
  assert.equal(checkRibbon(turning("bridge")), 7)
})
