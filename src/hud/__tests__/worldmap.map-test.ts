import assert from "node:assert/strict"
import { test } from "node:test"

import { districtAt, MAP } from "../../sim/map/index.ts"
import { fitMap } from "../map-view.ts"
import { ASKED, mapLabels, PLACES } from "../worldmap.ts"

// Map check (pnpm test:map): the names the full map draws over the whole map's places, which crowd
// as the map grows; worldmap.test.ts checks how labels are placed on made-up ones.

/**
 * The names drawn on a `width` × `height` px screen for a player in the district `here`, the whole
 * map fitted, or zoomed `zoom` times on (x, y) as the wheel zooms it.
 */
const named = (
  width: number,
  height: number,
  here: string,
  at?: { readonly zoom: number; readonly x: number; readonly y: number },
) => new Set(mapLabels(fitMap({ bounds: MAP.bounds, width, height }, at), here).map((l) => l.name))

const majors = PLACES.filter((p) => p.major).map((p) => p.name)
/** The player at the start, in a district (Monzone's station) that names no place, so no name goes first. */
const START = districtAt(MAP.spawns.player.x, MAP.spawns.player.y).name

/** The cities and towns (`RANKS`' first two), which the map names at every zoom. */
const towns = PLACES.filter((p) => p.rank <= 1).map((p) => p.name)

test("zoomed out, as on a game's map, the whole map fitted names the towns and no other place, on every screen", () => {
  // The user's choice (2026-12-31): the villages, hamlets and peaks come with the zoom (the next
  // test), so the whole map is not crowded with names. Lunigiana has towns and no city.
  assert.ok(towns.length > 0)
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [1280, 800],
    [844, 390],
  ] as const)
    assert.deepEqual(
      [...named(width, height, START)].sort(),
      [...towns].sort(),
      `${width}x${height}`,
    )
})

test("zoomed in on it, the full map names every village and asked-for place: three times the fit at 1920 × 1080, four at 1280 × 720 and 1280 × 800, nine times on a phone", () => {
  // The villages come from 0.03 px/m (`MIDDLE`): 1.6 times the fit at 1920 × 1080, 2.5 at 1280 ×
  // 720, 2.2 at 1280 × 800 and 5.6 on a phone, where the towns and the villages round each can
  // still crowd one out. Measured with the zoom tiers (2026-12-31): two times the fit leaves
  // Trebiano and Molicciara unnamed at 1920 × 1080, three times leaves them at 1280 × 720 and
  // Molicciara at 1280 × 800, and eight on a phone leaves Ponte di Arcola (seven, Trebiano, Casano
  // and Molicciara). Before the tiers (issues #21 to #25), the coast's villages of the plain and
  // Ponte di Arcola were the ones the growing map crowded out too.
  for (const [width, height, zoom] of [
    [1920, 1080, 3],
    [1280, 720, 4],
    [1280, 800, 4],
    [844, 390, 9],
  ] as const)
    for (const p of PLACES)
      if (p.major || ASKED.has(p.name))
        assert.ok(
          named(width, height, START, { zoom, x: p.x, y: p.y }).has(p.name),
          `${p.name} at ${width}x${height}, zoomed ${zoom} times on it`,
        )
})

test("two places of one name far apart are two places on the full map: Sarzana's village Castello, Zeri's hamlet, Bagnone's and Comano's, Aulla's Groppo and Bagnone's", () => {
  const at = (name: string) =>
    PLACES.filter((p) => p.name === name)
      .map((p) => [Math.round(p.x), Math.round(p.y), p.major] as const)
      .sort((a, b) => a[0] - b[0])
  // OSM place nodes 6822457806 (village), 6780646610 (hamlet) and 2598570856 (Comano's hamlet, 11.4
  // km from Bagnone's), 26.2 km apart at the farthest (the village's and Comano's), and with
  // Zeri's part 1003604077 (a hamlet, population 42: 19.6 km from the village, 20.6 from Bagnone's
  // hamlet, 31.5 from Comano's, the farthest of all); Groppo's 1445480636 and Bagnone's hamlet.
  // OSM's two Argigliano nodes, 198 m apart, stay one place.
  assert.deepEqual(at("Castello"), [
    [-30288, 20431, false],
    [-22178, 2585, true],
    [-9688, 19615, false],
    [792, 15179, false],
  ])
  assert.deepEqual(at("Groppo"), [
    [-17878, 8550, false],
    [-10299, 15672, false],
  ])
  assert.equal(at("Argigliano").length, 1)
})

test("a player in a village's or an asked-for place's district finds it named on the full map, even on a phone", () => {
  for (const name of new Set([...majors, ...ASKED])) {
    const p = PLACES.find((q) => q.name === name)!
    const here = districtAt(p.x, p.y).name
    // Monzone's point lies in Monzone Alto, one of the start's districts that name no place: the
    // test above finds Monzone named, zoomed in, for a player in them.
    if (name === "Monzone") assert.equal(here, "Monzone Alto")
    else
      for (const [width, height] of [
        [1920, 1080],
        [1280, 720],
        [844, 390],
      ] as const)
        assert.ok(named(width, height, here).has(name), `${name} at ${width}x${height}`)
  }
})
