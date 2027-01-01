// The classifier's rules on hand-made buildings (docs/map.md, "Building types"); the golden set checks
// them on the real map (building-types.map-test.ts).
import assert from "node:assert/strict"
import { test } from "node:test"

import type { BuildingType } from "../../sim/map/building-types.ts"
import type { Claim, Evidence } from "../building-evidence.ts"
import { placesOf } from "../building-place.ts"
import { classify, type Piece, type Site, typeOf } from "../building-types.ts"
import type { Section } from "../census.ts"
import type { RoadF } from "../features.ts"
import { STONE_CORES } from "../stone-cores.ts"

/** A house of two storeys and 100 m² in a street of new ones, in no way special. */
const PLAIN: Site = {
  area: 100,
  shops: 0,
  storeys: 2,
  square: false,
  old: false,
  terraced: false,
  grounds: false,
  core: false,
  country: false,
  beach: false,
  wood: false,
}

test("typeOf: a generic home by its age, storeys, footprint and place, the first rule that holds", () => {
  const cases: ReadonlyArray<readonly [BuildingType, Partial<Site>]> = [
    ["villetta", {}],
    ["row-house", { terraced: true }],
    ["villetta", { terraced: true, area: 150 }],
    ["palazzina", { storeys: 3 }],
    ["palazzina", { storeys: 4, area: 400 }],
    ["condominio", { storeys: 5 }],
    ["condominio", { storeys: 3, area: 401 }],
    ["villa", { area: 250, grounds: true }],
    ["palazzina", { area: 250, grounds: true, storeys: 3 }], // a new block of three storeys standing alone
    ["borgo", { old: true }],
    ["tower-house", { old: true, storeys: 4, area: 80, square: true }],
    ["borgo", { old: true, storeys: 4, area: 80 }],
    ["palazzo", { old: true, storeys: 3, area: 250 }],
    ["villa", { old: true, storeys: 3, area: 250, grounds: true }],
    ["palazzo", { old: true, storeys: 3, area: 250, grounds: true, core: true }],
    ["farmhouse", { country: true }],
    ["farmhouse", { country: true, old: true }],
    ["beach-club", { beach: true, storeys: 1 }],
    ["villetta", { beach: true }],
  ]
  for (const [type, site] of cases)
    assert.equal(typeOf("home", { ...PLAIN, ...site }), type, JSON.stringify(site))
})

test("typeOf: a claim that names a type is it; worship, shops and minor buildings go by size and place", () => {
  assert.equal(typeOf("school", { ...PLAIN, old: true }), "school")
  assert.equal(typeOf("worship", { ...PLAIN, area: 59 }), "chapel")
  assert.equal(typeOf("worship", { ...PLAIN, area: 60 }), "church")
  assert.equal(typeOf("shops", { ...PLAIN, area: 600, shops: 600 }), "commercial")
  assert.equal(typeOf("shops", { ...PLAIN, area: 700, shops: 599, storeys: 3 }), "condominio")
  assert.equal(typeOf("shops", { ...PLAIN, old: true }), "borgo")
  assert.equal(typeOf("mixed", { ...PLAIN, storeys: 3 }), "palazzina")
  assert.equal(typeOf("minor", { ...PLAIN, area: 30, wood: true }), "metato")
  assert.equal(typeOf("minor", { ...PLAIN, area: 30 }), "shed")
  assert.equal(typeOf("minor", { ...PLAIN, area: 61, wood: true }), "shed")
})

/** A box's outline, counter-clockwise from its south-west corner: edges 0 south, 1 east, 2 north, 3 west. */
const box = (x: number, y: number, w: number, d: number) => [x, y, x + w, y, x + w, y + d, x, y + d]
let ids = 0
const piece = (
  outer: ReadonlyArray<number>,
  height: number | undefined,
  evidence: Partial<Evidence> & { readonly claim?: Claim } = {},
  over: Partial<Piece> = {},
): Piece => {
  const { claim = "home", ...rest } = evidence
  return {
    id: --ids,
    outer: [...outer],
    evidence: { claims: [claim], ...rest },
    ...(height === undefined ? {} : { height }),
    ...over,
  }
}
/** A street along y −6 past the test's houses, unnamed. */
const STREET: RoadF = {
  id: 1,
  cls: "residential",
  w: 5,
  surface: "asphalt",
  private: false,
  pts: [
    { x: -500, y: -6 },
    { x: 500, y: -6 },
  ],
}
/** A place in a settlement, off its towns. */
const NOWHERE = placesOf({
  areas: [],
  roads: [STREET],
  districts: [{ name: "Village", x: 0, y: 0, r: 1000, place: "village" }],
})
const types = (
  pieces: ReadonlyArray<Piece>,
  places = NOWHERE,
  roads: ReadonlyArray<RoadF> = [STREET],
) => classify(pieces, roads, places)

