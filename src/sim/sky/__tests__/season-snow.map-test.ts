import assert from "node:assert/strict"
import { test } from "node:test"

import { facingAt } from "../../map/ground.ts"
import { heightAt, MAP } from "../../map/index.ts"
import { tileFromDisk } from "../../map/source.ts"
import { isResident, provideTile, tilesOver } from "../../map/tiles.ts"
import { snowAspect } from "../climate.ts"
import { snowCoverAt } from "../local.ts"
import { initialWeather } from "../weather.ts"

/** How far north of the summit the face is read, m. */
const FACE = 500
/** The lattice the face is read on, m: the heightmap's. */
const STEP = 4

/** UTC seconds of 08:00 in Rome on a day of 2027 (CET in January and March, CEST in July). */
const at8 = (month: number, day: number, utcHour: number) =>
  Date.UTC(2027, month - 1, day, utcHour) / 1000

// Map check (pnpm test:map), issue #23's acceptance: Monte Alto's north face shows snow in the snow
// season. A new game takes the season's snow line for its start day (`initialWeather`), which with
// the day's snow aspect whitens over half of Monte Alto's north face from 1 November to 22 April (some
// of it from 24 October to 29 April); on `DEFAULT_START`'s 22 October it stands at 2226 m, over Monte
// Alto's 1899 m, so the user chose to check the season rather than the default start (2026-12-08). The face is every 4 m node within 500 m north of the summit's
// OSM node, a share of it holding more than half a cover: 22,107 of 24,664 on 15 January and on 1
// March, none on 15 July (the build 3d7d0e1fb148e480).
test("season snow: a new game in the snow season whitens Monte Alto's north face, a summer one leaves it bare", () => {
  const peak = MAP.pois.find((p) => p.kind === "natural=peak" && p.name === "Monte Alto")
  assert.ok(peak !== undefined, "Monte Alto's OSM node")
  const reach = FACE + 100
  for (const key of tilesOver(peak.x - reach, peak.y - reach, peak.x + reach, peak.y + reach))
    if (!isResident(key)) provideTile(tileFromDisk(key))
  const face: Array<readonly [number, number, number]> = []
  for (let dy = 0; dy <= FACE; dy += STEP)
    for (let dx = -FACE; dx <= FACE; dx += STEP)
      if (dx * dx + dy * dy <= FACE * FACE)
        face.push([peak.x + dx, peak.y + dy, heightAt(peak.x + dx, peak.y + dy)])
  const snowy = (t: number) => {
    const { snowLine } = initialWeather(t, 1)
    const slopes = { facingAt, aspect: snowAspect(t) }
    return face.filter(([x, y, z]) => snowCoverAt(snowLine, x, y, z, slopes) > 0.5).length
  }
  for (const [day, t] of [
    ["15 January", at8(1, 15, 7)],
    ["1 March", at8(3, 1, 7)],
  ] as const)
    assert.ok(snowy(t) > 0.8 * face.length, `${day}: ${snowy(t)} of ${face.length} nodes white`)
  assert.equal(snowy(at8(7, 15, 6)), 0, "15 July")
})
