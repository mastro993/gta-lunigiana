import assert from "node:assert/strict"
import { test } from "node:test"

import { nameFromAddresses } from "../addresses.ts"
import { extractRoads, type RoadF } from "../features.ts"
import { fromLocal, type V } from "../geometry.ts"
import type { Osm, Tags } from "../osm.ts"

/** An empty OSM extract, `line`, which adds a way through points with tags, and `address`, a node with `addr:street`. */
const extract = () => {
  const osm: Osm = { nodes: new Map(), ways: new Map(), relations: new Map() }
  const node = (id: string, x: number, y: number, tags: Tags = {}) => {
    const [lat, lon] = fromLocal(x, y)
    osm.nodes.set(id, { id, lat, lon, tags })
  }
  const line = (id: string, pts: ReadonlyArray<readonly [number, number]>, tags: Tags = {}) => {
    pts.forEach(([x, y], k) => node(`${id}:${k}`, x, y))
    osm.ways.set(id, {
      id,
      nds: pts.map((_, k) => `${id}:${k}`),
      tags: { highway: "service", ...tags },
    })
  }
  const address = (id: string, x: number, y: number, street: string) =>
    node(id, x, y, { "addr:street": street })
  return { osm, line, address }
}
/** No clip: each way whole. */
const whole = (pts: ReadonlyArray<V>) => [[...pts]]
const names = (roads: ReadonlyArray<RoadF>) => roads.map((r) => [r.id, r.name])

test("nameFromAddresses: an address names the unnamed play-area road it stands by", () => {
  const { osm, line, address } = extract()
  line("1", [
    [0, 0],
    [50, 0],
  ])
  address("a", 20, 8, "Roma")
  address("b", 30, -6, "Via Roma")
  address("c", 40, 6, "Via Roma")
  const roads = extractRoads(osm, whole)
  nameFromAddresses(osm, roads)
  // The street with the most votes; a name without "Via" gets it.
  assert.deepEqual(names(roads), [[1, "Via Roma"]])
})

// Regression: "Via " went before every street that did not open with it, so Cesena's 70727028 read
// "Via Strada Provinciale Cervese" and 68666518 "Via Piazza Aguselli", and Lunigiana's 124358089
// "Via via Nazionale".
test("nameFromAddresses: a street that opens with its kind of street keeps it, its first letter a capital", () => {
  const { osm, line, address } = extract()
  const streets = [
    "Piazza Aguselli",
    "Strada Provinciale Cervese",
    "via XXV Aprile",
    "Località Bini",
    "Loc. La Peschiera",
    "Vicolo Venezia",
    "Cesare Battisti",
    "Ca' Galassi",
  ]
  streets.forEach((street, k) => {
    line(`${k + 1}`, [
      [0, 200 * k],
      [50, 200 * k],
    ])
    address(`a${k}`, 20, 200 * k + 5, street)
  })
  const roads = extractRoads(osm, whole)
  nameFromAddresses(osm, roads)
  assert.deepEqual(
    roads.map((r) => r.name),
    [
      "Piazza Aguselli",
      "Strada Provinciale Cervese",
      "Via XXV Aprile",
      "Località Bini",
      "Loc. La Peschiera",
      "Vicolo Venezia",
      "Via Cesare Battisti",
      "Via Ca' Galassi",
    ],
  )
})

// Regression: each spelling voted as a street of its own, so Lunigiana's service way 124358089 took
// "Via via Nazionale" by the one address that spells it so, while Via Nazionale's own addresses
// named the way they stand by; Cesena's 161037288 took "Via del lavoro" by one of Via del Lavoro's
// 114 addresses, and Lunigiana's 136031461 read "VIA ENZO MONALI".
test("nameFromAddresses: a street's spellings vote as one street, which reads as most of its addresses spell it", () => {
  const { osm, line, address } = extract()
  line("1", [
    [0, 0],
    [50, 0],
  ])
  line("2", [
    [0, 200],
    [50, 200],
  ])
  line("3", [
    [0, 400],
    [50, 400],
  ])
  address("a", 10, 5, "Via Nazionale")
  address("b", 30, 5, "Via Nazionale")
  address("c", 20, 205, "via Nazionale")
  address("d", 40, 205, "Via del lavoro")
  address("e", 10, 405, "VIA DEL LAVORO")
  address("f", 20, 405, "Via del Lavoro")
  address("g", 30, 405, "Via del Lavoro")
  const roads = extractRoads(osm, whole)
  nameFromAddresses(osm, roads)
  assert.deepEqual(names(roads), [
    [1, "Via Nazionale"],
    [2, undefined],
    [3, "Via del Lavoro"],
  ])
})

// Regression: Fosdinovo's extract holds a farm shop with addr:street=SS63 (node 7013677166) in the
// notch, 48 m from the SS63 (way 140771655) and 11 m from a driveway beyond the play area: it named
// the play area's nearest road, tertiary 693993316, 604 m off, "Via SS63". By fosdinovo's west edge
// an address of Via Canepari (10149225937) 14 m from an unnamed road beyond it (698929403) named
// service road 698929404 in play, 20 m off; the L took names from addresses 3-8 km away.
test("nameFromAddresses: an address by a road beyond the play area, or out of reach, names no road in it", () => {
  const { osm, line, address } = extract()
  line("1", [
    [0, 0],
    [100, 0],
  ]) // in play
  line("2", [
    [0, 30],
    [100, 30],
  ]) // beyond the play area, 7 m from the address, which stands 25 m from way 1
  line("3", [
    [1000, 0],
    [1100, 0],
  ]) // in play, 150 m from the other address
  address("a", 95, 25, "SS63")
  address("b", 1050, 150, "Vallecchia")
  const roads = extractRoads(osm, whole).filter((r) => r.id !== 2)
  nameFromAddresses(osm, roads)
  assert.deepEqual(names(roads), [
    [1, undefined],
    [3, undefined],
  ])
})

