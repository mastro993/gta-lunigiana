/**
 * A far part for the lookups the game draws on (`far-part.long-test.ts`): `farPart` grows
 * Lunigiana's map by a synthetic part beyond its south-west corner, as a new part far off grows a
 * region (its box, its heightmap, parked spots, farms, bells and roads of its own, listed before or
 * after the map's), and `readLookups` reads, round Monzone station, every lookup whose cells or
 * seeds count from the region's anchor or an item's own id: what such a part must not move.
 * Neither imports a map module before the map is chosen.
 */
import type { MonzoneMap } from "../../sim/map/index.ts"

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

/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }

/** How far the far part grows the box west and south, m: on the 4 m heightmap, off every lookup's cell (16, 32, 64, 100, 500 m) and the 2 km tiles. */
const GROW = { x: 10_212, y: 6348 }

/** Points within 400 m of Monzone station, where the lookups are read. */
const POINTS: ReadonlyArray<readonly [number, number]> = Array.from({ length: 100 }, (_, k) => [
  STATION.x - 400 + 81.3 * (k % 10),
  STATION.y - 400 + 79.7 * Math.floor(k / 10),
])

/** `n` points along a line from (x, y), `step` m apart east and north, on the decimetre as the map holds them. */
const line = (n: number, x: number, y: number, step: number) =>
  Array.from({ length: n }, (_, k) => ({
    x: Math.round((x + step * k) * 10) / 10,
    y: Math.round((y + step * k * 0.7) * 10) / 10,
  }))

/**
 * The map with a synthetic part beyond its south-west corner: the box and the heightmap grown
 * `GROW` west and south (its tiles not listed, a notch, so the anchor and every tile stay), 40
 * parked spots, 20 farms and 3 bells listed before the map's own, and a road of 30 edges after
 * them, a traffic and a walk edge each.
 */
export const farPart = (map: MonzoneMap): Partial<MonzoneMap> => {
  const { minX, minY, maxX, maxY } = map.bounds,
    { cell, cols, rows, x0, y0, ax = x0, ay = y0 } = map.heightmap,
    far = { x: minX - GROW.x + 500, y: minY - GROW.y + 500 }
  const spots = line(40, far.x, far.y, 23).map((at) => ({ ...map.spawns.parked[0]!, ...at }))
  const farms = line(20, far.x + 300, far.y, 41)
  const bells = line(3, far.x, far.y + 400, 300).map((at, k) => ({
    ...map.derived.bells[0]!,
    ...at,
    id: 1_099_511_627_776 + k, // 2^40 on: no survey or OSM id
  }))
  // The road: nodes after the map's, its edges after the map's, each a traffic and a walk edge
  // (no lane for any model, no resident), on the map's first road's attributes.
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
    farms: [...farms.map(() => ({ building: 0, rural: true, pen: false })), ...map.farms],
    graph: {
      xy: [...map.graph.xy, ...nodes.flatMap(({ x, y }) => [x, y])],
      edges: [...map.graph.edges, ...added.flatMap((_, k) => [first + k, first + k + 1, 0])],
      traffic: [...map.graph.traffic, ...added],
      walk: [...map.graph.walk, ...added],
    },
    lanes: Object.fromEntries(
      Object.entries(map.lanes).map(([model, lanes]) => [
        model,
        [...lanes, ...added.flatMap(() => [-1, -1])],
      ]),
    ) as unknown as MonzoneMap["lanes"],
    derived: {
      ...map.derived,
      bells: [...bells, ...map.derived.bells],
      residents: [...map.derived.residents, ...added.map(() => 0)],
      farms: [...farms.flatMap(({ x, y }) => [x, y]), ...map.derived.farms],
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
  // Every tile an owl's square round the points reads in memory, as round the player.
  const { x, y } = STATION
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
      .filter((b) => (b.x - STATION.x) ** 2 + (b.y - STATION.y) ** 2 < 5000 ** 2)
      .map((b) => `${b.key} ${b.x},${b.y} ${b.pitch} ${b.seed}`),
  }
}