test("classify: a lower unit joined to a house three times its size is its annex and takes its type; units alike in size are houses of their own", () => {
  const house = piece(box(0, 0, 12, 12), 9),
    wing = piece(box(12, 0, 6, 6), 3),
    lean = piece(box(18, 0, 3, 3), 2.5) // joined to the wing alone
  const [h, w, l] = types([house, wing, lean])
  assert.deepEqual(
    [h!.type, w!.type, l!.type, h!.annexOf, w!.annexOf, l!.annexOf],
    ["palazzina", "palazzina", "palazzina", undefined, house.id, house.id],
  )
  // Its own walls keep their own height.
  assert.deepEqual([h!.h, w!.h, l!.h], [9, 3, 2.5])
  const row = types([
    piece(box(0, 0, 8, 10), 6),
    piece(box(8, 0, 8, 10), 5.6),
    piece(box(16, 0, 8, 10), 6),
  ])
  assert.deepEqual(
    row.map((b) => [b.type, b.annexOf]),
    [
      ["row-house", undefined],
      ["row-house", undefined],
      ["row-house", undefined],
    ],
  )
  // A garage against a house is a building of another family.
  const garage = piece(box(12, 0, 5, 5), 2.6, { claim: "garage" })
  assert.deepEqual(types([house, garage])[1], {
    type: "garage",
    shared: [3],
    front: 0,
    h: 2.6,
  })
})

// Pontremoli's DBT record RT0201020200441376 holds 33 units over 256 m, 6 to 24 m tall: a block of
// houses, which stood as one palazzo of 5,638 m².
test("classify: a survey record's lower, smaller unit is its house's annex, houses alike in size keep their own, and no annex reaches past the record", () => {
  const main = piece(box(0, 0, 10, 10), 6, { record: "R1" }),
    twin = piece(box(10, 0, 9.5, 10), 6, { record: "R1" }),
    porch = piece(box(19.5, 0, 4, 5), 3, { record: "R1" }),
    other = piece(box(-4, 0, 4, 5), 3, { record: "R2" })
  assert.deepEqual(
    types([main, twin, porch, other]).map((b) => b.annexOf),
    [undefined, undefined, twin.id, undefined],
  )
})

test("classify: a home is a row house beside another home, not beside its shed or its garage", () => {
  const home = piece(box(0, 0, 10, 10), 7)
  const beside = (claim: Claim) => types([home, piece(box(10, 0, 8, 10), 7, { claim })])[0]!.type
  assert.equal(beside("home"), "row-house")
  assert.equal(beside("mixed"), "row-house")
  for (const claim of ["minor", "garage", "barn", "ruin", "worship"] as const)
    assert.equal(beside(claim), "villetta", claim)
})

test("classify: the pieces a road cut a footprint into are one building, its largest first", () => {
  const id = -900,
    out = types([piece(box(0, 0, 10, 8), 9, {}, { id }), piece(box(14, 0, 30, 12), 9, {}, { id })])
  assert.deepEqual(
    out.map((b) => [b.type, b.annexOf]),
    [
      ["condominio", undefined], // 440 m² together
      ["condominio", undefined],
    ],
  )
})

test("classify: a home of no known height takes its levels, else its type's storeys: two, three over 400 m², one on the sand", () => {
  assert.deepEqual(
    types([
      piece(box(0, 0, 10, 10), undefined),
      piece(box(40, 0, 30, 15), undefined),
      piece(box(100, 0, 10, 10), undefined, {}, { levels: 5 }),
      piece(box(140, 0, 10, 4), undefined, { claim: "worship" }),
    ]).map((b) => [b.type, b.h]),
    [
      ["villetta", 6],
      ["condominio", 15],
      ["condominio", 15],
      ["chapel", 5],
    ],
  )
  const beach = placesOf({
    areas: [{ kind: "sand", rings: [box(-50, -50, 100, 100)] }],
    roads: [],
    districts: [{ name: "Village", x: 0, y: 0, r: 1000, place: "village" }],
  })
  assert.deepEqual(
    types([piece(box(0, 0, 20, 10), undefined)], beach).map((b) => [b.type, b.h]),
    [["beach-club", 3]],
  )
})

