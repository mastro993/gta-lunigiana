import assert from "node:assert/strict"
import { test } from "node:test"

import { extractBuildings } from "../building-features.ts"
import type { SurveyBuilding } from "../ctr.ts"
import {
  extractAreas,
  extractBusStops,
  extractPois,
  extractRoads,
  extractWater,
} from "../features.ts"
import { fromLocal, type V } from "../geometry.ts"
import type { Osm, Tags } from "../osm.ts"
import { osmOf, whole } from "./osm-fixture.ts"

/**
 * An empty OSM extract and `square`, which adds a closed way round the `side` m square from
 * (x, y), counter-clockwise, with `tags`, and returns its id.
 */
const areaOsm = () => {
  const osm: Osm = { nodes: new Map(), ways: new Map(), relations: new Map() }
  const square = (x: number, y: number, side: number, tags: Tags = {}): string => {
    const id = `${osm.ways.size + 1}`
    const corners: ReadonlyArray<readonly [number, number]> = [
      [x, y],
      [x + side, y],
      [x + side, y + side],
      [x, y + side],
    ]
    const nds = corners.map(([cx, cy], k) => {
      const [lat, lon] = fromLocal(cx, cy)
      osm.nodes.set(`${id}:${k}`, { id: `${id}:${k}`, lat, lon, tags: {} })
      return `${id}:${k}`
    })
    osm.ways.set(id, { id, nds: [...nds, nds[0]!], tags })
    return id
  }
  return { osm, square }
}
test("extractRoads: each link folds into the class below and keeps its oneway; a main road's lanes give its width", () => {
  const roads = extractRoads(
    osmOf([
      { highway: "motorway", oneway: "yes" },
      { highway: "motorway", oneway: "yes", lanes: "3" },
      { highway: "motorway_link", oneway: "yes" },
      { highway: "trunk_link", oneway: "yes", lanes: "1" },
      { highway: "primary", lanes: "2" },
      { highway: "primary_link", oneway: "yes" },
      { highway: "secondary_link" },
      { highway: "tertiary", lanes: "2" },
    ]),
    whole,
  )
  assert.deepEqual(
    roads.map((r) => [r.cls, r.w, r.oneway === true]),
    [
      ["motorway", 11, true],
      ["motorway", 13.5, true], // 3 lanes × 3.5 m and the 3 m shoulder
      ["primary", 7, true],
      ["primary", 3.5, true],
      ["primary", 7, false], // the SR445: 2 lanes × 3.5 m
      ["secondary", 6.5, true],
      ["tertiary", 6.5, false],
      ["tertiary", 6.5, false], // a tertiary road keeps its class width
    ],
  )
})

test("extractRoads: a motorway, its links and a roundabout are oneway unless tagged otherwise; a motorway's or trunk road's link is a ramp", () => {
  const roads = extractRoads(
    osmOf([
      { highway: "motorway" },
      { highway: "motorway", oneway: "no" },
      { highway: "motorway_link" },
      { highway: "secondary", junction: "roundabout", lanes: "1" },
      { highway: "trunk_link" },
      { highway: "primary_link" },
    ]),
    whole,
  )
  assert.deepEqual(
    roads.map((r) => [r.cls, r.w, r.oneway === true, r.ramp === true]),
    [
      ["motorway", 11, true, false],
      ["motorway", 11, false, false],
      ["primary", 7, true, true],
      ["secondary", 3.5, true, false], // a one-lane roundabout, driven one way round
      ["primary", 7, false, true],
      ["secondary", 6.5, false, false],
    ],
  )
})

// Regression: OSM draws Pieve San Lorenzo's platform as two `highway=footway` lines along its
// edge (ways 1442184593 and 1442184594), tagged railway=platform: the platform, not a path beside
// the track.
test("extractRoads: a highway drawn as a line and tagged railway=platform is the platform, no road", () => {
  const roads = extractRoads(
    osmOf([{ highway: "footway", railway: "platform" }, { highway: "footway" }]),
    whole,
  )
  assert.deepEqual(
    roads.map((r) => [r.id, r.cls]),
    [[2, "path"]],
  )
})

