// The modern homes and the coast on the real map (issue #164, docs/specs/building-types.md): the
// villette spots show each detail, the seafront its stabilimenti and white villas, and no balcony
// holds a street lantern or lies over a road.
import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing } from "../../../sim/collide.ts"
import type { Building } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { centroid } from "../../../tools/geometry.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { PALETTE } from "../../palette.ts"
import type { StreetLamp } from "../../sky/lamp-places.ts"
import { streetLampOf } from "../../sky/lamps.ts"
import { fittingsOf } from "../details.ts"
import { lookOf } from "../recipes.ts"
import { overRoad, stripOf } from "../room.ts"
import { towardSea } from "../seaside.ts"
import { detailsOf, facesOf } from "./shapes.ts"

const { buildings: BUILDINGS, lamps: LAMPS } = wholeMap()
const HOMES: ReadonlySet<Building["type"]> = new Set<Building["type"]>([
  "villa",
  "villetta",
  "row-house",
  "palazzina",
  "condominio",
])

test("round Sarzana's and Aulla's villette spots some homes have a balcony, a garage, roller shutters, leaves, a chimney, and some none", (t) => {
  for (const [name, x, y] of [
    ["Sarzana", -14325, -4575],
    ["Aulla", -12675, 6525],
  ] as const) {
    const near = BUILDINGS.filter((b) => {
      const [cx, cy] = centroid(b.outer)
      return HOMES.has(b.type) && b.annexOf === undefined && Math.hypot(cx - x, cy - y) <= 150
    })
    const seen = new Map<string, number>(),
      count = (what: string, has: boolean) => {
        const key = has ? what : `no ${what}`
        seen.set(key, (seen.get(key) ?? 0) + 1)
      }
    for (const b of near) {
      const look = lookOf(b),
        { balconies, frontage } = fittingsOf(b, look)
      count("balcony", balconies.length > 0)
      count("garage", frontage?.fill === "garage" && frontage.bays.length > 0)
      count("roller shutters", look.shutterHex === PALETTE.rollerShutter)
      count("chimney", look.chimneys > 0)
    }
    t.diagnostic(`${name}: ${near.length} homes, ${JSON.stringify(Object.fromEntries(seen))}`)
    for (const what of ["balcony", "garage", "roller shutters", "chimney"])
      for (const key of [what, `no ${what}`]) assert.ok((seen.get(key) ?? 0) > 0, `${name}: ${key}`)
  }
})

test("the coast has stabilimenti with cabins, half of those with a wall to the sea a veranda, and white villas and villette with terraces", (t) => {
  const clubs = BUILDINGS.filter((b) => b.type === "beach-club"),
    fitted = clubs.map((b) => ({ b, club: fittingsOf(b, lookOf(b)).club! })),
    cabins = fitted.filter(({ club }) => club.cabins.length > 0),
    toSea = fitted.filter(({ club }) => club.veranda !== undefined),
    // Its canvas is the one slope over a club's walls.
    verandas = toSea.filter(({ b }) =>
      facesOf(detailsOf(b)).some(({ up }) => up > 0.5 && up < 0.9999),
    )
  t.diagnostic(
    `${clubs.length} clubs: ${cabins.length} with cabins, ${toSea.length} with a wall to the sea, ${verandas.length} with a veranda`,
  )
  assert.ok(clubs.length > 100 && cabins.length > 0.75 * clubs.length)
  assert.ok(verandas.length > 0.5 * toSea.length)
  const villas = BUILDINGS.filter(
      (b) =>
        (b.type === "villa" || b.type === "villetta") &&
        towardSea(b.outer[0]!, b.outer[1]!) !== undefined,
    ),
    terraces = villas.filter((b) => lookOf(b).terrace)
  t.diagnostic(`${villas.length} villas and villette by the sea, ${terraces.length} with a terrace`)
  assert.ok(villas.length > 300 && terraces.length > 0.2 * villas.length)
})

test("an annex by the edge of the seaside looks as its house does", () => {
  const mains = new Map(BUILDINGS.filter((b) => b.annexOf === undefined).map((b) => [b.id, b]))
  let some = 0
  for (const b of BUILDINGS) {
    const house = b.annexOf === undefined ? undefined : mains.get(b.annexOf)
    if (house === undefined || (b.type !== "villa" && b.type !== "villetta")) continue
    if (house.disused !== b.disused) continue
    assert.equal(lookOf(b).wallHex, lookOf(house).wallHex, `${b.id} of ${house.id}`)
    some++
  }
  assert.ok(some > 1000, `${some} annexes`)
})

// Regression: an awning stood inside the penthouse a survey draws as a building of its own on the same roof.
test("no terrace's awning stands in another building", (t) => {
  let some = 0
  for (const b of BUILDINGS) {
    const look = lookOf(b)
    if (!look.terrace || b.annexOf !== undefined) continue
    const cloth = facesOf(detailsOf(b)).filter(
      ({ at, up }) => up > 0.99 && Math.abs(at[1]! - look.eave - 2.35) < 1e-6,
    )
    if (cloth.length > 0) some++
    for (const { at } of cloth)
      for (const k of [0, 3, 6]) {
        const [x, y] = [at[k]!, -at[k + 2]!]
        buildingsIn(x, y, x, y, (_i, n) =>
          assert.ok(n.id === b.id || !pointInRing(x, y, n.outer), `${b.type} ${b.id}: in ${n.id}`),
        )
      }
  }
  t.diagnostic(`${some} awnings`)
  assert.ok(some > 1000)
})

// Regression: the bracket over a lantern stood through a slab, 0.42 m over the lantern's middle.
test("no street lantern or its bracket hangs in a balcony", (t) => {
  const cells = new Map<string, Array<StreetLamp>>(),
    cellOf = (x: number, y: number) => `${Math.floor(x / 50)}_${Math.floor(y / 50)}`
  for (const lamp of LAMPS.map(streetLampOf)) {
    const key = cellOf(lamp.x, lamp.y)
    cells.set(key, [...(cells.get(key) ?? []), lamp])
  }
  let some = 0
  for (const b of BUILDINGS) {
    if (!HOMES.has(b.type)) continue
    for (const { wall, span, floor } of fittingsOf(b, lookOf(b)).balconies) {
      some++
      for (const dx of [-50, 0, 50])
        for (const dy of [-50, 0, 50])
          for (const lamp of cells.get(cellOf(wall.ax + dx, wall.ay + dy)) ?? []) {
            const x = lamp.x - wall.ax,
              y = lamp.y - wall.ay,
              s = x * wall.dx + y * wall.dy,
              out = x * wall.dy - y * wall.dx
            assert.ok(
              s < span[0] ||
                s > span[1] ||
                out < 0 ||
                out > 1.1 ||
                lamp.h + 0.42 < floor - 0.25 ||
                lamp.h > floor + 1,
              `${b.type} ${b.id}: a lantern in its balcony`,
            )
          }
    }
  }
  t.diagnostic(`${some} balconies`)
  assert.ok(some > 30_000)
})

// Regression: a road under a building's own wall was looked for from 0.4 m out alone.
test("no balcony lies over a road, at its wall either", () => {
  for (const b of BUILDINGS) {
    if (!HOMES.has(b.type)) continue
    for (const { wall, span } of fittingsOf(b, lookOf(b)).balconies)
      for (const out of [0, 0.2, 0.4, 0.7, 1.1])
        assert.ok(!overRoad(stripOf(wall, span, [out])), `${b.type} ${b.id}: a road ${out} m out`)
  }
})
