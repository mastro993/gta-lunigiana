import assert from "node:assert/strict"
import { test } from "node:test"

import { LANE_CLASSES, PARKABLE_CLASSES } from "../../../vehicles.ts"
import type { MonzoneMap } from "../../index.ts"
import { packLanes } from "../../lane-table.ts"
import { flagsOf } from "../baked-tables.ts"
import {
  decodeMap,
  decodeMapSteps,
  encodeMap,
  GLOBAL_LAYOUT,
  globalHeadOf,
} from "../global-file.ts"
import { MAP_VERSION } from "../sections.ts"
import { plain } from "./plain.ts"

const map: MonzoneMap = {
  version: MAP_VERSION,
  name: "monzone",
  hash: "0123456789abcdef",
  origin: { lat: 44.2, lon: 10.1 },
  mPerDeg: { lat: 111_000, lon: 80_000 },
  bounds: { minX: -50, minY: -20, maxX: 50, maxY: 20 },
  outline: [[-50, -20, 50, -20, 50, 20, -50, 20]],
  heightmap: { cell: 4, cols: 26, rows: 11, x0: -52, y0: -24 },
  tiles: [{ i: -1, j: -1, zmin: -510, zmax: 3010 }],
  place: { floor: 230.3, downslope: 2.1 },
  coarse: {
    cell: 64,
    cols: 3,
    rows: 2,
    x0: -64,
    y0: -64,
    heights: Int16Array.from([-500, -510, -490, 3000, 2990, 3010]),
    cover: Uint8Array.from([0, 1, 21, 3, 0, 7]),
  },
  roads: [],
  rail: [],
  railway: { lines: [], stations: [], crossings: [], platforms: [] },
  pois: [],
  districts: [{ name: "Monzone\nAlto", x: 0, y: 0, r: 30 }], // a newline in a string must not end the JSON line
  graph: { xy: [0, 0, 1, 1], edges: [0, 1, 0], traffic: [0], walk: [0] },
  walls: {
    reach: 33,
    lattice: {
      walk: [-50, -20],
      land: [-50, -20],
      drive: [-52.5, -21],
      traffic: [-52.5, -21],
      trees: [-49, -19],
    },
    counts: { walk: 12, drive: 9 },
  },
  vectors: {
    halo: 32,
    counts: { roads: 0, buildings: 0, water: 0, areas: 0, barriers: 0 },
    lattice: { buildings: [0, 0], water: [0, 0] },
  },
  spawns: {
    player: { x: 1, y: 2, angle: -0.5 },
    parked: [{ x: 3, y: 4, angle: 1, level: 0b1001, truck: true }],
    carabinieri: [{ spot: 0, rest: [301.2, 0.01, -0.02] }],
  },
  lanes: packLanes({
    panda: [1.8, -1],
    ape: [1.6, 1.6],
    truck: [-1, -1],
    giulia: [1.5, 0],
    van: [1.4, -1],
    tractor: [-1, 1.4],
  }),
  // its one traffic edge a farm edge
  farmEdges: Uint8Array.from([1]),
  derived: {
    crossings: [],
    platforms: [],
    stations: [],
    bells: [{ id: 7, x: 1.5, y: 2.25, z: 320.5, h: 18 }],
    mouths: [
      { road: 0, x: 1, y: 2, z: 160.06, angle: 2.6, crown: 6.75, throat: 12, back: 2 },
      { road: 0, x: 5, y: 6, z: 157.36, angle: -0.5, open: true },
    ],
  },
}

test("encodeMap and decodeMap round-trip the global file (a newline inside a name, the coarse grid); a file of another version throws", () => {
  assert.deepEqual(plain(decodeMap(encodeMap(map).file)), plain(map))
  // encodeMap stamps the current version: a file of another version comes from another build
  const old = Buffer.from(`${JSON.stringify({ version: 2 })}\n`)
  assert.throws(
    () => decodeMap(old),
    new RegExp(`the global map file is version 2, this decoder reads ${MAP_VERSION}; run pnpm map`),
  )
})

// The lifts are a key of the line only where a map has any, so a map with none (every map before
// the Zum Zeri pistes' part) keeps the bytes, and the hash, it had: no format version for them.
test("the lifts travel in the line where a map has any, and leave a map with none its file", () => {
  const lifts = [
    {
      id: 49049396,
      kind: "chair_lift",
      name: "Fabei",
      pts: [0, 0, 70.5, 10, 400, 40.1],
      stations: [true, false],
    },
  ] as const
  const line = (m: MonzoneMap) =>
    JSON.parse(new TextDecoder().decode(encodeMap(m).file).split("\n")[0]!) as Record<
      string,
      unknown
    >
  assert.ok(!("lifts" in line(map)))
  const withLifts = { ...map, lifts }
  assert.deepEqual(line(withLifts).lifts, lifts)
  assert.deepEqual(plain(decodeMap(encodeMap(withLifts).file)), plain(withLifts))
})

