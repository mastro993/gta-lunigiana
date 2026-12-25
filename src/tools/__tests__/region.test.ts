import assert from "node:assert/strict"
import { test } from "node:test"

import { TILE } from "../../sim/map/kinds.ts"
import { LANDMARKS } from "../districts.ts"
import { pointInRing, segD2 } from "../geometry.ts"
import {
  PARTS,
  type Part,
  type Rect,
  checkMask,
  dtmDir,
  inRects,
  ligDir,
  mapDir,
  osmFile,
  osmFiles,
  partOf,
  rectRing,
  rectsBox,
  regionFromArgs,
  regionOfPart,
  ucsParts,
} from "../region.ts"

test("the default build keeps the pinned Lunigiana map", () => {
  const region = regionFromArgs([])
  assert.equal(region.id, "lunigiana")
  assert.equal(region.file, "monzone")
  assert.deepEqual(region.origin, { lat: 44.16175, lon: 10.13 })
})

test("Cesena spans continuously from the Adriatic coast to Mercato Saraceno", () => {
  const region = regionFromArgs(["--region", "cesena"])
  assert.equal(region.file, "cesena")
  assert.ok(region.origin.lat > 44.13 && region.origin.lat < 44.15)
  assert.ok(region.origin.lon > 12.23 && region.origin.lon < 12.26)
  assert.deepEqual(region.bounds, { minX: -10_000, minY: -24_000, maxX: 19_000, maxY: 10_000 })
  // One continuous region, played whole.
  assert.deepEqual(
    region.parts.map((p) => [p.rects, p.mask]),
    [[[[-10_000, -24_000, 19_000, 10_000]], undefined]],
  )
})

test("a region's bounds, its built terrain, are the box round its parts' rectangles", () => {
  for (const id of ["lunigiana", "cesena"]) {
    const region = regionFromArgs(["--region", id])
    const [minX, minY, maxX, maxY] = rectsBox(region.parts.flatMap((p) => p.rects))
    assert.deepEqual(region.bounds, { minX, minY, maxX, maxY }, id)
  }
  assert.equal(regionFromArgs([]).parts, PARTS)
})

const overlapsTile = ([x0, y0, x1, y1]: Rect, i: number, j: number) =>
  x0 < (i + 1) * TILE && x1 > i * TILE && y0 < (j + 1) * TILE && y1 > j * TILE

test("a region's tiles are those its parts' rectangles meet, south to north, then west to east, and its tree anchor is its first part's south-west corner", () => {
  const region = regionFromArgs([]),
    rects = PARTS.flatMap((p) => p.rects),
    keys = region.tiles.map(({ i, j }) => `${i}_${j}`),
    { minX, minY, maxX, maxY } = region.bounds,
    want: Array<string> = []
  for (let j = Math.floor(minY / TILE) - 1; j <= Math.ceil(maxY / TILE); j++)
    for (let i = Math.floor(minX / TILE) - 1; i <= Math.ceil(maxX / TILE); i++)
      if (rects.some((r) => overlapsTile(r, i, j))) want.push(`${i}_${j}`)
  assert.deepEqual(keys, want)
  assert.equal(regionFromArgs(["--region", "cesena"]).tiles.length, 255)
  const [ax, ay] = PARTS[0]!.rects[0]!
  assert.deepEqual(region.anchor, { x: ax, y: ay })
  assert.deepEqual(regionFromArgs(["--region", "cesena"]).anchor, { x: -2000, y: -2000 })
})

test("--region=<key> selects a region as --region <key> does", () => {
  assert.equal(regionFromArgs(["--region=lunigiana-l"]).key, "lunigiana-l")
  assert.equal(regionFromArgs(["ctr", "--region=cesena"]).key, "cesena")
  assert.throws(() => regionFromArgs(["--region="]), /Unknown or missing region/)
})

test("unknown regions and incomplete arguments fail before a fetch or build, naming the known keys", () => {
  assert.throws(() => regionFromArgs(["--region", "unknown"]), /region.*lunigiana-l/)
  assert.throws(() => regionFromArgs(["--region"]), /region/)
})

const TESTS = ["lunigiana-l", "lunigiana-3x"] as const
const lucido = partOf("lucido").rects[0]!
const area = ([x0, y0, x1, y1]: Rect) => (x1 - x0) * (y1 - y0)

