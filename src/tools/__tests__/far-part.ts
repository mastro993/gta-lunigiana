import { newBits } from "../../sim/bits.ts"
import type { MonzoneMap } from "../../sim/map/index.ts"
import { packLanes } from "../../sim/map/lane-table.ts"
import { perLaneClass } from "../../sim/vehicles.ts"

/** What `readLookups` reads: per point (`POINTS`), each lookup's answers in its order; the bells near the station. */
export interface Lookups {
  readonly traffic: ReadonlyArray<ReadonlyArray<string>>
  readonly walk: ReadonlyArray<ReadonlyArray<string>>
  readonly parked: ReadonlyArray<ReadonlyArray<string>>
  readonly farms: ReadonlyArray<ReadonlyArray<string>>
  readonly owls: ReadonlyArray<ReadonlyArray<string>>
  readonly ambience: ReadonlyArray<ReadonlyArray<number>>
  readonly bells: ReadonlyArray<string>
}

const MONZONE_STATION = { x: -493.8, y: 436.9 }

const GROW = { x: 10_212, y: 6348 }

const POINTS: ReadonlyArray<readonly [number, number]> = Array.from({ length: 100 }, (_, k) => [
  MONZONE_STATION.x - 400 + 81.3 * (k % 10),
  MONZONE_STATION.y - 400 + 79.7 * Math.floor(k / 10),
])

const line = (n: number, x: number, y: number, step: number) =>
  Array.from({ length: n }, (_, k) => ({
    x: Math.round((x + step * k) * 10) / 10,
    y: Math.round((y + step * k * 0.7) * 10) / 10,
  }))

/** `bits` over `count` numbers: those set in `bits`, and none past them. */
const grown = (bits: Uint8Array, count: number) => {
  const all = newBits(count)
  all.set(bits)
  return all
}

/**
 * The map with a synthetic part beyond its south-west corner: the box and the heightmap grown
 * `GROW` west and south (its tiles not listed, a notch, so the anchor and every tile stay), 40
 * parked spots and 3 bells listed before the map's own, and a road of 30 edges after them, a
 * traffic and a walk edge each, none a farm edge. Its farms would lie in its own tiles, which are
 * not listed.
 */
export const farPart = (map: MonzoneMap): Partial<MonzoneMap> => {
  const { minX, minY, maxX, maxY } = map.bounds,
    { cell, cols, rows, x0, y0, ax = x0, ay = y0 } = map.heightmap,
    far = { x: minX - GROW.x + 500, y: minY - GROW.y + 500 }
  const spots = line(40, far.x, far.y, 23).map((at) => ({ ...map.spawns.parked[0]!, ...at }))
  const bells = line(3, far.x, far.y + 400, 300).map((at, k) => ({
    ...map.derived.bells[0]!,
    ...at,
    id: 2 ** 40 + k,
  }))
  const nodes = line(31, far.x + 600, far.y + 200, 17),
    first = map.graph.xy.length / 2,
    edgeCount = map.graph.edges.length / 3,
    added = Array.from({ length: 30 }, (_, k) => edgeCount + k)
  return {
    bounds: { minX: minX - GROW.x, minY: minY - GROW.y, maxX, maxY },
    heightmap: {
      ...map.heightmap,
      x0: x0 - GROW.x,
      y0: y0 - GROW.y,
      cols: cols + GROW.x / cell,
      rows: rows + GROW.y / cell,
      ax,
      ay,
    },
    spawns: { ...map.spawns, parked: [...spots, ...map.spawns.parked], police: undefined },
    graph: {
      xy: [...map.graph.xy, ...nodes.flatMap(({ x, y }) => [x, y])],
      edges: [...map.graph.edges, ...added.flatMap((_, k) => [first + k, first + k + 1, 0])],
      traffic: [...map.graph.traffic, ...added],
      walk: [...map.graph.walk, ...added],
    },
    lanes: packLanes(
      perLaneClass((cls) => [
        ...Array.from(map.lanes.slots[cls], (k) => map.lanes.table[k]!),
        ...added.flatMap(() => [-1, -1]),
      ]),
    ),
    farmEdges: grown(map.farmEdges, map.graph.traffic.length + added.length),
    derived: {
      ...map.derived,
      bells: [...bells, ...map.derived.bells],
    },
  }
}

/** Lookups round Monzone station on the map this process chose, as JSON keeps them (a number's bits). */
export const readLookups = async (): Promise<Lookups> => {
  const { graph, MAP } = await import("../../sim/map/index.ts")
  const { isResident, provideTile, tilesOver } = await import("../../sim/map/tiles.ts")
  const { tileFromDisk } = await import("../../sim/map/source.ts")
  const { trafficIndex, walkIndex } = await import("../../sim/edges.ts")
  const { spotsWithin } = await import("../../sim/population/parked.ts")
  const { farmsNear } = await import("../../sim/population/farms.ts")
  const { ambienceAt, bells, owlsNear } = await import("../../audio/places.ts")
  const { x, y } = MONZONE_STATION
  for (const key of tilesOver(x - 2000, y - 2000, x + 2000, y + 2000))
    if (!isResident(key)) provideTile(tileFromDisk(key))
  const edge = (e: number) => {
    const a = graph.edgeA(e),
      b = graph.edgeB(e)
    return `${graph.nodeX(a)},${graph.nodeY(a)} ${graph.nodeX(b)},${graph.nodeY(b)}`
  }
  const spot = (i: number) => `${MAP.spawns.parked[i]!.x},${MAP.spawns.parked[i]!.y}`
  return {
    traffic: POINTS.map(([x, y]) => [
      edge(trafficIndex.nearest(x, y)),
      ...trafficIndex.around(x, y, [0, 150]).map(edge),
    ]),
    walk: POINTS.map(([x, y]) => [
      edge(walkIndex.nearest(x, y)),
      ...walkIndex.around(x, y, [20, 200]).map(edge),
    ]),
    parked: POINTS.map(([x, y]) => spotsWithin({ x, y }, 150).map(spot)),
    farms: POINTS.map(([x, y]) => farmsNear(x, y, 400).map((f) => `${f.x},${f.y}`)),
    owls: POINTS.map(([x, y]) => owlsNear(x, y, 900).map((o) => `${o.key} ${o.x},${o.y},${o.z}`)),
    ambience: POINTS.map(([x, y]) => {
      const { forest, open, built } = ambienceAt(x, y)
      return [forest, open, built]
    }),
    bells: bells
      .filter((b) => (b.x - MONZONE_STATION.x) ** 2 + (b.y - MONZONE_STATION.y) ** 2 < 5000 ** 2)
      .map((b) => `${b.key} ${b.x},${b.y} ${b.pitch} ${b.seed}`),
  }
}