/** `map`'s graph and lanes as the build bakes them: coordinates on decimetres, lanes with the fit's float noise. */
const tables = {
  graph: {
    // negative, one decimal, jumps across Lunigiana's box (deltas past 2 bytes)
    xy: [-11500, 13000.3, 0.1, -0.5, -11499.9, -6100],
    edges: [0, 1, 0, 1, 2, 3, 0, 2, 3],
    traffic: [1, 2],
    walk: [0, 1, 2],
  },
  // lane classes out of their usual order, which the decoded record keeps; a class with no lanes yet
  lanes: packLanes({
    ape: [2.0500000000000003, 2.05, -1, 0.1 + 0.2],
    panda: [],
    truck: [-1, -1, -1, -1],
    giulia: [0, 1.8, 1.8, 0],
    van: [-1, 1.4, -1, 1.4],
    tractor: [-1, -1, 1.4, -1],
  }),
}

test("the graph and the lanes travel as sections after the JSON line, which holds their counts, and come back to the bit", () => {
  const { graph, lanes } = tables
  const file = encodeMap({ ...map, graph, lanes }).file
  const decoded = decodeMap(file)
  assert.deepEqual(decoded.graph, graph)
  assert.deepEqual(plain(decoded.lanes), plain(lanes))
  assert.deepEqual(Object.keys(decoded.lanes.slots), Object.keys(lanes.slots))
  const line = JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as {
    readonly graph: unknown
    readonly lanes: unknown
  }
  assert.deepEqual(line.graph, { xy: 6, edges: 9, traffic: 2, walk: 3 })
  // each lane is its value's index in the table on the line, its distinct values ascending
  assert.deepEqual(line.lanes, {
    table: [-1, 0, 0.30000000000000004, 1.4, 1.8, 2.05, 2.0500000000000003],
    counts: { ape: 4, panda: 0, truck: 4, giulia: 4, van: 4, tractor: 4 },
  })
})

test("the farm edges travel as a section of bytes after the lanes, which the line counts, every bit back; a map with none keeps an empty section", () => {
  // bits past a byte's seventh, which a 1-byte section's zigzag cannot hold
  const farmEdges = Uint8Array.from([0b1000_0101, 0xff, 0])
  const file = encodeMap({ ...map, farmEdges }).file
  assert.deepEqual(decodeMap(file).farmEdges, farmEdges)
  const line = JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as {
    readonly farmEdges: unknown
  }
  assert.equal(line.farmEdges, 3)
  assert.deepEqual(
    decodeMap(encodeMap({ ...map, farmEdges: new Uint8Array(0) }).file).farmEdges,
    new Uint8Array(0),
  )
})

test("the lanes decode as one byte each for 256 offsets or fewer, two past that, and keep every offset", () => {
  const offsets = (n: number) => Array.from({ length: n }, (_, k) => k / 8 - 1)
  for (const [n, width] of [
    [256, 1],
    [257, 2],
  ] as const) {
    const lanes = {
      panda: offsets(n),
      ape: offsets(n).reverse(),
      truck: [-1, -1],
      giulia: [],
      van: [],
      tractor: [],
    }
    const decoded = decodeMap(encodeMap({ ...map, lanes: packLanes(lanes) }).file).lanes
    assert.equal(decoded.table.length, n)
    for (const cls of LANE_CLASSES) {
      assert.equal(decoded.slots[cls].BYTES_PER_ELEMENT, width, `${cls} at ${n} offsets`)
      assert.deepEqual(
        Array.from(decoded.slots[cls], (slot) => decoded.table[slot]),
        lanes[cls],
      )
    }
  }
})

/** `map`'s parked spots as the build bakes them: positions on decimetres, angles on milliradians, a `level` bit per parkable lane class. */
const parked: MonzoneMap["spawns"]["parked"] = [
  {
    // far apart across Lunigiana's box (x deltas past 2 bytes), the angle near −π: its
    // milliradians times 0.001 give another double than over 1000, as 842 of ±π's do
    x: -11500.3,
    y: 13000.1,
    angle: -3.139,
    level: 0b0101,
    truck: true,
  },
  // a spot no class's model stands level on
  { x: 0, y: 0.1, angle: 0, level: 0 },
  { x: 5.5, y: -6, angle: 1.571, level: 0b11010 },
]

test("the parked spots travel as sections after the JSON line, which holds their count and the parkable lane classes their flags name, and come back to the bit, keys in their order; the Carabinieri's cars stay on the line", () => {
  const carabinieri = [{ spot: 2, rest: [Math.PI, -0.2617, 1e-300] as const }]
  const file = encodeMap({ ...map, spawns: { ...map.spawns, parked, carabinieri } }).file
  const decoded = decodeMap(file)
  assert.deepEqual(decoded.spawns, { ...map.spawns, parked, carabinieri })
  assert.equal(
    JSON.stringify(decoded.spawns),
    JSON.stringify({ ...map.spawns, parked, carabinieri }),
    "the keys in the order the bake gives them, as JSON gave them",
  )
  const line = JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as {
    readonly spawns: { readonly parked: unknown; readonly carabinieri: unknown }
  }
  assert.deepEqual(line.spawns.parked, {
    spots: 3,
    classes: ["panda", "ape", "truck", "giulia", "van"],
  })
  assert.deepEqual(line.spawns.carabinieri, carabinieri)
})