test("the test regions take Lunigiana's origin and tree anchor and their files' place in test-maps; the shipped maps go into src/sim/map", () => {
  const lunigiana = regionFromArgs([])
  for (const key of TESTS) {
    const region = regionFromArgs(["--region", key])
    assert.equal(region.key, key)
    assert.equal(region.file, key)
    assert.ok(region.test)
    assert.equal(mapDir(region), "test-maps")
    assert.equal(region.id, "lunigiana")
    assert.deepEqual(region.origin, lunigiana.origin)
    assert.deepEqual(region.anchor, lunigiana.anchor)
  }
  for (const key of ["lunigiana", "cesena"]) {
    const region = regionFromArgs(["--region", key])
    assert.equal(region.key, key)
    assert.ok(!region.test)
    assert.equal(mapDir(region), "src/sim/map")
  }
})

test("lunigiana-l: two rectangles of lucido in an L, its notch's two tiles left off the list", () => {
  const l = regionFromArgs(["--region", "lunigiana-l"])
  const rects = l.parts.flatMap((p) => p.rects)
  assert.equal(rects.length, 2)
  for (const [x0, y0, x1, y1] of rects)
    assert.ok(inRects([lucido], x0, y0) && inRects([lucido], x1, y1))
  assert.ok(l.parts.every((p) => p.mask === undefined))
  // the box less the two arms is the notch: a rectangle of its own, in neither
  const box = rectsBox(rects)
  assert.equal(area(box) - area(rects[0]!) - area(rects[1]!), 2400 * 2500)
  assert.ok(!inRects(rects, 1200, 2650))
  assert.deepEqual(
    l.tiles.map(({ i, j }) => `${i}_${j}`),
    ["-2_0", "-1_0", "0_0", "1_0", "-2_1", "-1_1"],
  )
})

test("lunigiana-3x: lucido between terrain-only rectangles, 3 times its built terrain, its play area lucido's rectangle", () => {
  const x3 = regionFromArgs(["--region", "lunigiana-3x"])
  const [part] = x3.parts
  assert.equal(x3.parts.length, 1)
  assert.deepEqual(part!.mask, rectRing(lucido))
  assert.ok(part!.rects.some((r) => r.every((v, k) => v === lucido[k])))
  const { minX, minY, maxX, maxY } = x3.bounds
  assert.equal(area([minX, minY, maxX, maxY]), 3 * area(lucido))
  assert.equal(x3.tiles.length, 78)
})

test("ligDir is a part's folder under data/raw/lig: Sarzana's, the part with most of its ground in Liguria", () => {
  assert.equal(ligDir(partOf("sarzana")), "data/raw/lig/sarzana")
  assert.equal(ligDir(partOf("lucido")), "data/raw/lig/lucido")
})

test("ucsParts: the parts whose Tuscan land cover a build reads: Lunigiana's, for the test regions built from its inputs", () => {
  assert.deepEqual(ucsParts(regionFromArgs([])), PARTS)
  assert.deepEqual(ucsParts(regionFromArgs(["--region", "lunigiana-l"])), PARTS)
})

test("dtmDir is Lunigiana's folder for every region today: none has terrain of its own", () => {
  for (const key of ["lunigiana", "lunigiana-l", "lunigiana-3x"])
    assert.equal(dtmDir(regionFromArgs(["--region", key])), "data/raw/rt", key)
})

test("osmFile is a part's OSM extract under data/raw/osm, and osmFiles every extract a region's build merges, in build order", () => {
  assert.equal(osmFile(partOf("lucido")), "data/raw/osm/lucido.osm.gz")
  const lunigiana = PARTS.map(osmFile)
  // A test region is built from Lunigiana's inputs, its OSM included, but for OSM of its own (`ownOsm`).
  for (const key of ["lunigiana", "lunigiana-l", "lunigiana-3x"])
    assert.deepEqual(osmFiles(regionFromArgs(["--region", key])), lunigiana, key)
  assert.deepEqual(osmFiles(regionFromArgs(["--region", "cesena"])), ["data/raw/osm/cesena.osm.gz"])
})

test("partOf finds a test region's part too, and regionOfPart gives the region it belongs to", () => {
  assert.equal(partOf("lucido-l"), regionFromArgs(["--region", "lunigiana-l"]).parts[0])
  assert.equal(regionOfPart(partOf("lucido-l")).key, "lunigiana-l")
  assert.equal(regionOfPart(partOf("lucido")).key, "lunigiana")
})

/** An L: a 200 by 100 m foot and a 100 by 200 m leg on its west half, the notch at its north-east. */
const L: ReadonlyArray<Rect> = [
  [0, 0, 200, 100],
  [0, 100, 100, 300],
]

