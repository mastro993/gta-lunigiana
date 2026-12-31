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

test("the whole map fitted names every town on every screen, and every asked-for place and most villages at 1920 × 1080", () => {
  // As parts make the map taller, fitted on a screen it names fewer villages (the lower Val di
  // Magra's and the coast plain's first): the user chose that the names come with the zoom (the next
  // test) rather than smaller labels (issue #22), and that the asked-for places go before the
  // villages, so every one stays named (#21).
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [1280, 800],
    [844, 390],
  ] as const) {
    const drawn = named(width, height, START)
    for (const p of PLACES)
      if (p.rank === 0) assert.ok(drawn.has(p.name), `${p.name} at ${width}x${height}`)
  }
  const drawn = named(1920, 1080, START)
  const out = majors.filter((name) => !drawn.has(name))
  assert.ok(out.length < majors.length / 2, `${out.length} of ${majors.length} left out: ${out}`)
  for (const name of ASKED) assert.ok(drawn.has(name), `${name} at 1920x1080`)
})

test("zoomed in on it, the full map names every village and asked-for place the fitted map leaves out: four times the fit at 1280 × 720, three at 1280 × 800, nine times on a phone", () => {
  // Measured with the coast's part (issue #21): two times the fit left San Lazzaro, Molicciara and
  // Palvotrisia (1280 × 720) or the first two (1280 × 800) unnamed, six times on a phone left
  // Bastremoli, Borghetto-Melara and Casano, villages of the plain the part's own villages crowd.
  // With Pontremoli's part too (issue #24, the map 41.0 km tall and 35.3 km wide), seven times on a
  // phone left Ponte di Arcola unnamed (2026-12-10). With the Cisa's part too (issue #25, the map
  // 50 km tall and 39.4 km wide), three times at 1280 × 720 leaves Molicciara unnamed, and seven on
  // a phone Ponte di Arcola, Valeriano, Piano di Valeriano and Molicciara (the merged build,
  // 2026-12-10). With the names in a condensed face, centred on their places (2026-12-31), three
  // times names every one at 1280 × 720 and 1280 × 800, and eight on a phone leaves Ponte di Arcola
  // unnamed, which seven and nine name.
  for (const [width, height, zoom] of [
    [1280, 720, 4],
    [1280, 800, 3],
    [844, 390, 9],
  ] as const) {
    const fitted = named(width, height, START)
    const out = PLACES.filter((p) => (p.major || ASKED.has(p.name)) && !fitted.has(p.name))
    assert.ok(out.length > 0, `none left out at ${width}x${height}: the test checks nothing`)
    for (const p of out)
      assert.ok(
        named(width, height, START, { zoom, x: p.x, y: p.y }).has(p.name),
        `${p.name} at ${width}x${height}, zoomed ${zoom} times on it`,
      )
  }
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
    // Monzone's dot lies in Monzone Alto, one of the start's districts that name no place: the test
    // above finds Monzone named for a player in them.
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