test("the parked spots' flags name the lane classes the line lists, whatever their order", () => {
  const file = encodeMap({ ...map, spawns: { ...map.spawns, parked } }).file
  const end = file.indexOf(10),
    line = JSON.parse(new TextDecoder().decode(file.subarray(0, end))) as {
      readonly spawns: { readonly parked: { readonly classes: ReadonlyArray<string> } }
    }
  // the same flags under the classes in another order: each bit names the line's class, which `level` holds in the game's order
  const classes = ["van", "giulia", "truck", "ape", "panda"]
  const other = new Uint8Array([
    ...new TextEncoder().encode(
      JSON.stringify({
        ...line,
        spawns: { ...line.spawns, parked: { ...line.spawns.parked, classes } },
      }),
    ),
    ...file.subarray(end),
  ])
  // the file's bits 00101 under the other order are van and truck: bits 4 and 2; its 11010 panda, ape and giulia
  assert.deepEqual(
    decodeMap(other).spawns.parked.map((s) => s.level),
    [0b10100, 0, 0b01011],
  )
})

test("encodeMap throws on a graph coordinate off the decimetre and lanes of more values than their indices hold", () => {
  assert.throws(
    () => encodeMap({ ...map, graph: { ...map.graph, xy: [0, 0.15] } }),
    /graph xy: 0.15 at 1 is not a whole number of decimetres/,
  )
  // with the other classes' -1, 0, 1.5 and 1.6, one past what the indices hold
  const many = Array.from({ length: 32_765 }, (_, k) => k + 0.25)
  assert.throws(
    () =>
      encodeMap({
        ...map,
        lanes: packLanes({
          panda: many,
          ape: [1.6],
          truck: [-1],
          giulia: [0, 1.5],
          van: [],
          tractor: [],
        }),
      }),
    /lanes: 32769 distinct values, past the 32768 their 2-byte indices hold/,
  )
})

test("encodeMap throws on a parked spot off the decimetre or the milliradian, a parked spot's field the file has no place for and a level bit no parkable class has", () => {
  const spot = map.spawns.parked[0]!,
    parked = (s: Partial<MonzoneMap["spawns"]["parked"][number]>) => ({
      ...map,
      spawns: { ...map.spawns, parked: [spot, { ...spot, ...s }] },
    })
  // the file would drop it, and the game read it as undefined
  const painted = { x: 3, colour: "red" }
  assert.throws(
    () => encodeMap(parked(painted)),
    /parked xy: spot 1's colour has no place in the file/,
  )
  assert.throws(
    () => encodeMap(parked({ y: 4.05 })),
    /parked xy: 4.05 at 3 is not a whole number of decimetres/,
  )
  assert.throws(
    () => encodeMap(parked({ angle: 0.0005 })),
    /parked angles: 0.0005 at 1 is not a whole number of milliradians/,
  )
  assert.throws(
    () => encodeMap(parked({ level: 0b100000 })),
    /parked flags: spot 1's level 32 has a bit beyond the parkable classes/,
  )
})

test("a seventh parkable lane class's bit would be the truck's flag, so the flags throw there", () => {
  const spot = map.spawns.parked[0]!
  const six = Array.from({ length: 6 }, (_, k) => PARKABLE_CLASSES[k % PARKABLE_CLASSES.length]!)
  assert.equal(flagsOf([spot], six, "parked flags").length, 1)
  assert.throws(
    () => flagsOf([spot], [...six, "panda"], "parked flags"),
    /parked flags: 7 parkable classes, past the bits under the truck's/,
  )
})

test("decoding in steps gives the map decodeMap gives, pausing after the line and after each section, with the line read apart or not", () => {
  const { file } = encodeMap(map)
  const run = (head?: ReturnType<typeof globalHeadOf>) => {
    const steps = decodeMapSteps(file, head)
    let pauses = 0
    for (let next = steps.next(); ; next = steps.next()) {
      if (next.done === true) return { map: next.value, pauses }
      pauses++
    }
  }
  const whole = run()
  assert.deepEqual(plain(whole.map), plain(decodeMap(file)))
  // the line, then each of the layout's sections
  assert.equal(whole.pauses, 1 + Object.keys(GLOBAL_LAYOUT).length)
  // the line read first (for the start's tiles) is the line the steps use: nothing is read twice, and nothing differs
  const head = globalHeadOf(file)
  assert.deepEqual(head.line.tiles, map.tiles)
  assert.deepEqual(plain(run(head).map), plain(whole.map))
})