test("partOf gives the part with the key: lucido, the region's first part", () => {
  const lucido = partOf("lucido")
  assert.equal(lucido.title, "Valle del Lucido")
  assert.deepEqual(lucido.rects, [[-2900, -6100, 4900, 3900]])
})

test("partOf without a known key throws naming every key", () => {
  const keys = PARTS.map((p) => p.key)
  for (const key of [undefined, "nope"]) {
    assert.throws(
      () => partOf(key),
      (error: Error) =>
        error.message.startsWith(`unknown part ${key}: use one of `) &&
        keys.every((k) => error.message.includes(k)),
    )
  }
})

test("every part has a unique key and rectangles on 100 m multiples", () => {
  assert.equal(new Set(PARTS.map((p) => p.key)).size, PARTS.length)
  for (const { key, rects } of PARTS) {
    assert.ok(rects.length > 0, key)
    for (const [x0, y0, x1, y1] of rects) {
      assert.ok(x0 < x1 && y0 < y1, key)
      assert.ok(
        [x0, y0, x1, y1].every((v) => v % 100 === 0),
        key,
      )
    }
  }
})

test("inRects holds inside either rectangle and on their edges, not in the notch or outside", () => {
  assert.ok(inRects(L, 150, 50))
  assert.ok(inRects(L, 50, 250))
  assert.ok(inRects(L, 200, 100))
  assert.ok(inRects(L, 0, 300))
  assert.ok(!inRects(L, 150, 200))
  assert.ok(!inRects(L, 101, 101))
  assert.ok(!inRects(L, -1, 50))
  assert.ok(!inRects(L, 50, 301))
})

test("rectsBox is the box round every rectangle", () => {
  assert.deepEqual(rectsBox(L), [0, 0, 200, 300])
  assert.deepEqual(rectsBox(partOf("lucido").rects), [-2900, -6100, 4900, 3900])
})

/** A part over the L with `mask`. */
const masked = (mask: ReadonlyArray<number>): Part => ({ key: "l", title: "L", rects: L, mask })

test("every region's masks are simple counter-clockwise rings on 0.1 m inside their rectangles", () => {
  for (const id of ["lunigiana", "cesena", ...TESTS])
    for (const part of regionFromArgs(["--region", id]).parts) checkMask(part)
})

test("checkMask passes a diagonal mask in the L, touching its sides and its inner corner", () => {
  checkMask(masked([0, 0, 200, 0, 200, 50, 100, 100, 50, 300, 0, 300]))
  checkMask(masked([10.5, 10.1, 150.3, 20, 100, 100, 99.9, 250.7]))
  checkMask({ key: "none", title: "No mask", rects: L })
})

test("checkMask throws for a mask round a gap in its rectangles, though no edge leaves them", () => {
  // Four rectangles in a donut; the mask's edges all lie in them, but it encloses the 100 m hole.
  const donut: ReadonlyArray<Rect> = [
    [0, 0, 300, 100],
    [0, 200, 300, 300],
    [0, 100, 100, 200],
    [200, 100, 300, 200],
  ]
  assert.throws(
    () =>
      checkMask({
        key: "donut",
        title: "Donut",
        rects: donut,
        mask: [50, 50, 250, 50, 250, 250, 50, 250],
      }),
    /part donut's mask encloses ground outside its rectangles/,
  )
  // A mask that keeps to one side of the hole passes.
  checkMask({ key: "donut", title: "Donut", rects: donut, mask: [0, 0, 300, 0, 300, 100, 0, 100] })
})

