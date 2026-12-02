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