// Regression: an edit glued four streams' junctions 0.008–0.073 m from their next node (the Torrente
// Mommio's 788514676 at (6132.2, 9771.2)), so the shipped line, rounded to 0.1 m, repeated a vertex.
test("extractWater, extractRoads: two nodes in a row on one 0.1 m point are one vertex, the one another way shares", () => {
  const osm: Osm = { nodes: new Map(), ways: new Map(), relations: new Map() }
  for (const [id, x, y] of [
    ["j", 10.02, 5.01], // a junction of the two streams
    ["a", 10.04, 5.03], // 0.03 m on, the same 0.1 m point
    ["b", 30, 5],
    ["c", 10, 40],
    ["d", 10.01, 5.04], // 0.03 m short of the junction
    ["r0", 0, 20],
    ["r1", 40.01, 20.02],
    ["r2", 40.03, 20.04], // neither shared: the first stays
  ] as const) {
    const [lat, lon] = fromLocal(x, y)
    osm.nodes.set(id, { id, lat, lon, tags: {} })
  }
  const way = (id: string, nds: ReadonlyArray<string>, tags: Tags) =>
    osm.ways.set(id, { id, nds, tags })
  way("1", ["j", "a", "b"], { waterway: "stream" })
  way("2", ["c", "d", "j"], { waterway: "stream" })
  way("3", ["r0", "r1", "r2"], { highway: "track" })
  const ids = (lines: ReadonlyArray<{ readonly pts: ReadonlyArray<V> }>) =>
    lines.map((l) => l.pts.map((v) => v.id))
  assert.deepEqual(ids(extractWater(osm, () => 0, whole)), [
    ["j", "b"],
    ["c", "j"],
  ])
  assert.deepEqual(ids(extractRoads(osm, whole)), [["r0", "r1"]])
})

// Regression: a stream OSM names was 4 m wide in a 6 m bed however much it drained, the Torrente
// Mangiola's 38 km² too, whose channel is 25 m wide at its mouth.
test("extractWater: a named stream widens downstream with its channel, a canal keeps its width", () => {
  const osm: Osm = { nodes: new Map(), ways: new Map(), relations: new Map() }
  const way = (id: string, y: number, from: number, to: number, tags: Tags) => {
    const nds: Array<string> = []
    for (let x = from; x <= to; x += 250) {
      const [lat, lon] = fromLocal(x, y),
        node = `${y}:${x}`
      osm.nodes.set(node, { id: node, lat, lon, tags: {} })
      nds.push(node)
    }
    osm.ways.set(id, { id, nds, tags })
  }
  way("1", 0, 0, 60000, { waterway: "stream", name: "Torrente Mangiola" })
  way("2", 2000, 0, 60000, { waterway: "canal", name: "Canale di prova" })
  // Two valleys 100 m up, their floors 20 m wide.
  const ground = (_x: number, y: number) =>
      100 + Math.max(0, Math.min(Math.abs(y), Math.abs(y - 2000)) - 10),
    water = extractWater(osm, ground, whole)
  const stream = water.filter((w) => w.id === 1)
  assert.deepEqual([stream[0]!.w, stream[0]!.bed], [4, 3])
  assert.ok(stream.at(-1)!.w >= 6 && stream.at(-1)!.bed >= 6, `${stream.at(-1)!.bed}`)
  for (let k = 1; k < stream.length; k++) assert.ok(stream[k]!.bed >= stream[k - 1]!.bed)
  assert.deepEqual(
    water.filter((w) => w.id === 2).map((w) => [w.w, w.bed]),
    [[4, 3]],
  )
})

