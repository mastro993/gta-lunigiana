// Picks the LiDAR sheets that fill a Lunigiana part's canopy where Regione Toscana's 2021 surface
// model does not reach: the second step of the pinned canopy's chain (`canopy-sources.ts`), before
// CHMv2. Run: node src/tools/pick-canopy.ts <part> [--write]  (pnpm pick-canopy <part> …).
// - The gaps: the pixels of the part's tiles (`canopyTiles`) their files in data/raw/rt/canopy lack.
// - The candidates: the sheets of the cartoteca's LiDAR index (`rt_cartoteca.lidar2k`, WFS over the
//   EPSG:3003 box round the tiles with gaps, WFS_PAD out) that offer both a surface model and a
//   terrain, Regione Toscana's surveys alone (CC BY 4.0), kept in the chain's order as `pickSheets`
//   says. MATTM's lots 006 and 007 never are: their CC BY-SA 3.0 IT would bind the map built from
//   them, which the ODbL binds (docs/map.md).
// - Each kept sheet's two archives, named with their MD5 by a GetFeatureInfo inside its footprint
//   (`askInside`), the answer's tile whose surface model the index's `dsmname` names; its owner
//   there must be Regione Toscana, or it throws.
// Prints each pick with the pixels it gives first, then the gaps no sheet holds, which CHMv2 fills.
// --write sets the manifest's `canopyLidar` to the picks, in the chain's order, then the sheets it
// listed that are not among them, and `fetch-rt <part> canopy` then fills the gaps: a sheet listed
// before comes after every pick, so it fills only what no pick measures, and the list only grows,
// as `pick-lidar`'s do. With no gaps it leaves the manifest as it is. Run it after `fetch-rt <part>`,
// which pins only the 2021 model's pixels, and before `fetch-rt <part> canopy`, which fills the
// rest; pick and fetch a part at a time, in PARTS order: a part's fetch fills the tiles it shares
// with a later part.
import { join } from "node:path"
import { parseArgs } from "node:util"

import { type LidarSheet, pickSheets, pickedThenListed } from "./canopy-picks.ts"
import { canopyDir, PIXEL, readCanopy } from "./canopy.ts"
import { WFS_PAD, askInside, lidarLicence, parseGml, parseLidarGfi, wfsUrl } from "./cartoteca.ts"
import { gaussBoagaToLatLon, latLonToGaussBoaga } from "./crs.ts"
import { canopyTiles, lackingPixels } from "./fetch-canopy.ts"
import { fromLocal, toLocal } from "./geometry.ts"
import { type LidarPair, readManifest, updateManifest } from "./manifest.ts"
import { getText, pool } from "./net.ts"
import { REGION, partOf } from "./region.ts"

const { positionals, values } = parseArgs({
  allowPositionals: true,
  strict: true,
  options: { write: { type: "boolean", default: false } },
})
if (positionals.length !== 1)
  throw new Error("usage: node src/tools/pick-canopy.ts <part> [--write]")
const part = partOf(positionals[0])
const km2 = (pixels: number) => `${((pixels * PIXEL * PIXEL) / 1e6).toFixed(2)} km²`

const tiles = canopyTiles(part.rects, REGION.bounds).flatMap(({ i, j, rect }) => {
  const gaps = lackingPixels(
    i,
    j,
    rect,
    readCanopy(join(import.meta.dirname, "../..", canopyDir(REGION)), i, j),
  )
  return gaps.includes(1) ? [{ i, j, rect, gaps }] : []
})
const gapCount = tiles.reduce((n, { gaps }) => n + gaps.reduce((m, g) => m + g, 0), 0)
console.log(`${part.key}: ${tiles.length} tiles lack ${km2(gapCount)} of canopy`)

const pairs: Array<LidarPair> = []
if (tiles.length > 0) {
  const corners = tiles.flatMap(({ rect: [x0, y0, x1, y1] }) =>
    [
      [x0, y0],
      [x1, y0],
      [x0, y1],
      [x1, y1],
    ].map(([x, y]) => latLonToGaussBoaga(...fromLocal(x!, y!))),
  )
  const box = [
    Math.min(...corners.map(([e]) => e)) - WFS_PAD,
    Math.min(...corners.map(([, n]) => n)) - WFS_PAD,
    Math.max(...corners.map(([e]) => e)) + WFS_PAD,
    Math.max(...corners.map(([, n]) => n)) + WFS_PAD,
  ]
  const features = parseGml(
    await getText(wfsUrl("wmscartoteca", "rt_cartoteca.lidar2k", box)),
  ).filter(
    ({ attrs }) =>
      attrs.dsmname !== "-" && attrs.dtmname !== "-" && !["006", "007"].includes(attrs.lotto!),
  )
  const sheets = features.map(({ attrs, polygons }): LidarSheet => ({
    sheet: attrs.foglio!.toLowerCase(),
    lot: attrs.lotto!,
    year: Number(attrs.anno),
    polygons: polygons.map((rings) =>
      rings.map((ring) =>
        ring.flatMap((_, k) =>
          k % 2 === 1 ? [] : toLocal(...gaussBoagaToLatLon(ring[k]!, ring[k + 1]!)),
        ),
      ),
    ),
  }))
  const { picks, left } = pickSheets(sheets, tiles)
  const named = await pool(picks, 4, async ({ sheet }) => {
    const feature = features[sheets.indexOf(sheet)]!,
      name = feature.attrs.dsmname!
    // The sheet's 1 m and 2 m models are two features of one sheet and lot: its own is the one
    // whose surface model the index names.
    const info = await askInside("rt_cartoteca.lidar2k", feature.polygons, (html) =>
      parseLidarGfi(html).find((t) => t.dsm?.startsWith(`${name}_`) === true),
    )
    if (info?.dsm === undefined || info.dtm === undefined)
      throw new Error(`${name}: no DSM and DTM archives in GetFeatureInfo`)
    if (info.owner !== "RT") throw new Error(`${name}: owned by ${info.owner}, not Regione Toscana`)
    return { ...info, dsm: info.dsm, dtm: info.dtm }
  })
  for (const [k, { sheet, pixels }] of picks.entries()) {
    const { dsm, dtm, owner } = named[k]!
    console.log(
      `${sheet.sheet} lot ${sheet.lot} ${sheet.year} ${owner} (${lidarLicence(owner)}): ${km2(pixels)} first`,
    )
    pairs.push({ dsm, dtm })
  }
  console.log(`${picks.length} sheets; left for CHMv2: ${km2(left)}`)
}
if (values.write && tiles.length > 0) {
  const canopyLidar = pickedThenListed(pairs, readManifest(part.key).canopyLidar ?? [])
  updateManifest(part.key, { canopyLidar })
  console.log(`wrote canopyLidar: ${pairs.length} sheets picked, ${canopyLidar.length} listed`)
}
