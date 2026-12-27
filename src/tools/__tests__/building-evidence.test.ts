import assert from "node:assert/strict"
import { test } from "node:test"

import { ctrClaim, dbtClaim, osmClaim, osmSign, poiClaim, settled } from "../building-evidence.ts"

test("settled: a named use beats a class, a class a generic claim, whatever the source; within a level the survey's, which comes first", () => {
  // OSM's Carabinieri over the NC5's industrial use in Sarzana, its town halls over the CTR's social one.
  assert.equal(settled(["industrial", "police"]), "police")
  assert.equal(settled(["civic", "town-hall", "civic"]), "town-hall")
  assert.equal(settled(["home", "condominio"]), "condominio")
  assert.equal(settled(["industrial", "commercial"]), "industrial")
  assert.equal(settled(["school", "police"]), "school")
  assert.equal(settled(["minor", "house"]), "minor")
})

test("ctrClaim: the code, a civil building's and a shed's refined by the use, and a disused one", () => {
  const claims = (code: string, uses: ReadonlyArray<string>) =>
    uses.map((use) => ctrClaim(code, use)?.claim)
  assert.deepEqual(claims("0201", ["", "101", "102", "103", "104", "105", "106", "107"]), [
    "home",
    "home",
    "civic",
    "civic",
    "industrial",
    "shops",
    "mixed",
    "home",
  ])
  assert.deepEqual(claims("0202", ["", "104", "102", "105"]), [
    "industrial",
    "industrial",
    "civic",
    "commercial",
  ])
  assert.equal(ctrClaim("0203", "105")?.claim, "worship") // its code says more than its use
  assert.deepEqual(ctrClaim("0202", "107"), { claim: "industrial", disused: true })
  assert.equal(ctrClaim("0208"), undefined) // a canopy
})

test("dbtClaim: the building's state, type and use or the minor building's type, the first rule that holds", () => {
  const building = (a: Readonly<Record<string, string>>) =>
    dbtClaim({ edifc_ty: "01", edifc_uso: "01", edifc_stat: "03", edi_min_ty: "-", ...a })?.claim
  const minor = (ty: string) =>
    dbtClaim({ edifc_ty: "-", edifc_uso: "-", edifc_stat: "-", edi_min_ty: ty })?.claim
  assert.equal(building({ edifc_stat: "01", edifc_ty: "11" }), "construction") // the state first
  assert.equal(building({ edifc_stat: "02", edifc_uso: "-900091" }), "ruin")
  assert.equal(minor("06"), "ruin") // archaeological
  // A bell tower is a place of worship by its use (05) too, as all 44 of Pontremoli's are.
  assert.equal(building({ edifc_ty: "07", edifc_uso: "05" }), "bell-tower")
  assert.equal(minor("05"), "tower") // a tower or a gate
  assert.equal(building({ edifc_ty: "10" }), "castle")
  for (const ty of ["06", "11", "22"]) assert.equal(building({ edifc_ty: ty }), "worship", ty)
  assert.equal(building({ edifc_uso: "05" }), "worship") // an oratory
  assert.equal(minor("18"), "worship") // a chapel
  for (const [uso, claim] of [
    // 0603, rail services, is the NC5's for a station's other buildings (nc5.ts).
    ["0603", "station"],
    ["060301", "station"],
    ["060304", "station"],
    ["060302", "industrial"], // a rail depot
    ["0301", "hospital"],
    ["0303", "school"],
    ["0306", "police"],
    ["0304", "civic"],
    ["02", "civic"],
    ["10", "civic"],
    ["07", "commercial"],
    ["080206", "substation"],
    ["0804", "industrial"],
    ["0902", "barn"], // a cowshed
    ["01", "home"],
  ] as const)
    assert.equal(building({ edifc_uso: uso }), claim, uso)
  assert.equal(building({ edifc_ty: "95", edifc_uso: "09" }), "barn") // the NC5's farm building
  for (const [ty, claim] of [
    ["04", "villa"],
    ["05", "row-house"],
    ["08", "industrial"],
    ["09", "barn"],
    ["01", "home"],
    ["03", "home"],
  ] as const)
    assert.equal(building({ edifc_ty: ty }), claim, ty)
  assert.equal(minor("07"), "garage")
  for (const ty of ["14", "17"]) assert.equal(minor(ty), undefined, ty) // open at the sides
  for (const ty of ["01", "04", "13", "-900095"]) assert.equal(minor(ty), "minor", ty)
  assert.deepEqual(dbtClaim({ edifc_uso: "1201" }), { claim: "home", sign: "hotel" })
  assert.deepEqual(dbtClaim({ edifc_uso: "1203" }), { claim: "home" }) // a camp site's cabin
  assert.deepEqual(dbtClaim({}), { claim: "home" })
})

test("osmClaim: a footprint's named uses before its building value, a home where the tags say nothing; a point of interest gives a use alone", () => {
  assert.equal(osmClaim({ building: "yes" }), "home")
  assert.equal(osmClaim({ building: "yes", amenity: "townhall" }), "town-hall")
  assert.equal(osmClaim({ building: "house", amenity: "school" }), "school")
  assert.equal(osmClaim({ building: "commercial", amenity: "police" }), "police")
  assert.equal(osmClaim({ building: "yes", historic: "castle" }), "castle")
  assert.equal(osmClaim({ building: "church", ruins: "yes" }), "ruin")
  assert.equal(osmClaim({ building: "church", ruins: "no" }), "worship")
  assert.equal(osmClaim({ building: "yes", power: "substation" }), "substation")
  assert.equal(osmClaim({ building: "terrace" }), "terrace")
  assert.equal(osmClaim({ building: "supermarket" }), "commercial")
  // nobody lives in these, none of them a class of its own
  assert.equal(osmClaim({ building: "grandstand" }), "civic")
  assert.equal(osmClaim({ building: "parking" }), "industrial")
  assert.equal(osmClaim({ building: "mosque" }), "worship")
  assert.equal(poiClaim({ amenity: "police" }), "police")
  assert.equal(poiClaim({ shop: "supermarket" }), undefined)
})

test("osmSign: a named trade, any other shop a shop, a vacant one none", () => {
  assert.equal(osmSign({ amenity: "pharmacy", shop: "chemist" }), "pharmacy")
  assert.equal(osmSign({ amenity: "restaurant" }), "bar")
  assert.equal(osmSign({ shop: "tobacco" }), "tobacco")
  assert.equal(osmSign({ shop: "bakery" }), "shop")
  assert.equal(osmSign({ shop: "vacant" }), undefined)
  assert.equal(osmSign({ building: "yes" }), undefined)
})
