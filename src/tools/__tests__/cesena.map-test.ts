// Cesena's roads and river as built (cesena.test.ts, in pnpm test, checks its landmarks and its
// start): the clearance under every road bridge, the Secante, the region's one trunk road, with its
// slip roads: driven by traffic but no Ape, and nobody walking them or parked by them; and every
// piece of the Savio. The vectors live in the tiles: these checks read the map whole, joined.
import assert from "node:assert/strict"
import { test } from "node:test"

import { forkShares } from "../../sim/map/__tests__/fork-checks.ts"
import { inflowsReachPlay } from "../../sim/map/__tests__/off-map-checks.ts"
import { overpassShortfalls } from "../../sim/map/__tests__/overpass-checks.ts"
import { isMotorRoad } from "../../sim/map/kinds.ts"
import { offsetAt } from "../../sim/map/lane-table.ts"
import { segDist2 } from "../geometry.ts"
import { wholeMap } from "../map-file.ts"
import { OFF_MAP } from "../off-map.ts"

const map = wholeMap("cesena")
const roadOf = (edge: number) => map.roads[map.graph.edges[3 * edge + 2]!]!

// A road without its line would pass every check below unchecked.
test("Cesena: every road has its line", () => {
  assert.ok(map.roads.length > 0, "no roads")
  for (const r of map.roads)
    assert.ok(r.pts.length >= 4 && r.z.length * 2 === r.pts.length, `road ${r.id} has no line`)
})

test("Cesena connects Cesena, Cesenatico and Mercato Saraceno in its traffic network", () => {
  const towns = ["Cesena", "Cesenatico", "Mercato Saraceno"].map((name) => {
    const district = map.districts.find((candidate) => candidate.name === name)
    assert.ok(district, `missing ${name}`)
    return district
  })
  const nodes = new Set<number>()
  for (const edge of map.graph.traffic) {
    nodes.add(map.graph.edges[3 * edge]!)
    nodes.add(map.graph.edges[3 * edge + 1]!)
  }
  assert.ok(nodes.size > 0, "no connected traffic network")
  for (const town of towns) {
    let nearest = Infinity
    for (const node of nodes)
      nearest = Math.min(
        nearest,
        Math.hypot(map.graph.xy[2 * node]! - town.x, map.graph.xy[2 * node + 1]! - town.y),
      )
    assert.ok(nearest < 1000, `${town.name} is ${nearest.toFixed(1)} m from the traffic network`)
  }
})

test("the Savio uses its mapped riverbanks rather than the mountain-stream default", () => {
  const savio = map.water.filter((water) => water.name?.includes("Savio"))
  assert.ok(savio.length > 0)
  assert.ok(savio.every((water) => water.w > 8 && water.w <= 120))
})

// Regression: the map's rivers came in across its edges with no catchment, so the Savio drained 99 km² where it meets the
// Borello, and ran a few centimetres deep between the banks it is drawn with.
test("Cesena: the Savio and the Marecchia bring the basins they have beyond the map", () => {
  /** The most the samples of `name` within 50 m of (x, y) drain, km². */
  const drains = (name: string, x: number, y: number) =>
    Math.max(
      ...map.water
        .filter((w) => w.name === name)
        .flatMap(({ pts, area }) =>
          area.filter((_, k) => Math.hypot(pts[2 * k]! - x, pts[2 * k + 1]! - y) < 50),
        ),
    )
  // Arpae's sub-basins (off-map.ts): 427.3 km² of the Savio's own and 128.7 of the Borello's where they meet; 461.9 of the
  // Marecchia's below the San Marino's mouth.
  for (const [name, x, y, km2] of [
    ["Fiume Savio", -4686, -9671, 556],
    ["Torrente Borello", -4686, -9671, 128.7],
    ["Marecchia", 13049, -17584, 461.9],
  ] as const) {
    const read = drains(name, x, y)
    assert.ok(
      Math.abs(read - km2) < 1,
      `the ${name} drains ${read} km² at (${x}, ${y}), not ${km2}`,
    )
  }
})

test("Cesena: every stream OFF_MAP brings in is in play, and reads its area", () => {
  inflowsReachPlay(map.water, OFF_MAP.cesena)
})

// Regression: two side arms of the Savio carried all of it beside it, 1.5 m over it at the usual flow.
test("Cesena: no fork's arms carry more than the river brings them", () => {
  const { forks, over } = forkShares(map.water)
  assert.ok(forks > 4, `${forks} forks`)
  // A known limit: on the flat plain by Cesenatico D8 runs this arm's first 45 m backwards, so the 33 km² of the canal that
  // joins it there reach the Mesola too, and both count them.
  assert.deepEqual(
    over.filter((fork) => !fork.startsWith("141816766 and 141819343 ")),
    [],
  )
})

test("Cesena: every road under a road bridge keeps its clearance", () => {
  assert.ok(
    map.roads.some((r) => r.bridge === true),
    "no road bridge to check",
  )
  // Three crossings the road profiles leave short, a known limit of this map (their profiles are as
  // built). Each must still fall short, so a fix drops it from here.
  const known = ["trunk bridge 24777299 ", "primary bridge 28971586 ", "trunk bridge 164195764 "],
    shortfalls = overpassShortfalls(map.roads)
  assert.deepEqual(
    shortfalls.filter((s) => !known.some((k) => s.startsWith(k))),
    [],
  )
  for (const k of known)
    assert.ok(
      shortfalls.some((s) => s.startsWith(k)),
      `${k.trim()} clears its road now: drop it from the known shortfalls`,
    )
})

// Regression: the Secante's slip roads, primary by class, were walked and parked by, and Apes drove the trunk road.
test("Cesena: the Secante (SS726) is trunk and its slip roads ramps; traffic drives them, no Ape, and nobody walks or parks there", () => {
  const motor = map.roads.filter(isMotorRoad)
  assert.ok(motor.some((r) => r.ref === "SS726" && r.cls === "trunk"))
  assert.ok(motor.some((r) => r.ramp === true && r.cls === "primary"))
  assert.ok(map.graph.traffic.some((e) => roadOf(e).cls === "trunk"))
  assert.ok(map.graph.walk.every((e) => !isMotorRoad(roadOf(e))))
  // An Ape's lanes (b → a, a → b per traffic edge) are −1 on every motor road.
  map.graph.traffic.forEach((e, k) => {
    if (isMotorRoad(roadOf(e)))
      assert.ok(
        offsetAt(map.lanes, "ape", 2 * k) < 0 && offsetAt(map.lanes, "ape", 2 * k + 1) < 0,
        `an Ape lane on edge ${e}`,
      )
  })
  // A parked car stands w/2 + 1 m off its road's centreline: none that near a motor road's.
  assert.ok(map.spawns.parked.length > 0, "no parked spots")
  for (const s of map.spawns.parked)
    for (const r of motor)
      for (let i = 0; i + 3 < r.pts.length; i += 2)
        assert.ok(
          segDist2(s.x, s.y, r.pts[i]!, r.pts[i + 1]!, r.pts[i + 2]!, r.pts[i + 3]!).d2 >
            (r.w / 2 + 1.5) ** 2,
          `a car parked at (${s.x}, ${s.y}) by ${r.cls} ${r.id}`,
        )
})
