// The building types on the real maps (issue #159, docs/map.md "Building types"): the golden set,
// buildings whose kind is known from the sources, or from the orthophoto where only the inference
// says it, each found by a point in its footprint; the old homes against the dated footprints (issue #161)
// and, where none reaches, the stone cores and the census sections; Cesena,
// whose homes' age and floors are the census's; and the shared walls and fronts on the outlines the map
// holds. A golden point on no building fails: move it onto its building, never to another.
import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"

import { BUILDING_TYPES, type BuildingType, isHome } from "../../sim/map/building-types.ts"
import { type Building, MAP } from "../../sim/map/index.ts"
import { mostlyOld, readCensus, sectionsAt } from "../census.ts"
import { centroid, pointInRing } from "../geometry.ts"
import { readWholeMap, wholeMap } from "../map-file.ts"
import { censusPath } from "../region.ts"
import { STONE_CORES } from "../stone-cores.ts"
import { stood } from "./stood.ts"
import { builtTestMaps } from "./test-maps.ts"

const WHOLE = wholeMap()

/** Each golden building: its name, a point in it, and its type, sign or disuse. */
const GOLDEN: ReadonlyArray<
  readonly [
    name: string,
    x: number,
    y: number,
    is: BuildingType | Partial<Pick<Building, "sign" | "disused">>,
  ]
> = [
  // what the sources say
  ["Sarzana's cathedral", -13402, -5505, "church"],
  ["Pontremoli's Santa Maria del Popolo", -19741, 24011, "church"],
  ["Pontremoli's Campanone", -19768, 23968, "bell-tower"],
  ["the Fortezza di Sarzanello", -12701, -5173, "castle"],
  ["the Castello di Monti", -10066, 9906, "castle"],
  ["the Municipio at (-14307, 8449)", -14307, 8449, "town-hall"],
  ["Pontremoli's town hall", -19725, 23959, "town-hall"],
  ["Santo Stefano di Magra's town hall", -17186, 73, "town-hall"],
  ["a school in Sarzana", -13267, -5075, "school"],
  ["a school in Pontremoli", -20384, 23899, "school"],
  ["Marina di Carrara's Istituto Nautico", -7886, -13015, "school"],
  ["Sarzana's Carabinieri", -14303, -6111, "police"],
  ["Marina di Carrara's Carabinieri", -8007, -13089, "police"],
  ["Sarzana's hospital", -14493, -4498, "hospital"],
  ["Pontremoli's post office", -19975, 23712, { sign: "post" }],
  ["Aulla's station", -12769, 5324, "station"],
  ["Equi Terme's station", 1893, 931, "station"],
  ["a shed by Sarzana", -15377, -2379, "industrial"],
  ["a farm building", -1737, 5892, "barn"],
  ["a building the CTR says is out of use", -14692, 14832, { disused: true }],
  ["a ruin", -16984, 20306, "ruin"],
  ["OSM's apartments by Santo Stefano", -17867, 1025, "condominio"],
  ["Villa Dosi Delfini", -20285, 24664, "villa"],
  ["the Centro Commerciale La Fabbrica", -17055, -669, "commercial"],
  // what the classifier infers
  ["a house in Vinca", 2282.4, -2628, "borgo"],
  ["a villetta in Sarzana", -14322.8, -4565.5, "villetta"],
  ["a villetta in Aulla", -12668, 6523.3, "villetta"],
  ["a block of flats in Sarzana", -13805.4, -5708.6, "condominio"],
  ["a palazzo in Fivizzano", -555.1, 8422.4, "palazzo"],
  // on the 2010 orthophoto: a block of three floors with balconies all round, alone by its vines
  ["a new block standing alone", -8498, 10373, "palazzina"],
  // a long house of stepped roofs with its outbuildings round a yard, among fields and vines
  ["a farmhouse", -11521, 4472, "farmhouse"],
  // a hut of one grey pitch in a clearing of the chestnut woods, off every road
  ["a hut in the woods", -11640, 16789, "metato"],
]

test("the golden set: each building known by name or by the orthophoto has its type, sign or disuse", () => {
  const wrong = GOLDEN.flatMap(([name, x, y, is]) => {
    const found = WHOLE.buildings.filter(
      (b) => pointInRing(x, y, b.outer) && !(b.holes ?? []).some((h) => pointInRing(x, y, h)),
    )
    const right = found.some((b) =>
      typeof is === "string"
        ? b.type === is
        : (is.sign === undefined || b.sign === is.sign) &&
          (is.disused === undefined || b.disused === is.disused),
    )
    const held = found.map(({ type, sign, disused }) => JSON.stringify({ type, sign, disused }))
    return right ? [] : [`${name}: ${held.join(", ") || "no building"}, not ${JSON.stringify(is)}`]
  })
  assert.deepEqual(wrong, [])
})

test("every building of every map has a type of the list, and its shared walls, front and house are its own", (t) => {
  for (const [name, { buildings }] of [
    ["Lunigiana", WHOLE],
    ["Cesena", wholeMap("cesena")],
    ...builtTestMaps(t).map(([region, url]) => [region, readWholeMap(url)] as const),
  ] as const) {
    const byId = new Map(buildings.map((b) => [b.id, b]))
    for (const b of buildings) {
      const what = `${name}: building ${b.id}`,
        edges = b.outer.length / 2,
        { shared = [], front, annexOf } = b
      assert.ok(BUILDING_TYPES.includes(b.type), `${what}: ${b.type}`)
      assert.ok(
        shared.every((e, k) => Number.isInteger(e) && e < edges && e > (shared[k - 1] ?? -1)),
        `${what}: shared edges ${shared.join(" ")} of ${edges}`,
      )
      assert.ok(front === undefined || (front < edges && !shared.includes(front)), `${what}: front`)
      if (annexOf === undefined) continue
      // An annex cut from a house beyond the map's edge would name none.
      const house = byId.get(annexOf)
      assert.ok(house !== undefined && house.annexOf === undefined, `${what}: annex of ${annexOf}`)
      assert.equal(b.type, house.type, `${what}: its house's type`)
    }
  }
})

