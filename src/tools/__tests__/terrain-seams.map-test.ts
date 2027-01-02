// The terrain's source seams (issue #10), on the build's own 4 m grid (`dtmDem`, the nodes the
// heightmap starts from) of each terrain fetch-rt's chain wrote, over the nodes its listed tiles
// hold: Lunigiana's, where the 10 m DTM fills three patches of lucido, Carrara's ground past
// Fosdinovo's LiDAR (its edge as far as 130 m into Luni) and, with the 2021 surface model,
// Fivizzano's past its own, Liguria's DTM ed. 2023 Castelnuovo Magra's and Luni's past both (issue
// #18) and Sarzana's (issue #20), Emilia-Romagna's DTM 5x5 its strip along the Emilian border,
// and the sea at 0 m Liguria's DTM at the Gulf of La Spezia's corner of Sarzana's tiles, beyond its
// play area, and Bagnone's ridge (issue #22) and Comano's (issue #23), where the LiDAR stops below
// the crest and the 2021 surface model, the 10 m DTM and Emilia-Romagna's DTM 5x5 fill the rest;
// and the coast's (part 5, issue #21), where the sea at 0 m meets Liguria's DTM and, past the
// Tuscan border, Massa-Carrara's 10 m DTM, which meets Liguria's along it (issue #13); the test
// region that checked them alone retired with the part; and the Zeri's (part 10, issue #26), where
// Liguria's DTM meets Emilia-Romagna's DTM 5x5 along the Gottero's crest.
// A map test: it walks every node of each.
import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"

import { uncarvedGrid } from "../build-grid.ts"
import { loadDtm } from "../dtm.ts"
import { listedNodes } from "../grid-tiles.ts"
import { dtmDir, REGION } from "../region.ts"
import { gridLattice } from "../terrain.ts"
import { seamSteps } from "./seam-steps.ts"

const ROOT = join(import.meta.dirname, "../../..")

/** The source of a node no listed tile holds (an L's notch). */
const UNLISTED = "unlisted"

/**
 * Lunigiana's terrain on its whole 4 m grid, sampled as the build samples it: heights and each node's source (an index into `names`,
 * UNLISTED where no listed tile holds the node: the build reads no terrain there, and its height is
 * 0). Typed arrays: Lunigiana's grid has more nodes than a plain array holds.
 */
const readTerrain = async () => {
  const dem = loadDtm(join(ROOT, dtmDir(REGION)), REGION)
  const g = gridLattice()
  const file = await uncarvedGrid(dem.shared!),
    z = file.whole(g.cols * g.rows)
  file.close()
  const listed = listedNodes(g, REGION.tiles)
  const names = [UNLISTED]
  const src = new Uint8Array(g.cols * g.rows)
  for (let j = 0; j < g.rows; j++)
    for (let i = 0; i < g.cols; i++) {
      const k = j * g.cols + i
      if (listed[k] !== 1) continue
      const name = dem.source!(g.x0 + i * g.cell, g.y0 + j * g.cell)
      let code = names.indexOf(name)
      if (code < 0) code = names.push(name) - 1
      src[k] = code
    }
  return { g, z, src, names }
}

/** The terrain, read once: it takes most of the file's time, and two tests read it. */
let terrain: ReturnType<typeof readTerrain> | undefined
const terrainOnce = () => (terrain ??= readTerrain())

/** The nodes of lattice `g` within `reach` m of (x, y). */
const nodesNear = (
  g: ReturnType<typeof gridLattice>,
  x: number,
  y: number,
  reach: number,
): ReadonlySet<number> => {
  const near = new Set<number>(),
    [i0, j0] = [Math.ceil((x - reach - g.x0) / g.cell), Math.ceil((y - reach - g.y0) / g.cell)]
  for (let j = Math.max(0, j0); j < g.rows && g.y0 + j * g.cell <= y + reach; j++)
    for (let i = Math.max(0, i0); i < g.cols && g.x0 + i * g.cell <= x + reach; i++)
      if (Math.hypot(g.x0 + i * g.cell - x, g.y0 + j * g.cell - y) <= reach)
        near.add(j * g.cols + i)
  return near
}

/** How far round a scarp's place its seams are its own, m: two nodes. */
const SCARP_REACH = 8