// Regression: OSM maps the Canale di Campiglia's pass under the line by Gassano as a culvert (way
// 865496237), where the CTR surveys a 6.7 m rail bridge and the orthophotos show its channel open
// under the span; dropped, the stream's two ends dug the bank beside the bridge, under the track.
test("extractWater: a culvert is dropped but where `open` says it runs in the open, under a bridge", () => {
  const osm = osmOf([
    { waterway: "stream", tunnel: "culvert" },
    { waterway: "stream", tunnel: "culvert", name: "Canale di Campiglia" },
    { waterway: "stream" },
  ])
  const water = extractWater(
    osm,
    () => 0,
    whole,
    (pts) => pts[0]!.y > 5,
  )
  assert.deepEqual(
    water.map((w) => [w.id, w.w]),
    [
      [2, 4],
      [3, 2],
    ],
  )
})

// Regression: with streams turned here too, the waters past the play area were turned before the
// build's own pass asked whether the ground under them is the terrain's or its edge drawn on.
test("extractWater: a stream that climbs only on ground that is not real stays as drawn", () => {
  const osm = osmOf([{ waterway: "stream" }]),
    climbs = (x: number, y: number) => 10 * (x + y),
    first = (real?: () => boolean) =>
      extractWater(osm, climbs, whole, undefined, real)[0]!.pts.map(({ x, y }) => x + y)
  const drawn = first(() => false)
  assert.ok(drawn.at(-1)! > drawn[0]! + 1, "drawn uphill")
  assert.deepEqual(first(), drawn.toReversed(), "turned on real ground")
})

// Issue #21: the Luni plain's canals are 4 m between their banks on the NC5 (a mountain stream's
// is 2 m), under 5 m of mean ground; the Torrente Parmignola is 5 m along its whole course.
test("extractWater: a canal on the plain is 4 m, a ditch there and a canal above it 2 m, the Torrente Parmignola 5 m", () => {
  const tags: ReadonlyArray<Tags> = [
    { waterway: "canal" },
    { waterway: "ditch" },
    { waterway: "drain" },
    { waterway: "canal", name: "Canale Lunense" },
    { waterway: "canal", name: "Canale Fossa Maestra" },
    { waterway: "river", name: "Torrente Parmignola" },
    { waterway: "stream", name: "Parmignola" },
  ]
  const sizes = (ground: number) =>
    extractWater(osmOf(tags), () => ground, whole).map((w) => [w.w, w.bed, w.depth])
  assert.deepEqual(sizes(4.9), [
    [4, 3, 1],
    [2, 3, 1],
    [2, 3, 1],
    [5, 3.5, 1],
    [4, 3, 1],
    [5, 3.5, 2.5],
    [5, 3.5, 1],
  ])
  assert.deepEqual(sizes(5.1).slice(0, 5), [
    [2, 3, 1],
    [2, 3, 1],
    [2, 3, 1],
    [5, 3.5, 1],
    [4, 3, 1],
  ])
})

// Regression: the crest lines of a weir across the Taverone (way 1161664525) and of Fivizzano's dam
// (172651758) were carved as 2 m streams along the crest, and burned into the catchments.
test("extractWater: a watercourse is water, a weir's or a dam's crest across it and a riverbank's outline are not", () => {
  const values = ["river", "stream", "canal", "ditch", "drain", "weir", "dam", "riverbank"]
  const water = extractWater(osmOf(values.map((waterway) => ({ waterway }))), () => 0, whole)
  assert.deepEqual(
    water.map((w) => values[w.id - 1]),
    ["river", "stream", "canal", "ditch", "drain"],
  )
})

