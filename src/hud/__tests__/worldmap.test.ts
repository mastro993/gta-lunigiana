import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { mapForSearch } from "../../maps.ts"
import { districtAt, inPlay, MAP } from "../../sim/map/index.ts"
import { nameWidth } from "../map-font.ts"
import { fitMap, wholeMap } from "../map-view.ts"
import { ASKED, makeWorldMap, mapLabels, outlined, PLACES } from "../worldmap.ts"

test("places: the villages, hamlets and peaks the user asked for, one place each, each in play and in the HUD district of its name", () => {
  // worldmap.map-test.ts checks that the full map draws them, and that two places of one name far
  // apart are two.
  for (const name of [
    "Monzone",
    "Equi Terme",
    "Gragnola",
    "Colognola",
    "Campiglione",
    "Viano",
    "Vinca",
    "Ugliancaldo",
    "Tenerano",
    "Monte Sagro",
    "Pizzo d'Uccello",
  ])
    assert.equal(PLACES.filter((p) => p.name === name).length, 1, name)
  assert.ok(
    PLACES.filter((p) => p.major)
      .map((p) => p.name)
      .includes("Gragnola"),
    "Gragnola is a village (big label)",
  )
  assert.ok(PLACES.every((p) => inPlay(p.x, p.y)))
  // Every place sits in the HUD district of the same name, so the map and the HUD agree.
  for (const name of [
    "Equi Terme",
    "Gragnola",
    "Colognola",
    "Campiglione",
    "Viano",
    "Vinca",
    "Ugliancaldo",
    "Tenerano",
    "Monte Sagro",
    "Pizzo d'Uccello",
  ]) {
    const p = PLACES.find((q) => q.name === name)!
    assert.equal(districtAt(p.x, p.y).name, name)
  }
})

test("zoomed in, the map names only the places on its frame, inside it, and names some the whole map leaves out", () => {
  const screen = { bounds: MAP.bounds, width: 1280, height: 720 }
  const p = PLACES.find((q) => q.name === "Gragnola")!
  const fit = fitMap(screen, { zoom: 8, x: p.x, y: p.y }),
    { frame } = fit
  const labels = mapLabels(fit)
  assert.ok(labels.some((l) => l.name === "Gragnola"))
  for (const l of labels) {
    assert.ok(l.x >= frame.x0 && l.x <= frame.x1, l.name)
    assert.ok(l.y >= frame.y0 && l.y <= frame.y1, l.name)
    assert.ok(l.box.x0 >= frame.x0 && l.box.x1 <= frame.x1, `${l.name} across`)
  }
  const whole = new Set(mapLabels(fitMap(screen, wholeMap(MAP.bounds))).map((l) => l.name))
  assert.ok(labels.some((l) => !whole.has(l.name)))
})

test("the whole map's names stay inside the room within the margins across", () => {
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [844, 390],
  ] as const) {
    const fit = fitMap({ bounds: MAP.bounds, width, height }),
      { frame, room } = fit
    for (const l of mapLabels(fit)) {
      const within = l.place.major ? room : frame
      assert.ok(l.box.x0 >= within.x0 && l.box.x1 <= within.x1, `${l.name} at ${width}x${height}`)
    }
  }
})

test("as on a game's map, the names come with the zoom: the towns alone zoomed out, the villages and the asked-for places from 1 km 30 px, the hamlets and peaks from 1 km 80 px, the player's place at any zoom", () => {
  const screen = { bounds: MAP.bounds, width: 1280, height: 720 }
  const p = PLACES.find((q) => q.name === "Gragnola")!
  /** The names' ranks drawn at `scale` px/m, zoomed on Gragnola, for a player in `here`. */
  const at = (scale: number, here?: string) => {
    const fit = fitMap(screen, { zoom: scale / fitMap(screen).scale, x: p.x, y: p.y })
    return mapLabels(fit, here)
  }
  // Cities and towns are ranks 0 and 1, villages 2, hamlets 3 and peaks 4 (`RANKS`).
  assert.ok(at(0.029).every((l) => l.place.rank <= 1))
  const middle = at(0.031)
  assert.ok(middle.some((l) => l.place.rank === 2))
  assert.ok(middle.every((l) => l.place.rank <= 2 || ASKED.has(l.name)))
  assert.ok(at(0.081).some((l) => l.place.rank === 3))
  const hamlet = PLACES.find((q) => q.rank === 3 && !ASKED.has(q.name))!
  assert.ok(
    mapLabels(fitMap(screen), hamlet.name).some((l) => l.name === hamlet.name),
    `${hamlet.name}, the player's place, named on the whole map`,
  )
})