test("checkMask throws, naming the part and the fault, for any other mask", () => {
  for (const [mask, fault] of [
    [[0, 0, 200, 0], /needs three or more/],
    [[0, 0, 200, 0, 100, 50.05], /off the 0\.1 m lattice/],
    [[0, 0, 100, 250, 200, 0], /not counter-clockwise/],
    [[0, 0, 200, 0, 200, 0, 100, 50], /repeats vertex 1/],
    [[0, 0, 200, 0, 100, 0, 100, 50], /folds back at vertex 1/],
    // the edge from the leg back down crosses the foot's south side
    [[0, 0, 200, 0, 200, 100, 0, 100, 100, -20], /crosses itself: edges 0 and 3/],
    [[0, 0, 200, 0, 200, 100, 150, 200, 0, 100], /vertex 3 outside/],
    // every vertex in the L, the edge from the foot's far corner to the leg's top across the notch
    [[0, 0, 200, 0, 200, 100, 100, 300, 0, 300], /leaves its rectangles on edge 2/],
    // a slit 1 m wide cut 100 m down into the leg from its top: a needle of outside, walled along
    [
      [
        0, 0, 200, 0, 200, 100, 100, 100, 100, 300, 50.5, 300, 50.5, 200, 49.5, 200, 49.5, 300, 0,
        300,
      ],
      /leaves a strip 1\.0 m wide between vertex 5 and edge 7/,
    ],
    // the foot's east half left out but a spur of play 2 m wide along it
    [
      [0, 0, 100, 0, 100, 49, 200, 49, 200, 51, 100, 51, 100, 300, 0, 300],
      /leaves a strip 2\.0 m wide between vertex 2 and edge 4/,
    ],
  ] as const)
    assert.throws(
      () => checkMask(masked(mask)),
      (error: Error) => error.message.startsWith("part l's mask ") && fault.test(error.message),
    )
})

// Review finding #3 (issue #23): round each landmark on Comano's border the mask plays with 20 m
// round its node and otherwise follows the border. The bends once turned with the border's nearest
// arm, so at Monte Alto and Punta Buffanaro, apexes of a V in the border, an edge cut into Tuscany
// beside the summit: the crest path 517878083's nodes east of Punta Buffanaro and Monte Alto's east
// arm, 12.5 m inside the border, lay out of play.
test("Comano's mask plays with 20 m round each landmark on its border and keeps the Tuscan crest beside it", () => {
  const mask = partOf("comano").mask!
  for (const name of ["Monte La Nuda", "Monte Alto", "Punta Buffanaro"]) {
    const { x, y } = LANDMARKS.find((l) => l.name === name)!
    assert.ok(pointInRing(x, y, mask), `${name} in play`)
    let edge = Infinity
    for (let i = 0; i < mask.length; i += 2) {
      const j = (i + 2) % mask.length
      edge = Math.min(edge, Math.sqrt(segD2(x, y, mask[i]!, mask[i + 1]!, mask[j]!, mask[j + 1]!)))
    }
    assert.ok(edge >= 20, `${name} ${edge.toFixed(2)} m from the edge`)
  }
  for (const [x, y] of [
    [3517.1, 18387.2],
    [3513, 18387.5],
    [3509, 18384.4],
    [4524.3, 17715],
  ] as const)
    assert.ok(pointInRing(x, y, mask), `(${x}, ${y}) in play`)
})

// Review finding #16 (issue #23): the Cerreto bend's buffers round the pass's house
// (-284279596754952) and shed (-284279596754953) left a needle of Emilia 1.7 m wide between them,
// which the outline walled in their yard; the union is closed before it is traced.
test("Comano's mask leaves the yard between the Passo del Cerreto's house and shed in play", () => {
  const mask = partOf("comano").mask!
  for (const [x, y] of [
    [7012, 15855],
    [7012.3, 15860],
    [7012, 15865],
  ] as const)
    assert.ok(pointInRing(x, y, mask), `(${x}, ${y}) in play`)
})

// The Cisa's mask (issue #25) is the rectangle less Emilia-Romagna with three kinds of bend, each
// the user's choice, and nothing else shows a rebuilt mask dropping one: the pass's houses and the
// farm tracks stand out of Tuscany, so a mask that is only the border puts them out of play.
// Round each landmark on the border it plays with 20 m round its node (Bagnone's and Comano's rule).
test("the Cisa's mask plays with 20 m round each landmark on its border", () => {
  const mask = partOf("cisa").mask!
  for (const name of [
    "Passo della Cisa",
    "Santuario della Madonna della Guardia",
    "Monte Orsaro",
    "Passo di Cirone",
    "Monte Marmagna",
  ]) {
    const { x, y } = LANDMARKS.find((l) => l.name === name)!
    assert.ok(pointInRing(x, y, mask), `${name} in play`)
    let edge = Infinity
    for (let i = 0; i < mask.length; i += 2) {
      const j = (i + 2) % mask.length
      edge = Math.min(edge, Math.sqrt(segD2(x, y, mask[i]!, mask[i + 1]!, mask[j]!, mask[j + 1]!)))
    }
    assert.ok(edge >= 20, `${name} ${edge.toFixed(2)} m from the edge`)
  }
})