test("extractAreas: a river's banks are a river, still water a lake, other water nothing; ruins win over water, shingle is a river's pebble", () => {
  const { osm, square } = areaOsm()
  const tagged: ReadonlyArray<Tags> = [
    { natural: "water", water: "river" },
    { waterway: "riverbank" },
    { natural: "water", water: "lake" },
    { natural: "water", water: "reservoir" },
    { natural: "water", water: "pond" },
    { natural: "water", water: "basin" },
    { natural: "water" },
    { natural: "water", water: "wastewater" },
    { historic: "ruins", natural: "water", water: "reservoir" },
    { natural: "shingle" },
    { natural: "scree" },
  ]
  // The k-th tag set on the 20 m square from x = 40 · k.
  tagged.forEach((tags, k) => square(40 * k, 0, 20, tags))
  const areas = extractAreas(osm)
  assert.deepEqual(
    areas.map((a) => [
      Math.round(Math.min(...a.rings[0]!.filter((_, i) => i % 2 === 0)) / 40),
      a.kind,
    ]),
    [
      [0, "river"],
      [1, "river"],
      [2, "lake"],
      [3, "lake"],
      [4, "lake"],
      [5, "lake"],
      [6, "lake"], // natural=water with no water tag
      // 7, wastewater: no area
      [8, "ruins"],
      [9, "pebble"],
      [10, "scree"],
    ],
  )
  assert.ok(areas.every((a) => a.level === undefined))
})

test("extractAreas: an orchard of olive trees is an olive grove, and one with no trees tag too below 600 m of the ground given (Lunigiana's), none without it", () => {
  const { osm, square } = areaOsm()
  square(0, 0, 20, { landuse: "orchard", trees: "olive_trees" })
  square(40, 0, 20, { landuse: "orchard" })
  square(80, 0, 20, { landuse: "orchard", trees: "apple_trees" })
  square(1000, 0, 20, { landuse: "orchard" }) // up the hill
  square(1000, 40, 20, { landuse: "orchard", trees: "olive_trees" })
  // An orchard across the 600 m line: its outer ring's mean ground decides.
  square(470, 80, 60, { landuse: "orchard" })
  // The ground climbs to 700 m at x = 500: the orchard at x 470–530 means 600 m, not below it.
  const ground = (x: number) => (x < 500 ? 500 : 700)
  const kinds = (areas: ReturnType<typeof extractAreas>) =>
    areas.map((a) => [Math.round(Math.min(...a.rings[0]!.filter((_, i) => i % 2 === 0))), a.kind])
  assert.deepEqual(kinds(extractAreas(osm, ground)), [
    [0, "olive"],
    [40, "olive"],
    // 80: an apple orchard, no area
    // 1000: an orchard with no trees tag 700 m up, likelier chestnuts: no area
    [1000, "olive"],
  ])
  // Cesena's orchards with no trees tag are Romagna's fruit: no ground, no olive grove.
  assert.deepEqual(kinds(extractAreas(osm)), [
    [0, "olive"],
    [1000, "olive"],
  ])
  square(470, 200, 60, { landuse: "orchard" })
  const lower = (x: number) => (x < 500 ? 500 : 699)
  assert.deepEqual(kinds(extractAreas(osm, lower)).at(-1), [470, "olive"])
})

test("extractAreas: a lake's ele is its level to the decimetre, a river's ele none", () => {
  const { osm, square } = areaOsm()
  square(0, 0, 20, { natural: "water", water: "lake", ele: "1150" })
  square(40, 0, 20, { natural: "water", water: "reservoir", ele: "455.26" })
  square(80, 0, 20, { natural: "water", water: "pond", ele: "high" })
  square(120, 0, 20, { natural: "water", water: "river", ele: "1150" })
  square(160, 0, 20, { waterway: "riverbank", ele: "1150" })
  assert.deepEqual(
    extractAreas(osm).map((a) => [a.kind, a.level]),
    [
      ["lake", 1150],
      ["lake", 455.3],
      ["lake", undefined],
      ["river", undefined],
      ["river", undefined],
    ],
  )
})

test("extractAreas: a multipolygon lake's inner ring is a hole, wound clockwise, and its ele its level", () => {
  const { osm, square } = areaOsm()
  const outer = square(200, 100, 40),
    inner = square(210, 110, 20)
  osm.relations.set("1", {
    id: "1",
    tags: { type: "multipolygon", natural: "water", water: "lake", ele: "212.46" },
    members: [
      { type: "way", ref: outer, role: "outer" },
      { type: "way", ref: inner, role: "inner" },
    ],
  })
  assert.deepEqual(extractAreas(osm), [
    {
      kind: "lake",
      rings: [
        [200, 100, 240, 100, 240, 140, 200, 140],
        [210, 130, 230, 130, 230, 110, 210, 110],
      ],
      level: 212.5,
    },
  ])
})

