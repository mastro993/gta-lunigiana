import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { districtAt, inPlay, MAP } from "../../sim/map/index.ts"
import { fitMap, wholeMap } from "../map-view.ts"
import { makeWorldMap, mapLabels, PLACES } from "../worldmap.ts"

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
  const labels = mapLabels(fit, (text, size) => (text.length * 1229 * size) / 2048)
  assert.ok(labels.some((l) => l.name === "Gragnola"))
  for (const l of labels) {
    assert.ok(l.dotX >= frame.x0 && l.dotX <= frame.x1, l.name)
    assert.ok(l.dotY >= frame.y0 && l.dotY <= frame.y1, l.name)
    assert.ok(l.box.x0 >= frame.x0 && l.box.x1 <= frame.x1, `${l.name} across`)
  }
  const whole = new Set(
    mapLabels(fitMap(screen, wholeMap(MAP.bounds)), (t, s) => (t.length * 1229 * s) / 2048).map(
      (l) => l.name,
    ),
  )
  assert.ok(labels.some((l) => !whole.has(l.name)))
})

test("the whole map's names stay inside the room within the margins across, a hamlet's or a peak's inside the frame", () => {
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [844, 390],
  ] as const) {
    const fit = fitMap({ bounds: MAP.bounds, width, height }),
      { frame, room } = fit
    for (const l of mapLabels(fit, (text, size) => (text.length * 1229 * size) / 2048)) {
      const within = l.place.major ? room : frame
      assert.ok(l.box.x0 >= within.x0 && l.box.x1 <= within.x1, `${l.name} at ${width}x${height}`)
    }
  }
})

test("the full map's canvases take no letter-spacing from the HUD, so Chrome lays the names out as wide as the tests measure them", () => {
  // Chrome measures and draws a canvas's text with the canvas's CSS letter-spacing; #hud's 0.06em
  // made each name 0.9 px a letter wider than Courier New's 0.6 em the tests measure (93.0 px for
  // BASTREMOLI at 14 px, not 84.0), so the game named fewer places than the tests check: at
  // 1280 × 720 it left out Valeriano, Ceparana and Piano di Valeriano.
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
    url = new URL("https://map.test/"),
    map = makeWorldMap(document, { overview: url, tileUrl: () => url })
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