/**
 * Seams where the real ground steps and the check cannot see it, by region: the LiDAR's step at
 * its last node has no LiDAR node past it to bound it, so it never counts among the terrain's own
 * steps round a seam. Each is a rock band the 2021 orthophoto shows where the 2010 flight's strip
 * ends, whose face its last metres climb and the 10 m DTM past the strip lacks:
 * - under Fivizzano's ridge, (9808, 10444): `pnpm ortho 9770,10410,9850,10480 rt_ofc.5k21.32bit
 *   --px 0.2` shows its grey rock and boulders, its west face in shadow, and the 2021 surface model
 *   climbs 7–8 m over 3 m along it, as the LiDAR's last cells do where they reach it;
 * - below the ridge in Bagnone, (−6624, 21444): `pnpm ortho -6690,21390,-6560,21500
 *   rt_ofc.5k21.32bit --px 0.2` shows a band of grey rock across the woods, east–west from
 *   x −6650 to −6590 at y 21437–21447; the LiDAR climbs it 20 m over its last 8 m (6–6.5 m between
 *   its 2 m cells), and the bent 10 m DTM carries on up from its top, 1.1–3.0 m from the LiDAR's
 *   last cells, so the 4 m nodes either side of the seam take the face (the retired ridge test
 *   region's own 2 m cells put the node above it on the LiDAR, and the face among its own steps).
 * A seam within SCARP_REACH of one may step as far as the band's own face (the steepest climb
 * between two LiDAR nodes there), no further.
 */
const SCARPS: Readonly<
  Record<string, ReadonlyArray<{ readonly pair: string; readonly x: number; readonly y: number }>>
> = {
  lunigiana: [
    { pair: "dtm10-lidar", x: 9808, y: 10444 },
    { pair: "dtm10-lidar", x: -6624, y: 21444 },
  ],
}

for (const [key, pairs] of [
  [
    "lunigiana",
    [
      "dsm2021-dtm10",
      "dsm2021-lidar",
      "dsm2021-rer",
      "dtm10-lidar",
      "dtm10-lig",
      "dtm10-rer",
      "dtm10-sea",
      "lidar-lig",
      "lidar-rer",
      "lig-rer",
      "lig-sea",
    ],
  ],
] as const)
  test(`${key}: no seam between terrain sources steps over 1 m more than the terrain round it`, async () => {
    const { g, z, src, names } = await terrainOnce()
    const all = seamSteps(g.cols, g.rows, z, src, names).filter((s) => !s.pair.includes(UNLISTED))
    const kinds = new Set(all.map((s) => s.pair))
    for (const pair of pairs) assert.ok(kinds.has(pair), `no ${pair} seam`)
    const excused = new Set<(typeof all)[number]>()
    for (const { pair, x, y } of SCARPS[key] ?? []) {
      const near = nodesNear(g, x, y, SCARP_REACH),
        own = all.filter((s) => s.pair === pair && near.has(s.at))
      assert.ok(
        own.length > 0,
        `no ${pair} seam within ${SCARP_REACH} m of the scarp at (${x}, ${y})`,
      )
      let face = 0
      const lidar = names.indexOf("lidar")
      for (const k of near)
        for (const q of [k + 1, k + g.cols])
          if (near.has(q) && src[k] === lidar && src[q] === lidar)
            face = Math.max(face, Math.abs(z[q]! - z[k]!))
      for (const s of own) {
        assert.ok(
          s.step <= face,
          `${pair} by the scarp at (${x}, ${y}): a step of ${s.step.toFixed(2)} m, past its face's ${face.toFixed(2)} m`,
        )
        excused.add(s)
      }
    }
    const seams = all.filter((s) => !excused.has(s))
    const worst = seams.reduce((a, b) => (b.excess > a.excess ? b : a))
    const x = g.x0 + (worst.at % g.cols) * g.cell,
      y = g.y0 + Math.floor(worst.at / g.cols) * g.cell
    assert.ok(
      worst.excess <= 1,
      `${worst.pair} at (${x}, ${y}): a step of ${worst.step.toFixed(2)} m, ${worst.excess.toFixed(2)} m more than the terrain's own within 20 m`,
    )
  })

test("lunigiana: Monte Sillara's summit is within 5 m of its 1861 m", async () => {
  const { g, z } = await terrainOnce()
  // The highest node within 100 m of the summit (#22's place for it, on OSM's peak): the bent 10 m
  // DTM's, as the canopy filter clears the bare rock round it, whose surface model stands metres
  // over the survey (docs/map.md, "Sources").
  const top = Math.max(...Array.from(nodesNear(g, -5336, 22825, 100), (k) => z[k]!))
  assert.ok(Math.abs(top - 1861) <= 5, `the summit at ${top.toFixed(1)} m`)
})