test("extractPois: a named pond is an area:lake, a named river polygon an area:river", () => {
  const { osm, square } = areaOsm()
  square(100, 100, 20, { natural: "water", water: "pond", name: "Lago Verde" })
  square(200, 100, 20, { waterway: "riverbank", name: "Magra" })
  assert.deepEqual(
    extractPois(osm).map((p) => [p.kind, p.name, p.x, p.y]),
    [
      ["area:lake", "Lago Verde", 110, 110],
      ["area:river", "Magra", 210, 110],
    ],
  )
})

// A castle, a museum or a shop OSM maps as a building came as its building's kind (area:yes) or as
// area:named, so the maps gave it no blip: 21 of Lunigiana's 28 castles, Fortezza della Verrucola
// among them.
test("extractPois: a named castle, manor, museum, attraction, viewpoint or shop mapped as an area keeps what it is, before its land use, amenity or building", () => {
  const { osm, square } = areaOsm()
  square(100, 100, 20, { historic: "castle", building: "yes", name: "Fortezza della Verrucola" })
  square(200, 100, 20, { historic: "castle", landuse: "residential", name: "Castello" })
  square(300, 100, 20, { tourism: "museum", amenity: "townhall", name: "Museo" })
  square(400, 100, 20, { shop: "supermarket", building: "retail", name: "Conad" })
  square(500, 100, 20, { shop: "vacant", building: "retail", name: "Ex negozio" })
  square(600, 100, 20, { historic: "church", building: "church", name: "Pieve" })
  assert.deepEqual(
    extractPois(osm).map((p) => [p.kind, p.name]),
    [
      ["area:castle", "Fortezza della Verrucola"],
      ["area:castle", "Castello"],
      ["area:museum", "Museo"],
      ["area:shop", "Conad"],
      ["area:retail", "Ex negozio"],
      ["area:church", "Pieve"],
    ],
  )
})

test("extractBusStops: a bus_stop node, a bus platform node and a bus platform way (at its nodes' mean) in the play area are stops; other platforms and stops outside it are not", () => {
  const { osm, square } = areaOsm()
  const node = (id: string, x: number, y: number, tags: Tags) => {
    const [lat, lon] = fromLocal(x, y)
    osm.nodes.set(id, { id, lat, lon, tags })
  }
  node("1", 100, 100, { highway: "bus_stop", name: "Monzone" })
  node("2", 200, 100, { public_transport: "platform", bus: "yes" })
  node("3", 300, 100, { public_transport: "platform", train: "yes" })
  node("4", 400, 100, { public_transport: "stop_position", bus: "yes" })
  node("5", 1e6, 100, { highway: "bus_stop" })
  // a closed platform: its first node, repeated at its end, counts once
  square(500, 100, 4, { public_transport: "platform", bus: "yes" })
  assert.deepEqual(
    extractBusStops(osm).map((s) => [Math.round(s.x), Math.round(s.y)]),
    [
      [100, 100],
      [200, 100],
      [502, 102],
    ],
  )
})

// Regression (issue #25): Monte Marmagna's node (279303167) is a peak with a summit cross on it,
// `natural=peak` and `man_made=cross`, and Il Poggio's (2458245990) a peak that is a viewpoint; the
// first POI key OSM's tags carry made them a cross and a viewpoint, so the full map, which names
// the peaks the landmarks hold, left Marmagna out.
test("extractPois: a node tagged natural=peak is a peak, whatever else it carries", () => {
  const { osm } = areaOsm()
  const node = (id: string, x: number, tags: Tags) => {
    const [lat, lon] = fromLocal(x, 100)
    osm.nodes.set(id, { id, lat, lon, tags })
  }
  node("1", 100, { natural: "peak", man_made: "cross", name: "Monte Marmagna" })
  node("2", 200, { natural: "peak", tourism: "viewpoint", name: "Il Poggio" })
  node("3", 300, { natural: "peak", tourism: "information", name: "Monte Fosco" })
  node("4", 400, { man_made: "cross", name: "Croce" })
  node("5", 500, { tourism: "information", name: "Bacheca" })
  assert.deepEqual(
    extractPois(osm).map((p) => [p.kind, p.name]),
    [
      ["natural=peak", "Monte Marmagna"],
      ["natural=peak", "Il Poggio"],
      ["natural=peak", "Monte Fosco"],
      ["man_made=cross", "Croce"],
    ],
  )
})