test("the full map's canvases take no letter-spacing from the HUD, so Chrome lays the names out as wide as the tests measure them", () => {
  // Chrome measures and draws a canvas's text with the canvas's CSS letter-spacing; #hud's 0.06em
  // made each name 0.9 px a letter wider than the tests measured it (93.0 px for BASTREMOLI at
  // 14 px, not 84.0), so the game named fewer places than the tests check: at 1280 × 720 it left
  // out Valeriano, Ceparana and Piano di Valeriano.
  const css = readFileSync(new URL("../hud.css", import.meta.url), "utf8")
  const rule = /#hud-map canvas\s*\{([^}]*)\}/.exec(css)?.[1] ?? ""
  assert.match(rule, /letter-spacing:\s*(0(px|em)?|normal)\s*;/)
})

/** A page with the full map's markup, closed, and canvases that draw nothing; `marker` is the player marker's class list, "" while it shows. */
const mapPage = () => {
  const classes = new Set<string>()
  const canvas = () => ({
    getContext: () => null,
    classList: {
      toggle: (name: string) => void (classes.delete(name) || classes.add(name)),
      remove: (name: string) => void classes.delete(name),
    },
  })
  const root = Object.assign(new EventTarget(), {
    hidden: true,
    clientWidth: 1280,
    clientHeight: 720,
    prepend: () => {},
    focus: () => {},
  })
  const nodes: Record<string, unknown> = { "hud-map": root, "hud-map-here": {} }
  const document = {
    defaultView: Object.assign(new EventTarget(), { devicePixelRatio: 1 }),
    getElementById: (id: string) => nodes[id] ?? null,
    createElement: canvas,
  }
  return { document: document as unknown as Document, marker: () => [...classes].join(" ") }
}

// Regression: a CSS animation blinked the marker, and the page drew every frame of the screen for it.
test("the player marker shows for half a second and hides for half a second while the map is open, on a timer that goes with it", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] })
  t.mock.method(globalThis, "fetch", () => Promise.reject(new Error("offline")))
  const { document, marker } = mapPage(),
    map = makeWorldMap(document, mapForSearch(""))
  const blinks = (count: number) =>
    Array.from({ length: count }, () => {
      t.mock.timers.tick(500)
      return marker()
    })
  map.show(0, 0, 0)
  assert.equal(marker(), "", "shown as the map opens")
  t.mock.timers.tick(499)
  assert.equal(marker(), "")
  t.mock.timers.tick(1)
  assert.equal(marker(), "off")
  assert.deepEqual(blinks(3), ["", "off", ""])
  t.mock.timers.tick(250)
  map.show(0, 0, 0) // the pixel ratio changed: painted again, in step
  t.mock.timers.tick(250)
  assert.equal(marker(), "off")
  map.hide()
  assert.equal(marker(), "")
  assert.deepEqual(blinks(3), ["", "", ""], "no timer while the map is closed")
  map.show(0, 0, 0)
  assert.deepEqual(blinks(2), ["off", ""])
  map.hide()
})

test("as on a game's map, a name stands centred on its place, with no dot, as wide as the names' font measures it", () => {
  const p = PLACES.find((q) => q.name === "Gragnola")!
  const fit = fitMap({ bounds: MAP.bounds, width: 1280, height: 720 }, { zoom: 8, x: p.x, y: p.y })
  const l = mapLabels(fit).find((q) => q.name === "Gragnola")!
  assert.deepEqual(
    [(l.box.x0 + l.box.x1) / 2, (l.box.y0 + l.box.y1) / 2].map((v) => v.toFixed(6)),
    [l.x, l.y].map((v) => v.toFixed(6)),
  )
  assert.ok(Math.abs(l.box.x1 - l.box.x0 - nameWidth("Gragnola", l.look.size) - 4) < 1e-9)
})

test("every place the full map names is spelled in characters the names' font's table holds", () => {
  const table =
    " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿ’–"
  const strays = PLACES.flatMap((p) =>
    Array.from(p.name)
      .filter((c) => !table.includes(c))
      .map((c) => `${p.name}: ${c}`),
  )
  assert.deepEqual(strays, [])
})

test("a name is drawn no wider than the names' font measures it, so in a fallback face it is squeezed into its room, not over another's", () => {
  const drawn: Array<[string, number | undefined]> = []
  const ctx = {
    strokeStyle: "",
    fillStyle: "",
    strokeText: (text: string, _x: number, _y: number, most?: number) => drawn.push([text, most]),
    fillText: (text: string, _x: number, _y: number, most?: number) => drawn.push([text, most]),
  } as unknown as CanvasRenderingContext2D
  outlined(ctx, "Gragnola", 0, 0, nameWidth("Gragnola", 15), 0xffffff)
  assert.deepEqual(drawn, [
    ["Gragnola", nameWidth("Gragnola", 15) + 0.5],
    ["Gragnola", nameWidth("Gragnola", 15) + 0.5],
  ])
})