test("nameFromAddresses: an address by the piece of a way beyond the play area names its pieces in play; by a named road, none", () => {
  const { osm, line, address } = extract()
  // Way 1 runs out of the play area at x 100: its piece beyond it lies by the address.
  line("1", [
    [0, 0],
    [100, 0],
    [200, 0],
  ])
  line("2", [
    [0, 40],
    [200, 40],
  ])
  line(
    "3",
    [
      [0, 80],
      [200, 80],
    ],
    { name: "Via Dante" },
  )
  address("a", 195, 5, "Via Garibaldi")
  address("b", 5, 75, "Via Mazzini") // by Via Dante, which OSM names: no vote, so way 2 stays unnamed
  const roads = extractRoads(osm, whole).map((r) =>
    r.id === 1 ? { ...r, pts: r.pts.slice(0, 2) } : r,
  )
  nameFromAddresses(osm, roads)
  assert.deepEqual(names(roads), [
    [1, "Via Garibaldi"],
    [2, undefined],
    [3, "Via Dante"],
  ])
})

// Cesena's way 23562742 is Via Fiorenzuola's by 19 of its addresses, and the 4 of Via Emilia Levante
// beyond the play area's east edge vote for it too: the street seen first took it.
test("nameFromAddresses: a way two streets vote for takes the one with more votes for it", () => {
  const { osm, line, address } = extract()
  line("1", [
    [0, 0],
    [100, 0],
  ])
  address("a", 10, 5, "Via Emilia Levante")
  for (const [k, x] of [20, 40, 60].entries()) address(`f${k}`, x, 5, "Via Fiorenzuola")
  const roads = extractRoads(osm, whole)
  nameFromAddresses(osm, roads)
  assert.deepEqual(names(roads), [[1, "Via Fiorenzuola"]])
})

// Regression: a sidewalk, a crossing or a mountain path by the houses took their street, so the HUD,
// which names paths by OSM's name alone, would have read "Via SS63 Passo del Cerreto" on a dirt path
// (way 45317108) and "Via Strada Statale Aurelia" on another (711077942).
test("nameFromAddresses: a path takes no name from addresses; the road by its street's other addresses takes it as any second way", () => {
  const { osm, line, address } = extract()
  line(
    "1",
    [
      [0, 0],
      [100, 0],
    ],
    { highway: "footway" },
  )
  line("2", [
    [0, 30],
    [100, 30],
  ])
  address("a", 30, 5, "Via Roma") // by the footway
  address("b", 60, 5, "Via Roma") // by the footway
  address("c", 50, 25, "Via Roma") // by the road, one vote: too few
  const roads = extractRoads(osm, whole)
  nameFromAddresses(osm, roads)
  assert.deepEqual(names(roads), [
    [1, undefined],
    [2, undefined],
  ])
  // Two by the road, all its votes: the street's other way, as a street drawn as several ways.
  address("d", 70, 25, "Via Roma")
  const again = extractRoads(osm, whole)
  nameFromAddresses(osm, again)
  assert.deepEqual(names(again), [
    [1, undefined],
    [2, "Via Roma"],
  ])
})

// Regression: Cesena's Via Fenili is drawn as two tertiary ways that meet at a node; its addresses
// named 212164639 and left 1125634708 unnamed, though 8 of the 9 addresses by it are Via Fenili's.
test("nameFromAddresses: a street drawn as several ways names each way more than half of whose votes, 2 or more, are its", () => {
  const { osm, line, address } = extract()
  // Six ways 200 m apart, so each address votes for the one it stands by, at its middle vertex.
  const way = (id: number, votes: ReadonlyArray<string>, tags: Tags = {}) => {
    const y = 200 * id
    line(
      `${id}`,
      [
        [0, y],
        [50, y],
        [100, y],
      ],
      tags,
    )
    votes.forEach((street, k) => address(`${id}:${k}`, 45 + 5 * k, y + 5, street))
  }
  way(1, ["Via Fenili", "Via Fenili", "Via Fenili"]) // the street's way
  way(2, ["Via Fenili", "Via Fenili"])
  way(3, ["Via Fenili"]) // one vote
  way(4, ["Via Fenili", "Via Fenili", "Via Verdi", "Via Verdi"]) // no street has more than half
  way(5, ["Via Verdi", "Via Verdi", "Via Verdi"]) // Via Verdi's way
  way(6, ["Via Fenili", "Via Fenili"], { highway: "footway" }) // a path keeps OSM's name alone
  const roads = extractRoads(osm, whole)
  nameFromAddresses(osm, roads)
  assert.deepEqual(names(roads), [
    [1, "Via Fenili"],
    [2, "Via Fenili"],
    [3, undefined],
    [4, undefined],
    [5, "Via Verdi"],
    [6, undefined],
  ])
})

// Regression: steps took their street from addresses, as footways did before #376: Lunigiana's steps
// 375205230 read "Via Aurelia" and 1030113626 "Via Piazza Aeronautica".
test("nameFromAddresses: steps take no name from addresses, as a path does", () => {
  const { osm, line, address } = extract()
  line(
    "1",
    [
      [0, 0],
      [50, 0],
      [100, 0],
    ],
    { highway: "steps" },
  )
  address("a", 45, 5, "Via Aurelia")
  address("b", 55, 5, "Via Aurelia")
  const roads = extractRoads(osm, whole)
  nameFromAddresses(osm, roads)
  assert.deepEqual(names(roads), [[1, undefined]])
})
