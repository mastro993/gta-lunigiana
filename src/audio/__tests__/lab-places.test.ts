import assert from "node:assert/strict"
import { test } from "node:test"

import { GRAGNOLA, STATION } from "../director/testing.ts"
import { PLACES } from "../lab-forms.ts"
import { echoesAt, streetAt } from "../places.ts"

test("the audition page's street and valley are the map's own: Gragnola's enclosure, the faces round Monzone station", () => {
  assert.equal(PLACES.street.street, streetAt(GRAGNOLA.x, GRAGNOLA.y))
  const faces = echoesAt(STATION.x, STATION.y)
  assert.equal(PLACES.valley.street, streetAt(STATION.x, STATION.y))
  assert.equal(PLACES.valley.echoes.length, faces.length)
  for (const [i, face] of faces.entries()) {
    const shown = PLACES.valley.echoes[i]!
    for (const key of ["delay", "loss", "dx", "dy"] as const)
      assert.ok(
        Math.abs(shown[key] - face[key]) < 0.1,
        `${key}: ${shown[key]} against ${face[key]}`,
      )
  }
})