// Regression (issue #20): the lower Calcandola (way 814811500, natural=water with no water=*, the
// stream of its name through it) was a lake held at its lowest edge node, 3.1 m by the Magra, 17 m
// under the stream's ground upstream, so the stream ran dry for 568 m. Untagged water a watercourse
// of its very name runs through is that river's polygon; a lake, a pond, water another stream or an
// unnamed one runs through, and a namesake that only passes by stay still water.
test("extractAreas: untagged water its namesake watercourse runs through is a river, other still water a lake", () => {
  const { osm, square } = areaOsm()
  const stream = (name: string | undefined, x0: number, y0: number, x1: number, y1: number) => {
    const id = `s${osm.ways.size + 1}`
    const nds = [
      [x0, y0],
      [(x0 + x1) / 2, (y0 + y1) / 2],
      [x1, y1],
    ].map(([x, y], k) => {
      const [lat, lon] = fromLocal(x!, y!)
      osm.nodes.set(`${id}:${k}`, { id: `${id}:${k}`, lat, lon, tags: {} })
      return `${id}:${k}`
    })
    osm.ways.set(id, {
      id,
      nds,
      tags: { waterway: "stream", ...(name === undefined ? {} : { name }) },
    })
  }
  square(0, 0, 20, { natural: "water", name: "Calcandola" })
  stream("Calcandola", -10, 10, 30, 10)
  square(40, 0, 20, { natural: "water", name: "Lago Fario" })
  stream(undefined, 30, 10, 70, 10)
  square(80, 0, 20, { natural: "water", water: "pond", name: "Gora" })
  stream("Gora", 70, 10, 110, 10)
  square(120, 0, 20, { natural: "water", name: "Bottaccio" })
  stream("Canale del Bottaccio", 110, 10, 150, 10)
  square(160, 0, 20, { natural: "water", name: "Vara" })
  stream("Vara", 160, 70, 180, 70)
  assert.deepEqual(
    extractAreas(osm).map((a) => [
      Math.round(Math.min(...a.rings[0]!.filter((_, i) => i % 2 === 0)) / 40),
      a.kind,
    ]),
    [
      [0, "river"],
      [1, "lake"],
      [2, "lake"],
      [3, "lake"],
      [4, "lake"],
    ],
  )
})

// Regression: Fosdinovo's restaurant compound by Canepari (way 1496142522, amenity=restaurant,
// building=no) stood as a 2,060 m² block 6 m tall over its house, and a pool's pergola (697022823,
// building=roof) as a closed 6 m box. OSM's building=no is no building, and a roof is open at ground
// level, as the surveys' canopies are (ctr.ts).
test("extractBuildings, extractAreas: an outline tagged building=no or building=roof is no building, and its area kind counts", () => {
  const { osm, square } = areaOsm()
  square(0, 0, 20, { building: "no", amenity: "restaurant" })
  square(40, 0, 20, { building: "roof" })
  square(80, 0, 20, { building: "yes" })
  square(120, 0, 20, { building: "no", landuse: "residential" })
  square(160, 0, 20, { building: "yes", landuse: "residential" })
  const outer = square(200, 0, 20)
  osm.relations.set("1", {
    id: "1",
    tags: { type: "multipolygon", building: "no", landuse: "farmyard" },
    members: [{ type: "way", ref: outer, role: "outer" }],
  })
  const { held, beyond } = extractBuildings(osm, { buildings: [], roadAreas: [], mapped: [] })
  assert.deepEqual(
    [...held, ...beyond].map((b) => b.id),
    [3, 5],
  )
  assert.deepEqual(
    extractAreas(osm).map((a) => [a.rings[0]![0], a.kind]),
    [
      [120, "residential"],
      [200, "farmyard"],
    ],
  )
})

