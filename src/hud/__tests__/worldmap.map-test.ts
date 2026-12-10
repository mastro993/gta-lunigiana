import assert from "node:assert/strict"
import { test } from "node:test"

import { districtAt, MAP } from "../../sim/map/index.ts"
import { fitMap } from "../map-view.ts"
import { ASKED, mapLabels, PLACES } from "../worldmap.ts"

// Map check (pnpm test:map): the names the full map draws over the whole map's places, which crowd
// as the map grows; worldmap.test.ts checks how labels are placed on made-up ones.

/** Courier New, the labels' font, advances 1229/2048 em a character: Chrome measures the names so. */
const measure = (text: string, size: number) => (text.length * 1229 * size) / 2048

/**
 * The names drawn on a `width` × `height` px screen for a player in the district `here`, the whole
 * map fitted, or zoomed `zoom` times on (x, y) as the wheel zooms it.
 */
const named = (
  width: number,
  height: number,
  here: string,
  at?: { readonly zoom: number; readonly x: number; readonly y: number },
) =>
  new Set(
    mapLabels(fitMap({ bounds: MAP.bounds, width, height }, at), measure, here).map((l) => l.name),
  )

const majors = PLACES.filter((p) => p.major).map((p) => p.name)
/** The player at the start, in a district (Monzone's station) that names no place, so no name goes first. */
const START = districtAt(MAP.spawns.player.x, MAP.spawns.player.y).name

test("the whole map fitted names every town on every screen, and every asked-for place and most villages at 1920 × 1080", () => {
  // Bagnone's part (issue #22) made the map 34.5 km tall, from 21.5: fitted on a smaller screen it
  // no longer names every village (the lower Val di Magra's strip by its west edge first), and the
  // user chose that the names come with the zoom (the next test) rather than smaller labels. The
  // Cisa's part made it 43.5 km, from 34.5: at 1920 × 1080 too, 9 of the 61 villages come with the
  // zoom (Ponte di Arcola, Piano di Follo, Caprigliola, Baccano, Ceparana, Mezzana, Piano di
  // Valeriano, La Serra and Vezzano Superiore), and the asked-for places, placed with the villages
  // (`ASKED`), stay named: Colognola and Campiglione found no side free without it.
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
  assert.deepEqual(majors.filter((name) => !drawn.has(name)).toSorted(), [
    "Baccano",
    "Caprigliola",
    "Ceparana",
    "La Serra",
    "Mezzana",
    "Piano di Follo",
    "Piano di Valeriano",
    "Ponte di Arcola",
    "Vezzano Superiore",
  ])
  for (const name of ASKED) assert.ok(drawn.has(name), `${name} at 1920x1080`)
})

test("zoomed in on it, the full map names every village and asked-for place the fitted map leaves out: three times the fit at 1280 × 720 and 1280 × 800, six times on a phone", () => {
  // The Cisa's part made the map 43.5 km tall: twice the fit still misses Piano di Valeriano at
  // 1280 × 720 and Ponzano Superiore at 1280 × 800, so the zoom is three times, the factor the user
  // accepted for the coast's part (issue #21); the phone's six names them all.
  for (const [width, height, zoom] of [
    [1280, 720, 3],
    [1280, 800, 3],
    [844, 390, 6],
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

test("at 1920 × 1080 every name the full map draws stays inside the room within the margins", () => {
  // Where the frame alone leaves out a town or a village, their names may slide out of the frame to
  // the room's sides (labels.ts); at 1920 × 1080 eight of the lower Val di Magra's do since
  // Bagnone's part, none past the room.
  const fit = fitMap({ bounds: MAP.bounds, width: 1920, height: 1080 }),
    { room } = fit
  for (const l of mapLabels(fit, measure))
    assert.ok(l.box.x0 >= room.x0 && l.box.x1 <= room.x1, l.name)
})

test("two places of one name far apart are two places on the full map: Sarzana's village Castello, Bagnone's hamlet and Comano's, Aulla's Groppo and Bagnone's", () => {
  const at = (name: string) =>
    PLACES.filter((p) => p.name === name)
      .map((p) => [Math.round(p.x), Math.round(p.y), p.major] as const)
      .sort((a, b) => a[0] - b[0])
  // OSM place nodes 6822457806 (village), 6780646610 (hamlet) and 2598570856 (Comano's hamlet, 11.4
  // km from Bagnone's), 26.2 km apart at the farthest (the village's and Comano's); Groppo's
  // 1445480636 and Bagnone's hamlet. OSM's two Argigliano nodes, 198 m apart, stay one place.
  assert.deepEqual(at("Castello"), [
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