const OLD: ReadonlySet<BuildingType> = new Set<BuildingType>(["borgo", "tower-house", "palazzo"])

/** Every home of Lunigiana's but the annexes, which take their house's age, with what the dated footprints say of it. */
const HOMES = WHOLE.buildings.flatMap((b) =>
  isHome(b.type) && b.annexOf === undefined
    ? [{ type: b.type, at: centroid(b.outer), old: stood(b) }]
    : [],
)
/** How many of `homes` are of an old type, and of how many. */
const oldAmong = (homes: ReadonlyArray<{ readonly type: BuildingType }>) => ({
  old: homes.filter((b) => OLD.has(b.type)).length,
  of: homes.length,
})

test("at least 85% of the homes a dated footprint shows standing in 1954 are old types, and at most 5% of those it shows came later", (t) => {
  const standing = oldAmong(HOMES.filter((b) => b.old === true)),
    later = oldAmong(HOMES.filter((b) => b.old === false))
  t.diagnostic(
    `${standing.old} of ${standing.of} standing in 1954 old, ${later.old} of ${later.of} later ones`,
  )
  assert.ok(standing.of > 15_000 && standing.old >= 0.85 * standing.of)
  assert.ok(later.of > 10_000 && later.old <= 0.05 * later.of)
})

/** The census section round a point of `region`'s map. */
const censusOf = (region: "lunigiana" | "cesena") =>
  sectionsAt(readCensus(join(import.meta.dirname, "../../..", censusPath({ id: region }))))

test("where no dated footprint reaches, at least 85% of the homes in the stone cores and in the census sections built mostly before 1946 are old types, and at most 5% of those outside are borgo houses", (t) => {
  const section = censusOf("lunigiana"),
    undated = HOMES.filter((b) => b.old === undefined),
    counted = ({ at }: (typeof HOMES)[number]) => mostlyOld(section(...at)),
    inCore = ({ at: [x, y] }: (typeof HOMES)[number]) =>
      STONE_CORES.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r)
  const inside = oldAmong(undated.filter(inCore)),
    // A lone house on open land is a farmhouse, old or new.
    old = oldAmong(undated.filter((b) => !inCore(b) && counted(b) && b.type !== "farmhouse")),
    outside = undated.filter((b) => !inCore(b) && !counted(b)),
    borgo = outside.filter((b) => b.type === "borgo").length
  t.diagnostic(
    `${inside.old} of ${inside.of} in the cores old, ${old.old} of ${old.of} in old sections, ${borgo} of ${outside.length} outside borgo`,
  )
  assert.ok(inside.of > 1500 && inside.old >= 0.85 * inside.of)
  assert.ok(old.of > 1000 && old.old >= 0.85 * old.of)
  assert.ok(borgo <= 0.05 * outside.length)
})

test("Cesena: heights by type where no source gives one, no longer all 6 m, and at least 3 types round its centre", () => {
  const { buildings, districts } = wholeMap("cesena"),
    centre = districts.find((d) => d.name === "Cesena")!
  const heights = new Set(buildings.map((b) => b.h)),
    types = new Set(
      buildings
        .filter((b) => {
          const [x, y] = centroid(b.outer)
          return Math.hypot(x - centre.x, y - centre.y) <= 100
        })
        .map((b) => b.type),
    )
  assert.ok(heights.size > 5, `heights ${[...heights].join(" ")}`)
  assert.ok(types.size >= 3, `types ${[...types].join(" ")}`)
})

test("Cesena: each census section's homes are old types where most were built before 1946, and stand as many floors as it counts", (t) => {
  const section = censusOf("cesena"),
    homes = wholeMap("cesena").buildings.flatMap((b) => {
      const held =
        isHome(b.type) && b.type !== "farmhouse" ? section(...centroid(b.outer)) : undefined
      return held === undefined ? [] : [{ type: b.type, h: b.h, section: held }]
    })
  const old = oldAmong(homes.filter((b) => mostlyOld(b.section))),
    later = oldAmong(homes.filter((b) => !mostlyOld(b.section)))
  t.diagnostic(`${old.old} of ${old.of} in old sections old, ${later.old} of ${later.of} elsewhere`)
  assert.ok(old.of > 2000 && old.old >= 0.85 * old.of)
  assert.ok(later.old <= 0.05 * later.of)
  // The whole map's share of homes of three floors or more, against the census's in the same sections.
  const tall = homes.filter((b) => b.h >= 9).length / homes.length,
    expected =
      homes.reduce((sum, { section: { floors } }) => {
        const all = floors.reduce((n, f) => n + f, 0)
        return sum + (floors[2] + floors[3]) / all
      }, 0) / homes.length
  t.diagnostic(
    `${(100 * tall).toFixed(1)}% of three floors or more, ${(100 * expected).toFixed(1)}% by the census`,
  )
  assert.ok(Math.abs(tall - expected) < 0.03)
})

test("the bells ring from churches, chapels, bell towers and towers, no fewer than the 344 that rang before the types", () => {
  const byId = new Map(WHOLE.buildings.map((b) => [b.id, b.type]))
  for (const { id } of MAP.derived.bells)
    assert.ok(
      ["church", "chapel", "bell-tower", "tower"].includes(byId.get(id)!),
      `bell ${id} on a ${byId.get(id)}`,
    )
  assert.ok(MAP.derived.bells.length >= 344, `${MAP.derived.bells.length} bells`)
})