// Zeri's mask (issue #26) plays with 20 m round each landmark on or beside the border with Liguria
// and Emilia-Romagna (Bagnone's, Comano's and the Cisa's rule), so the HUD's discs of Monte Gottero,
// the Foce dei Tre Confini, Fabei and the Passo dei Due Santi name ground in play.
test("Zeri's mask plays with 20 m round each landmark on its border", () => {
  const mask = partOf("zeri").mask!
  for (const name of [
    "Monte Gottero",
    "Foce dei Tre Confini",
    "Fabei",
    "Passo dei Due Santi",
    "Monte Colombo",
  ]) {
    const { x, y } = LANDMARKS.find((l) => l.name === name)!
    assert.ok(pointInRing(x, y, mask), `${name} in play`)
    let edge = Infinity
    for (let i = 0; i < mask.length; i += 2) {
      const j = (i + 2) % mask.length
      edge = Math.min(edge, Math.sqrt(segD2(x, y, mask[i]!, mask[i + 1]!, mask[j]!, mask[j + 1]!)))
    }
    assert.ok(edge >= 20, `${name} ${edge.toFixed(2)} m from the edge`)
  }
})

// At the Passo della Cisa the pass's houses stand in Emilia (Berceto), and the pass plays as a place
// to stop: the footprints (OSM ways, corners to 0.1 m) of its 11 buildings out of Tuscany, the
// Santuario's church 180288931 and its neighbour 180293309 among them, and the SS62 from the pass
// to its last house.
test("the Cisa's mask plays the Passo della Cisa's houses, the Santuario and the SS62 between them", () => {
  const mask = partOf("cisa").mask!
  const footprints = {
    180288931: [
      -16213.3, 34434.1, -16213.1, 34439.6, -16209.4, 34442, -16198.5, 34441.2, -16198.8, 34438.4,
      -16196.2, 34438.2, -16196.6, 34433.3, -16199.5, 34433.5, -16199.9, 34429.6, -16210.3, 34430.6,
    ],
    180293309: [-16219.2, 34439.7, -16219.1, 34443.5, -16213.8, 34443.3, -16213.9, 34439.6],
    180290745: [-16131.5, 34457.4, -16132.9, 34460.9, -16129, 34462.4, -16127.7, 34458.9],
    180297222: [
      -16139.2, 34437.9, -16136.5, 34442, -16133.7, 34440.2, -16131.8, 34439, -16134.5, 34434.9,
    ],
    180293757: [-16116.1, 34460.5, -16103.5, 34464.5, -16096.7, 34443.3, -16109.3, 34439.3],
    699290589: [
      -16113.9, 34422.6, -16110.6, 34424.6, -16068.1, 34449.9, -16062.3, 34440.2, -16088.5, 34424.5,
      -16081.2, 34412.5, -16079.6, 34409.8, -16087.9, 34404.9, -16091.6, 34411.1, -16095.9, 34418.2,
      -16098.2, 34416.8, -16107.1, 34411.5,
    ],
    180291768: [-16028.3, 34460.7, -16021.5, 34464.5, -16018.8, 34459.9, -16025.6, 34456],
    180293038: [-16031.2, 34465.9, -16024.4, 34469.7, -16021.5, 34464.5, -16028.3, 34460.7],
    180291012: [-16024.4, 34469.7, -16022.9, 34470.6, -16019.9, 34465.4, -16021.5, 34464.5],
    180296602: [
      -16018.5, 34470.6, -16008.7, 34471.9, -16008.2, 34468.7, -15999.2, 34470, -15998.4, 34464.4,
      -16017.3, 34461.7,
    ],
    1491289143: [-15987, 34488.2, -15983.4, 34489.3, -15982.1, 34485.3, -15985.7, 34484.2],
  }
  assert.equal(Object.keys(footprints).length, 11)
  for (const [id, corners] of Object.entries(footprints))
    for (let i = 0; i < corners.length; i += 2)
      assert.ok(pointInRing(corners[i]!, corners[i + 1]!, mask), `building ${id} corner ${i / 2}`)
  // The SS62's vertices from the pass (-16117.4, 34426.7) to the last house, 144 m.
  for (const [x, y] of [
    [-16117.4, 34426.7],
    [-16078.3, 34449.5],
    [-16054.1, 34465.3],
    [-16042.9, 34474.1],
    [-16021.1, 34485.1],
    [-15995, 34502.5],
  ] as const)
    assert.ok(pointInRing(x, y, mask), `SS62 (${x}, ${y}) in play`)
})

