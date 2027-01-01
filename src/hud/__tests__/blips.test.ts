import assert from "node:assert/strict"
import { test } from "node:test"

import { BLIP_KINDS, blipKindOf, blips, blipsOf, paintBlip, placeBlips } from "../blips.ts"

test("a point of interest makes the blip of what it is: a station, fuel, a pharmacy, a bank or ATM, a post office, a castle or museum, a viewpoint, food and drink, any shop but a vacant one", () => {
  assert.equal(blipKindOf("railway=station"), "train")
  assert.equal(blipKindOf("railway=halt"), "train")
  assert.equal(
    blipKindOf("railway=stop"),
    undefined,
    "a stop position is a station's track, not a station",
  )
  assert.equal(blipKindOf("amenity=fuel"), "fuel")
  assert.equal(blipKindOf("amenity=pharmacy"), "health")
  assert.equal(blipKindOf("amenity=atm"), "bank")
  assert.equal(blipKindOf("amenity=post_office"), "post")
  assert.equal(blipKindOf("historic=castle"), "landmark")
  assert.equal(blipKindOf("tourism=museum"), "landmark")
  assert.equal(blipKindOf("tourism=viewpoint"), "view")
  assert.equal(blipKindOf("amenity=bar"), "food")
  assert.equal(blipKindOf("shop=bakery"), "shop")
  assert.equal(blipKindOf("shop=vacant"), undefined)
  assert.equal(blipKindOf("natural=tree"), undefined)
})

test("a place OSM maps as an area makes the blip its node would: a fuel station, a hospital, a restaurant, ruins, a castle, a museum, a viewpoint, a shop", () => {
  assert.equal(blipKindOf("area:fuel"), "fuel")
  assert.equal(blipKindOf("area:hospital"), "health")
  assert.equal(blipKindOf("area:bank"), "bank")
  assert.equal(blipKindOf("area:post_office"), "post")
  assert.equal(blipKindOf("area:restaurant"), "food")
  assert.equal(blipKindOf("area:ruins"), "landmark")
  assert.equal(blipKindOf("area:castle"), "landmark")
  assert.equal(blipKindOf("area:manor"), "landmark")
  assert.equal(blipKindOf("area:museum"), "landmark")
  assert.equal(blipKindOf("area:viewpoint"), "view")
  assert.equal(blipKindOf("area:shop"), "shop")
  assert.equal(blipKindOf("area:school"), undefined)
  assert.equal(blipKindOf("area:named"), undefined)
  assert.equal(blipKindOf("area:train_station"), undefined, "the station's node makes its blip")
})

test("the blips come the most important kinds first, each kind in the map's order", () => {
  const at = (kind: string, x: number) => ({ kind, x, y: 0 })
  assert.deepEqual(
    blipsOf([
      at("shop=bakery", 1),
      at("amenity=bar", 2),
      at("amenity=fuel", 3),
      at("natural=peak", 4),
      at("railway=station", 5),
      at("amenity=fuel", 6),
    ]).map((b) => `${b.kind} ${b.x}`),
    ["train 5", "fuel 3", "fuel 6", "food 2", "shop 1"],
  )
})

test("blips that would crowd are left out: one over a name or a blip drawn before it, discs that only touch kept", () => {
  const r = 8
  const points = [
    { x: 100, y: 100 },
    { x: 110, y: 100 }, // over the first
    { x: 116, y: 100 }, // touching the first: kept
    { x: 300, y: 300 }, // under a name
    { x: 500, y: 100 },
  ]
  assert.deepEqual(placeBlips(points, r, [{ x0: 280, x1: 340, y0: 290, y1: 310 }]), [0, 2, 4])
})

test("every kind's blip has a look of its own, a disc and a glyph, so the legend tells them apart", () => {
  const looks = BLIP_KINDS.map((kind) => {
    const colours: Array<string> = []
    let shapes = 0
    const g = new Proxy(
      {},
      {
        get: (_, key) =>
          key === "fill" || key === "stroke" || key === "fillRect" || key === "strokeRect"
            ? () => shapes++
            : () => {},
        set: (_, key, value) => {
          if (key === "fillStyle") colours.push(String(value))
          return true
        },
      },
    ) as unknown as CanvasRenderingContext2D
    paintBlip(g, kind, 0, 0, 8)
    assert.ok(shapes >= 3, `${kind}: a disc, its rim and a glyph`)
    return colours.slice(0, 2).join(" ")
  })
  assert.equal(new Set(looks).size, BLIP_KINDS.length, looks.join(", "))
})

test("Lunigiana's map has a blip of every kind", () => {
  const kinds = new Set(blips().map((b) => b.kind))
  assert.deepEqual(
    BLIP_KINDS.filter((kind) => !kinds.has(kind)),
    [],
  )
})