test("classify: a home on open land 150 m out of every settlement is a farmhouse, and a hut in the broadleaf wood off the roads a metato", () => {
  // 50 km east of every stone core.
  const at = (x: number, y: number, w: number, d: number) => box(50_000 + x, y, w, d)
  const lane: RoadF = {
    ...STREET,
    pts: [
      { x: 49_500, y: -6 },
      { x: 51_000, y: -6 },
    ],
  }
  const places = placesOf({
    areas: [{ kind: "forest", rings: [at(400, 0, 400, 400)] }],
    roads: [lane],
    districts: [
      { name: "Village", x: 50_000, y: 0, r: 100, place: "village" },
      { name: "A place name", x: 50_300, y: 10, r: 60 }, // a locality is no settlement
    ],
  })
  assert.deepEqual(
    types(
      [
        piece(at(290, 10, 10, 10), 6),
        piece(at(200, 10, 10, 10), 6), // 105 m out
        piece(at(600, 100, 10, 10), 6), // in the wood
        piece(at(500, 100, 6, 5), 4, { claim: "minor" }),
        piece(at(500, 10, 6, 5), 4, { claim: "minor" }), // by the lane
      ],
      places,
      [lane],
    ).map((b) => b.type),
    ["farmhouse", "villetta", "villetta", "metato", "shed"],
  )
})

test("classify: a home with more than 10 others within 100 m stands in a settlement, named or not, and is no farmhouse", () => {
  const nowhere = placesOf({ areas: [], roads: [], districts: [] })
  const hamlet = (homes: number) =>
    types(
      Array.from({ length: homes }, (_, k) =>
        piece(box(50_000 + 15 * (k % 4), 15 * Math.floor(k / 4), 9, 9), 6),
      ),
      nowhere,
      [],
    ).map((b) => b.type)
  assert.deepEqual(new Set(hamlet(11)), new Set(["farmhouse"]))
  assert.deepEqual(new Set(hamlet(12)), new Set(["villetta"]))
})

test("classify: old homes in a stone core, a shop front over shops and mixed use, disuse and a sign carried through", () => {
  const [cx, cy] = STONE_CORES[0]!
  const at = (dx: number, dy: number, w: number, d: number) => box(cx + dx, cy + dy, w, d)
  assert.deepEqual(
    types([
      piece(at(0, 0, 10, 8), 6, { claim: "mixed" }),
      piece(at(20, 0, 10, 8), 6, { claim: "shops", sign: "bar" }),
      piece(at(0, 20, 20, 15), 9, { disused: true }),
    ]).map(({ type, sign, disused }) => [type, sign, disused]),
    [
      ["borgo", "shopfront", undefined],
      ["borgo", "bar", undefined],
      ["palazzo", undefined, true],
    ],
  )
})

// Regression: two blocks of flats by Aulla were commercial, and housed nobody, for a small shop at their foot.
test("classify: a block of flats with a small shop annex stays flats, its shop front on the annex; shops from 600 m² together are commercial", () => {
  const block = piece(box(0, 0, 28, 20), 13),
    shop = piece(box(28, 0, 6, 8), 4, { claim: "shops" })
  assert.deepEqual(
    types([block, shop]).map(({ type, sign, annexOf }) => [type, sign, annexOf]),
    [
      ["condominio", undefined, undefined],
      ["condominio", "shopfront", block.id],
    ],
  )
  const market = piece(box(0, 0, 28, 20), 9, { claim: "shops" })
  assert.deepEqual(
    types([market, shop]).map(({ type, sign }) => [type, sign]),
    [
      ["commercial", undefined],
      ["commercial", undefined],
    ],
  )
})