// Regression: 22 OSM buildings of Fosdinovo's part stood over a 2019 CTR unit outside the CTR's
// mapped area (OSM 599910941 over -284056254555558 at (-5305, 1394), overlap 1.00), and main's map
// held 42 such pairs: an OSM building was dropped only where its centroid lay in a mapped area.
test("extractBuildings: an OSM building sharing half the smaller one's area with a surveyed one is dropped, wherever the survey maps the ground", () => {
  const { osm, square } = areaOsm()
  square(0, 0, 10, { building: "house" }) // 80% on the first survey unit
  square(96, -4, 18, { building: "yes" }) // larger, all of the second under it
  square(206, 0, 10, { building: "shed" }) // 40% on the third: a building of its own
  square(300, 0, 10, { building: "house" }) // on none
  const unit = (id: number, x: number, w = 10): SurveyBuilding => ({
    id,
    claim: "home",
    outer: [x, 0, x + w, 0, x + w, w, x, w],
  })
  const { held, beyond } = extractBuildings(osm, {
    buildings: [unit(-1, 2), unit(-2, 100, 8), unit(-3, 200)],
    roadAreas: [],
    mapped: [], // the survey maps none of this ground
  })
  assert.deepEqual(
    [...held, ...beyond].map((b) => b.id).sort((a, b) => a - b),
    [-3, -2, -1, 3, 4],
  )
})

// Issue #20: the Fortezza di Sarzanello (OSM 89665866, building=yes, historic=castle) stood in no
// survey's building layer (the NC5 keeps it among its monuments) and inside the NC5's mapped area,
// which dropped OSM's footprint, so the map had no fortress. A castle or fort OSM maps stays where a
// survey maps the ground, but where a surveyed building takes half of it, as any OSM building.
test("extractBuildings: an OSM castle or fort stays where a survey maps the ground, unless a surveyed building takes half of it", () => {
  const { osm, square } = areaOsm()
  square(0, 0, 20, { building: "yes", historic: "castle" }) // no survey building on it
  square(40, 0, 20, { building: "fortress" })
  square(80, 0, 20, { building: "yes", historic: "fort" }) // a surveyed unit takes 80% of it
  square(120, 0, 20, { building: "house" }) // any other building: dropped by the mapped area
  const { held, beyond } = extractBuildings(osm, {
    buildings: [{ id: -1, claim: "home", outer: [80, 0, 96, 0, 96, 20, 80, 20] }],
    roadAreas: [],
    mapped: [[-10, -10, 200, -10, 200, 40, -10, 40]],
  })
  assert.deepEqual(
    [...held, ...beyond].map((b) => b.id).sort((a, b) => a - b),
    [-1, 1, 2],
  )
})

// Regression: OSM tags Aulla Lunigiana's platform areas `public_transport=platform` alone (ways 1388757325, 1388757326 and
// 1388757328), and the map had none of them.
test("extractAreas: a public-transport platform is a platform, but a bus stop's", () => {
  const { osm, square } = areaOsm()
  square(0, 0, 20, { public_transport: "platform", area: "yes" })
  square(40, 0, 20, { public_transport: "platform", bus: "yes" })
  square(80, 0, 20, { public_transport: "platform", highway: "platform" })
  square(120, 0, 20, { railway: "platform" })
  assert.deepEqual(
    extractAreas(osm).map((a) => [
      Math.round(Math.min(...a.rings[0]!.filter((_, i) => i % 2 === 0)) / 40),
      a.kind,
    ]),
    [
      [0, "platform"],
      [3, "platform"],
    ],
  )
})
