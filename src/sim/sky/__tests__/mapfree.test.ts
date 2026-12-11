import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import { test } from "node:test"

/** A whole turn, rad. */
const TAU = 2 * Math.PI

// What the schema and the sky's pure modules load, recorded before anything imports them: none may decode the map, so a page
// that never loads monzone.bin (the audio lab) and the HUD's tests can use them.
const loaded = new Array<string>()
registerHooks({
  resolve: (specifier, context, next) => {
    const resolved = next(specifier, context)
    loaded.push(resolved.url)
    return resolved
  },
})

test("map-free: the schema, the train models and the sky's calendar, astronomy, place, climate, odds, plan, regimes, clock, local weather and readout load no map", async () => {
  const modules = [
    "../../schema.ts",
    "../regimes.ts",
    "../clock.ts",
    "../calendar.ts",
    "../astro.ts",
    "../place.ts",
    "../day.ts",
    "../climate.ts",
    "../odds.ts",
    "../plan.ts",
    "../local.ts",
    "../readout.ts",
    "../../rail/models.ts",
  ]
  for (const module of modules) await import(module)
  assert.ok(
    loaded.some((url) => url.endsWith("/sky/local.ts")),
    "the hook saw the imports",
  )
  assert.deepEqual(
    loaded.filter(
      (url) =>
        url.endsWith("/map/index.ts") ||
        url.endsWith("/map/source.ts") ||
        url.includes("/map/format/"),
    ),
    [],
  )
  const { place, REFERENCE_PLACE } = await import("../place.ts")
  assert.deepEqual(place(), REFERENCE_PLACE, "with no map, the reference site")
})

test("map-free: once the map is decoded the sky's place is the map's: its origin, and the floor and slope the build fitted, the reference site's", async () => {
  const { place, REFERENCE_PLACE } = await import("../place.ts")
  const { MAP } = await import("../../map/index.ts")
  const where = place()
  // The build fitted the place over the whole heightmap (MAP.place; place.map-test.ts fits it again).
  assert.deepEqual(where, { ...MAP.origin, ...MAP.place })
  // The shipped map is the reference site: the same origin, its floor and slope to the rounding the default keeps.
  assert.deepEqual(
    { lat: where.lat, lon: where.lon },
    { lat: REFERENCE_PLACE.lat, lon: REFERENCE_PLACE.lon },
  )
  // The slope's direction compared round the circle: Aulla's part turned it to −3.130 rad, 0.011
  // rad short of ±π, where a later part may tip its sign while hardly turning it (Sarzana's turned
  // it back to −2.911, Bagnone's to −2.519, Comano's to −2.477, Pontremoli's to −2.471, the
  // coast's, with it, to −2.458, the Cisa's, with them both, to −2.326 and Zeri's, with them all,
  // to −2.073, the floor down from 30.4 m to 4.3 with the coast's, up to 6.7 with the Cisa's and
  // to 10.1 with Zeri's).
  const turn = ((((where.downslope - REFERENCE_PLACE.downslope) % TAU) + TAU * 1.5) % TAU) - TAU / 2
  assert.ok(
    Math.abs(where.floor - REFERENCE_PLACE.floor) < 0.5 && Math.abs(turn) < 0.005,
    JSON.stringify(where),
  )
})
