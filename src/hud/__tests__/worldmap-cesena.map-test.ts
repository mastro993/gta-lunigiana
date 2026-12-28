import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { fitMap } from "../map-view.ts"
import { mapLabels, PLACES } from "../worldmap.ts"

test("the full map names Cesena as a city", () => {
  const city = PLACES.find((place) => place.name === "Cesena")
  assert.ok(city, "Cesena is missing from the full-map places")
  assert.ok(city.major, "Cesena must be a major place")
  assert.ok(MAP.pois.some((poi) => poi.name === "Cesena" && poi.kind === "place=city"))

  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [844, 390],
  ] as const) {
    const fit = fitMap({ bounds: MAP.bounds, width, height }),
      labels = mapLabels(fit, (text, size) => (text.length * 1229 * size) / 2048)
    assert.ok(
      labels.some((label) => label.name === "Cesena"),
      `Cesena's label is not drawn at ${width}x${height}`,
    )
  }
})

test("the Cesena map shows landmark names at street zoom, not at region zoom", () => {
  const names = [
    "Abbazia di Santa Maria del Monte",
    "Biblioteca Malatestiana",
    "Fontana Masini",
    "Orogel Stadium Dino Manuzzi",
    "Parcheggio Piazza Aguselli",
    "Piazza del Popolo",
    "Ponte Vecchio",
    "Rocca Malatestiana",
    "Stazione di Cesena",
    "Teatro Alessandro Bonci",
    "Teatro Verdi",
  ]
  const places = PLACES.filter((place) => names.includes(place.name))
  assert.deepEqual(places.map((place) => place.name).sort(), names)
  const overview = fitMap({ bounds: MAP.bounds, width: 1920, height: 1080 }),
    measure = (text: string, size: number) => (text.length * 1229 * size) / 2048
  assert.ok(mapLabels(overview, measure).every(({ name }) => !names.includes(name)))
  for (const { name, x, y } of places) {
    const zoom = 1,
      detail = {
        ...overview,
        scale: zoom,
        ox: 960 - (x - MAP.bounds.minX) * zoom,
        oy: 540 - (MAP.bounds.maxY - y) * zoom,
      }
    assert.ok(
      mapLabels(detail, measure).some((label) => label.name === name),
      `missing ${name}`,
    )
  }
})