// The 13 drivable loops of the runbook's critic (step 2.3) that leave across Emilia's border
// and come back within 150 m of it, all farm tracks: each is bent round, so the track drives whole.
// A point on each at its farthest from the border (the critic's `far`), 5-100 m out of Tuscany; the
// tracks are OSM ways 144468383, 45419975, 136311928, 145527569, 145554682, 167177451 and 71340791.
test("the Cisa's mask plays the 13 farm-track loops that leave across the Emilia border and come back", () => {
  const mask = partOf("cisa").mask!
  for (const [x, y] of [
    [-12738, 32604],
    [-24475, 33995],
    [-24088, 34048],
    [-23856, 34093],
    [-11896, 31555],
    [-11615, 31526],
    [-23587, 34212],
    [-23268, 34121],
    [-11402, 31528],
    [-12551, 32088],
    [-12355, 31916],
    [-12648, 32396],
    [-12861, 33039],
  ] as const)
    assert.ok(pointInRing(x, y, mask), `(${x}, ${y}) in play`)
})

// The user's choice on issue #249: Sarzana's mask bends round the link roads of three villages whose
// roads reached the rest of the network only past it, so traffic reaches them. The road's vertices
// (every fourth of Via Canarbino's), from the village's own roads to the network's.
test("Sarzana's mask plays the link roads of Valeriano, Canarbino and Monti di San Lorenzo whole", () => {
  const mask = partOf("sarzana").mask!
  const links = {
    // Via Montalbano (OSM way 299446212), tertiary.
    Valeriano: [
      -22484.2, -2492.4, -22482.6, -2494.9, -22479.1, -2497.6, -22474.4, -2499.7, -22466.4, -2501.3,
      -22457.3, -2504.3, -22453.3, -2506.3, -22448.9, -2508.2, -22444.2, -2510, -22440.9, -2510.1,
      -22436.8, -2509.3, -22420.7, -2502.1,
    ],
    // Via Canarbino along the ridge, unclassified (299444618, 299444611, 545825813, 299444615,
    // 323886876, 545825814, 86814823 and 1340323995).
    Canarbino: [
      -17890.8, -7397.7, -17951.9, -7394.8, -17991.6, -7437.7, -17998.9, -7493.4, -18009.6, -7499.8,
      -18065.9, -7401, -18077.4, -7401, -18075.8, -7415.2, -18043.3, -7479.1, -18036, -7538.7,
      -18032.7, -7595.1, -18015.6, -7623.4, -17993.5, -7627.9, -17990.5, -7633.5, -18024.2, -7636.3,
      -18052.8, -7613.9, -18053.3, -7586.4, -18061.5, -7547.8, -18092.6, -7511.4, -18092.9, -7458.9,
      -18123.3, -7428.6, -18170, -7419, -18248.2, -7449.7, -18322.6, -7468.8, -18414.8, -7454.4,
      -18441.6, -7479.3, -18462.7, -7493.5, -18508.7, -7484.8, -18540.7, -7477.6, -18579.2, -7555.5,
      -18597.2, -7557.4, -18649.8, -7469, -18662.1, -7419.5, -18655.3, -7367.6, -18669.8, -7349.2,
      -18739.6, -7363.3, -18815.1, -7376.4, -18880.6, -7384.2, -18929, -7377.5, -19015, -7326.4,
      -19046.9, -7304.2, -19043.6, -7272.8, -19012.7, -7208.7, -19018.7, -7176.4, -19034.5, -7168.3,
    ],
    // Località Monti San Lorenzo (129307162), unclassified.
    "Monti di San Lorenzo": [
      -16934.2, -8118.2, -16957.3, -8114.3, -16964.4, -8113.7, -16974.5, -8115.3, -16991.3, -8122,
      -17007.6, -8128.8, -17033.3, -8140.4, -17061.2, -8154.1, -17087.4, -8166.9, -17103.9, -8174.5,
      -17109.7, -8176.2, -17113.7, -8175.9, -17119.2, -8173.8,
    ],
  }
  for (const [name, line] of Object.entries(links))
    for (let k = 0; k < line.length; k += 2) {
      const x = line[k]!,
        y = line[k + 1]!
      assert.ok(pointInRing(x, y, mask), `${name}'s link (${x}, ${y}) in play`)
      for (let i = 0; i < mask.length; i += 2) {
        const j = (i + 2) % mask.length
        const edge = Math.sqrt(segD2(x, y, mask[i]!, mask[i + 1]!, mask[j]!, mask[j + 1]!))
        assert.ok(edge >= 10, `${name}'s link (${x}, ${y}) ${edge.toFixed(2)} m from the edge`)
      }
    }
})
