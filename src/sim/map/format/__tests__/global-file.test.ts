import assert from "node:assert/strict"
import { test } from "node:test"

import type { Lamp, MonzoneMap } from "../../index.ts"
import { packLanes } from "../../lane-table.ts"
import { decodeMap, encodeMap } from "../global-file.ts"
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
    parked: [{ x: 3, y: 4, angle: 1, rest: { panda: [301.2, 0.01, -0.02] }, truck: true }],
  },
  lanes: packLanes({
    panda: [1.8, -1],
    ape: [1.6, 1.6],
    truck: [-1, -1],
    carabinieri: [1.5, 0],
  }),
  farms: [{ building: 0, rural: true, pen: false }],
  lamps: [{ x: 1, y: 2, nx: 0, ny: 1, kind: "wall", z: 304.5 }],
  derived: {
    crossings: [],
    platforms: [],
    stations: [],
    bells: [{ id: 7, x: 1.5, y: 2.25, z: 320.5, h: 18 }],
    residents: [0, Math.fround(1.3)],
    farms: [3.5, 4.25],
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

/** `map`'s graph, lanes and residents as the build bakes them: coordinates on decimetres, lanes with the fit's float noise, residents float32. */
const tables = {
  graph: {
    // negative, one decimal, jumps across Lunigiana's box (deltas past 2 bytes)
    xy: [-11500, 13000.3, 0.1, -0.5, -11499.9, -6100],
    edges: [0, 1, 0, 1, 2, 3, 0, 2, 3],
    traffic: [1, 2],
    walk: [0, 1, 2],
  },
  // models out of their usual order, which the decoded record keeps; a model with no lanes yet
  lanes: packLanes({
    ape: [2.0500000000000003, 2.05, -1, 0.1 + 0.2],
    panda: [],
    truck: [-1, -1, -1, -1],
    carabinieri: [0, 1.8, 1.8, 0],
  }),
  residents: [0, Math.fround(1.3), Math.fround(1e-7)],
}

test("the graph, the lanes and the residents travel as sections after the JSON line, which holds their counts, and come back to the bit", () => {
  const { graph, lanes, residents } = tables
  const file = encodeMap({ ...map, graph, lanes, derived: { ...map.derived, residents } }).file
  const decoded = decodeMap(file)
  assert.deepEqual(decoded.graph, graph)
  assert.deepEqual(plain(decoded.lanes), plain(lanes))
  assert.deepEqual(Object.keys(decoded.lanes.slots), Object.keys(lanes.slots))
  assert.deepEqual(decoded.derived.residents, residents)
  const line = JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as {
    readonly graph: unknown
    readonly lanes: unknown
    readonly derived: { readonly residents: number }
  }
  assert.deepEqual(line.graph, { xy: 6, edges: 9, traffic: 2, walk: 3 })
  // each lane is its value's index in the table on the line, its distinct values ascending
  assert.deepEqual(line.lanes, {
    table: [-1, 0, 0.30000000000000004, 1.8, 2.05, 2.0500000000000003],
    counts: { ape: 4, panda: 0, truck: 4, carabinieri: 4 },
  })
  assert.equal(line.derived.residents, 3)
})

test("the lanes decode as one byte each for 256 offsets or fewer, two past that, and keep every offset", () => {
  const offsets = (n: number) => Array.from({ length: n }, (_, k) => k / 8 - 1)
  for (const [n, width] of [
    [256, 1],
    [257, 2],
  ] as const) {
    const lanes = { panda: offsets(n), ape: offsets(n).reverse(), truck: [-1, -1], carabinieri: [] }
    const decoded = decodeMap(encodeMap({ ...map, lanes: packLanes(lanes) }).file).lanes
    assert.equal(decoded.table.length, n)
    for (const model of Object.keys(lanes) as Array<keyof typeof lanes>) {
      assert.equal(decoded.slots[model].BYTES_PER_ELEMENT, width, `${model} at ${n} offsets`)
      assert.deepEqual(
        Array.from(decoded.slots[model], (slot) => decoded.table[slot]),
        lanes[model],
      )
    }
  }
})

/** `map`'s parked spots, farms, their centres and lamps as the build bakes them: positions on decimetres, angles on milliradians, the rests, centres and lamps full doubles. */
const baked: Pick<MonzoneMap, "farms" | "lamps"> & {
  readonly parked: MonzoneMap["spawns"]["parked"]
  readonly centres: ReadonlyArray<number>
} = {
  parked: [
    {
      // far apart across Lunigiana's box (x deltas past 2 bytes), the angle near −π: its
      // milliradians times 0.001 give another double than over 1000, as 842 of ±π's do
      x: -11500.3,
      y: 13000.1,
      angle: -3.139,
      rest: { panda: [301.20000000000005, -0, 1e-300], truck: [301.9, 0.1 + 0.2, -0.2617] },
      truck: true,
    },
    // a spot no model stands level on
    { x: 0, y: 0.1, angle: 0, rest: {} },
    { x: 5.5, y: -6, angle: 1.571, rest: { ape: [Math.PI, 0, -1e-17], carabinieri: [-2, 0, 0] } },
  ],
  farms: [
    { building: 0, rural: true, pen: false },
    { building: 4948, rural: false, pen: true },
    { building: 2_147_483_647, rural: true, pen: true },
  ],
  centres: [1.5, 2.25, -12000.123456789, 5e-324, 0.1 + 0.7, -0],
  lamps: [
    { x: 1.0000000000000002, y: -2.5, nx: -0, ny: 1, kind: "wall", z: 304.53 },
    { x: -11500.25, y: 13000, nx: Math.SQRT1_2, ny: -Math.SQRT1_2, kind: "pole", z: 87.1 },
  ],
}

/** `value` with every −0 a 0, as JSON gives it. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

test("the parked spots, the farms, their centres and the lamps travel as sections after the JSON line, which holds their counts and the models, and come back to the bit, keys in their order", () => {
  const { parked, farms, centres, lamps } = baked
  const file = encodeMap({
    ...map,
    spawns: { ...map.spawns, parked },
    farms,
    lamps,
    derived: { ...map.derived, farms: centres },
  }).file
  const decoded = decodeMap(file)
  // to the bit (deepStrictEqual compares with Object.is), −0 read back as 0, as JSON did
  assert.deepEqual(decoded.spawns.parked, json(parked))
  assert.deepEqual(decoded.farms, farms)
  assert.deepEqual(decoded.derived.farms, json(centres))
  assert.deepEqual(decoded.lamps, json(lamps))
  assert.ok(Object.is(decoded.spawns.parked[0]!.rest.panda![1], 0))
  // the keys in the order the bake gives them, as JSON gave them
  assert.equal(
    JSON.stringify([decoded.spawns, decoded.farms, decoded.lamps, decoded.derived]),
    JSON.stringify([{ ...map.spawns, parked }, farms, lamps, { ...map.derived, farms: centres }]),
  )
  const line = JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as {
    readonly spawns: { readonly parked: unknown }
    readonly farms: unknown
    readonly lamps: unknown
    readonly derived: { readonly farms: unknown }
  }
  assert.deepEqual(
    [line.spawns.parked, line.farms, line.lamps, line.derived.farms],
    [{ spots: 3, rests: 4, models: ["panda", "ape", "truck", "carabinieri"] }, 3, 2, 6],
  )
})

test("the parked spots' flags name the models the line lists, whatever their order", () => {
  const { parked } = baked
  const file = encodeMap({ ...map, spawns: { ...map.spawns, parked } }).file
  const end = file.indexOf(10),
    line = JSON.parse(new TextDecoder().decode(file.subarray(0, end))) as {
      readonly spawns: { readonly parked: { readonly models: ReadonlyArray<string> } }
    }
  // the same flags under the models in another order: each bit names the line's model
  const models = ["carabinieri", "truck", "ape", "panda"]
  const other = new Uint8Array([
    ...new TextEncoder().encode(
      JSON.stringify({
        ...line,
        spawns: { ...line.spawns, parked: { ...line.spawns.parked, models } },
      }),
    ),
    ...file.subarray(end),
  ])
  const rests = decodeMap(other).spawns.parked.map((s) => Object.keys(s.rest).join(","))
  assert.deepEqual(rests, ["carabinieri,ape", "", "truck,panda"])
})

test("encodeMap throws on a graph coordinate off the decimetre, a resident that is no float32 and lanes of more values than their indices hold", () => {
  assert.throws(
    () => encodeMap({ ...map, graph: { ...map.graph, xy: [0, 0.15] } }),
    /graph xy: 0.15 at 1 is not a whole number of decimetres/,
  )
  assert.throws(
    () => encodeMap({ ...map, derived: { ...map.derived, residents: [0, 1.3] } }),
    /residents: 1.3 at 1 is not a float32/,
  )
  // with the other models' -1, 0, 1.5 and 1.6, one past what the indices hold
  const many = Array.from({ length: 32_765 }, (_, k) => k + 0.25)
  assert.throws(
    () =>
      encodeMap({
        ...map,
        lanes: packLanes({ panda: many, ape: [1.6], truck: [-1], carabinieri: [0, 1.5] }),
      }),
    /lanes: 32769 distinct values, past the 32768 their 2-byte indices hold/,
  )
})

test("encodeMap throws on a parked spot off the decimetre or the milliradian, a parked spot's field the file has no place for, a rest out of the models' order, a double that is not finite and a lamp of no kind it knows", () => {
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
    () => encodeMap(parked({ rest: { ape: [1, 0, 0], panda: [1, 0, 0] } })),
    /parked rests: spot 1's rest of panda is not in the order of panda, ape, truck, carabinieri/,
  )
  assert.throws(
    () => encodeMap(parked({ rest: { panda: [1, NaN, 0] } })),
    /parked rests: NaN at 3 is not finite/,
  )
  assert.throws(
    () => encodeMap({ ...map, derived: { ...map.derived, farms: [1, Infinity] } }),
    /farm centres: Infinity at 1 is not finite/,
  )
  const lamp = map.lamps[0]!
  assert.throws(
    () => encodeMap({ ...map, lamps: [lamp, { ...lamp, kind: "torch" as Lamp["kind"] }] }),
    /lamp kinds: torch at 1 is not wall or pole/,
  )
})