test("classify: about a third of a town's blocks on a named street have a shop front, none in a village nor on an unnamed lane", () => {
  const blocks = Array.from({ length: 200 }, (_, k) => piece(box(20 * k - 2000, 0, 12, 12), 9)),
    street = {
      ...STREET,
      pts: [
        { x: -3000, y: -6 },
        { x: 3000, y: -6 },
      ],
    },
    named = { ...street, name: "Via Roma" },
    // The blocks' sidewalk, between them and the street.
    sidewalk: RoadF = {
      ...street,
      id: 2,
      cls: "path",
      w: 2,
      pts: street.pts.map(({ x }) => ({ x, y: -2 })),
    }
  const shops = (roads: ReadonlyArray<RoadF>, place: string) =>
    types(
      blocks,
      placesOf({
        areas: [],
        roads,
        districts: [{ name: "Town", x: 0, y: 0, r: 3000, place }],
      }),
      roads,
    ).filter((b) => b.sign === "shopfront").length
  const inTown = shops([named], "town")
  assert.ok(inTown > 40 && inTown < 80, `${inTown} of 200`)
  assert.equal(shops([named], "village"), 0)
  assert.equal(shops([street], "town"), 0)
  assert.equal(shops([sidewalk, named], "town"), inTown)
  assert.equal(shops([sidewalk, street], "town"), 0)
  // Behind a sidewalk, a main road's blocks keep their shop fronts with no name, and a trail number is none.
  const main: RoadF = { ...street, cls: "tertiary" }
  assert.equal(shops([sidewalk, main], "town"), shops([main], "town"))
  assert.equal(shops([{ ...sidewalk, name: "291" }], "town"), 0)
})

/** NOWHERE with the land cover `areas`, counted by the census as one section with `counts`. */
const counted = (counts: Partial<Section>, areas: Parameters<typeof placesOf>[0]["areas"] = []) =>
  placesOf({
    areas,
    roads: [STREET],
    districts: [{ name: "Village", x: 0, y: 0, r: 1000, place: "village" }],
    census: [
      {
        homes: 4,
        pre1946: 0,
        floors: [1, 1, 1, 1],
        rings: [box(-500, -500, 1000, 1000)],
        ...counts,
      },
    ],
  })

test("classify: a home no source measures stands as many floors as its census section's shares give it, and takes its type by them", () => {
  const homes = [60, 100, 140, 180].map((w, i) => piece(box(i * 40 - 80, 0, w / 10, 10), undefined))
  assert.deepEqual(
    types(homes, counted({})).map(({ type, h }) => [type, h]),
    [
      ["villetta", 3],
      ["villetta", 6],
      ["palazzina", 9],
      ["palazzina", 12],
    ],
  )
  // Four floors or more: a block of flats keeps its type's five.
  const block = piece(box(0, 0, 30, 20), undefined)
  assert.deepEqual(
    types([block], counted({ floors: [0, 0, 0, 1] })).map(({ type, h }) => [type, h]),
    [["condominio", 15]],
  )
})

test("classify: the census moves no height a source gives, and no building but a generic home", () => {
  const tall = counted({ floors: [0, 0, 0, 1] })
  assert.equal(types([piece(box(0, 0, 10, 10), 6)], tall)[0]!.h, 6)
  assert.equal(types([piece(box(0, 0, 10, 10), undefined, {}, { levels: 2 })], tall)[0]!.h, 6)
  for (const claim of ["school", "villetta", "minor"] as const)
    assert.deepEqual(
      types([piece(box(0, 0, 10, 10), undefined, { claim })], tall),
      types([piece(box(0, 0, 10, 10), undefined, { claim })]),
      claim,
    )
  const shops = () => piece(box(0, 0, 30, 30), undefined, { claim: "shops" })
  assert.deepEqual(types([shops()], tall)[0]!.h, types([shops()])[0]!.h)
})

test("classify: a house of one floor by the census is no beach club for the sand before it, as it is for the sand under it", () => {
  const sand = [{ kind: "sand" as const, rings: [box(-50, -50, 100, 100)] }],
    low = counted({ floors: [1, 0, 0, 0] }, sand),
    at = (x: number) =>
      types([piece(box(x, 0, 10, 10), undefined)], low).map(({ type, h }) => [type, h])
  assert.deepEqual(at(60), [["villetta", 3]])
  assert.deepEqual(at(0), [["beach-club", 3]])
})

test("classify: where six homes in ten of a census section were built before 1946, its homes are old", () => {
  const home = piece(box(0, 0, 10, 10), undefined)
  assert.equal(types([home], counted({ pre1946: 3, floors: [0, 1, 0, 0] }))[0]!.type, "borgo")
  assert.equal(types([home], counted({ pre1946: 2, floors: [0, 1, 0, 0] }))[0]!.type, "villetta")
})
