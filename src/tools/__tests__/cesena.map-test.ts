// Cesena's roads and river as built (cesena.test.ts, in pnpm test, checks its landmarks and its
// start): the clearance under every road bridge, the Secante, the region's one trunk road, with its
// slip roads: driven by traffic but no Ape, and nobody walking them or parked by them; and every
// piece of the Savio. The vectors live in the tiles: these checks read the map whole, joined.
import assert from "node:assert/strict"
import { test } from "node:test"

import { moveCircles } from "../../sim/collide.ts"
import { overpassShortfalls } from "../../sim/map/__tests__/overpass-checks.ts"
import {
  MANUZZI_ACCESS,
  manuzziFencePoint,
  manuzziPoint,
  masiniPoint,
} from "../../sim/map/cesena-access.ts"
import { isMotorRoad } from "../../sim/map/kinds.ts"
import { offsetAt } from "../../sim/map/lane-table.ts"
import { centroid, pointInRing, segDist2 } from "../geometry.ts"
import { wholeMap } from "../map-file.ts"

const map = wholeMap("cesena")
const roadOf = (edge: number) => map.roads[map.graph.edges[3 * edge + 2]!]!

test("Piazza del Popolo has a paved surface that reaches Fontana Masini", () => {
  const fountain = map.pois.find((p) => p.name === "Fontana Masini")
  assert.ok(fountain, "missing Fontana Masini")
  assert.ok(
    map.areas.some(
      (a) =>
        a.name === "Piazza del Popolo" &&
        a.kind === "paved" &&
        pointInRing(fountain.x, fountain.y, a.rings[0]!),
    ),
    "Fontana Masini must sit inside the paved square",
  )
})

const crossing = (
  kind: "walk" | "drive",
  [x, y]: readonly [number, number],
  [bx, by]: readonly [number, number],
) => {
  const flat = map.walls[kind],
    walls = []
  for (let k = 0; k < flat.length; k += 4) {
    const ax = flat[k]!,
      ay = flat[k + 1]!,
      ex = flat[k + 2]!,
      ey = flat[k + 3]!
    if (
      Math.max(ax, ex) < Math.min(x, bx) - 2 ||
      Math.min(ax, ex) > Math.max(x, bx) + 2 ||
      Math.max(ay, ey) < Math.min(y, by) - 2 ||
      Math.min(ay, ey) > Math.max(y, by) + 2
    )
      continue
    walls.push({ ax, ay, bx: ex, by: ey })
  }
  const radius = kind === "walk" ? 0.35 : 0.95
  return moveCircles({ x, y }, [{ x: 0, y: 0 }], { x: bx - x, y: by - y }, radius, walls)
}

test("Fontana Masini blocks feet and wheels at its outer step, not across the square", () => {
  const site = map.pois.find((p) => p.id === -354608075)
  assert.ok(site)
  const p = (u: number, v: number) => masiniPoint(site.x, site.y, u, v)
  for (const kind of ["walk", "drive"] as const) {
    assert.ok(crossing(kind, p(0, -7), p(0, 0)).blocked)
    assert.ok(crossing(kind, p(7, 0), p(0, 0)).blocked)
    assert.ok(!crossing(kind, p(-7, -5.2), p(7, -5.2)).blocked)
  }
  assert.ok(
    !crossing("walk", p(6, 3.64), p(4.44, 3.64)).blocked,
    "clipped corner should remain clear",
  )
})

test("the Manuzzi perimeter stops passage except at the open spectator gates", () => {
  for (const kind of ["walk", "drive"] as const) {
    for (const side of MANUZZI_ACCESS) {
      const p = (along: number, inward: number) => manuzziFencePoint(side, along, inward)
      const fence = side.gate + (side.gate > 0 ? -12 : 12)
      assert.ok(crossing(kind, p(fence, -2.5), p(fence, 2.5)).blocked)
      assert.ok(!crossing(kind, p(side.gate, -2.5), p(side.gate, 2.5)).blocked)
    }
    assert.ok(
      !crossing(kind, [1441.1, 192.5], [1451.5, 214]).blocked,
      "Via dello Stadio must stay open",
    )
  }
})

test("the Manuzzi stands stop feet and wheels without closing the walk onto the pitch", () => {
  for (const kind of ["walk", "drive"] as const) {
    for (const [outside, inside] of [
      [manuzziPoint(-56, 1), manuzziPoint(-47, 1)],
      [manuzziPoint(62, 1), manuzziPoint(56, 1)],
      [manuzziPoint(0, -82), manuzziPoint(0, -75)],
      [manuzziPoint(0, 82), manuzziPoint(0, 75)],
      [manuzziPoint(33, 40), manuzziPoint(37, 40)],
      [manuzziPoint(42, 51), manuzziPoint(42, 58)],
    ] as const)
      assert.ok(crossing(kind, outside, inside).blocked, `${kind} passes through a stand`)
    assert.ok(!crossing(kind, manuzziPoint(-56, 53.65), manuzziPoint(-29, 53.65)).blocked)
    assert.ok(!crossing(kind, manuzziPoint(-29, 53.65), manuzziPoint(-29, 46)).blocked)
  }
  const { xy, edges, traffic } = map.graph
  assert.ok(
    traffic.some((e) => {
      if (roadOf(e).id !== 23487623) return false
      return [edges[3 * e]!, edges[3 * e + 1]!].some(
        (node) => Math.hypot(xy[2 * node]! - 1451.5, xy[2 * node + 1]! - 214) < 0.1,
      )
    }),
    "traffic must still reach the end of Via dello Stadio beside the northern stand",
  )
})

test("the Manuzzi goal nets and dugouts are solid without fencing the goal mouths", () => {
  for (const kind of ["walk", "drive"] as const) {
    for (const sign of [-1, 1]) {
      assert.ok(!crossing(kind, manuzziPoint(0, sign * 50), manuzziPoint(0, sign * 52.75)).blocked)
      assert.ok(
        crossing(kind, manuzziPoint(0, sign * 52.75), manuzziPoint(0, sign * 54.45)).blocked,
      )
      assert.ok(
        crossing(kind, manuzziPoint(-34.04, sign * 9.2), manuzziPoint(-34.04, sign * 13)).blocked,
      )
    }
  }
})

test("Piazza Aguselli has the two mapped parking surfaces and a label on the main lot", () => {
  const areas = map.areas.filter((a) => a.kind === "parking" && a.name === "Piazza Aguselli")
  assert.equal(areas.length, 2)
  const label = map.pois.find((p) => p.name === "Parcheggio Piazza Aguselli")
  assert.ok(label)
  assert.ok(areas.some((area) => pointInRing(label.x, label.y, area.rings[0]!)))
  assert.ok(areas.some((area) => pointInRing(93, -369, area.rings[0]!)))
})

test("Cesena builds the Rocca's courtyard and survey-matched building heights", () => {
  const fortress = map.buildings.filter((b) => b.id === 1083815),
    walls = fortress.filter((b) => b.holes?.length)
  assert.equal(walls.length, 1, "only the curtain walls enclose a courtyard")
  assert.equal(walls[0]!.h, 7.9)
  assert.deepEqual(
    fortress
      .filter((b) => !b.holes?.length)
      .map((b) => b.h)
      .toSorted((a, b) => a - b),
    [10, 10, 18],
    "only the measured keep uses the surveyed height; the other towers keep their default",
  )
  assert.ok(
    map.buildings.some((b) => b.name === "Cesena" && b.type === "station" && b.h === 4.4),
    "the main station building should use its surveyed height",
  )
})

test("the Manuzzi's two open roofs use surveyed elevations and leave the pitch exposed", () => {
  const name = "Orogel Stadium Dino Manuzzi",
    stadium = map.pois.find((p) => p.name === name),
    roofs = map.areas.filter((a) => a.kind === "roof" && a.name === name)
  assert.ok(stadium, "missing the stadium")
  const pitch = map.areas.find(
    (a) => a.kind === "pitch" && pointInRing(stadium.x, stadium.y, a.rings[0]!),
  )
  assert.ok(pitch, "missing the stadium pitch")
  const [x, y] = centroid(pitch.rings[0]!)
  assert.deepEqual(
    roofs.map((a) => a.level).toSorted((a, b) => a! - b!),
    [40.9, 48.3],
  )
  assert.ok(roofs.every((a) => !pointInRing(x, y, a.rings[0]!)))
})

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

test("Cesena: every road under a road bridge keeps its clearance", () => {
  assert.ok(
    map.roads.some((r) => r.bridge === true),
    "no road bridge to check",
  )
  // Six crossings the road profiles leave short, a known limit of this map (their profiles are as
  // built). Each must still fall short, so a fix drops it from here.
  const known = [
      "primary bridge 23130298 ",
      "trunk bridge 24777299 ",
      "primary bridge 28971586 ",
      "trunk bridge 164195764 ",
      "service bridge 1202071335 ",
      "unclassified bridge 1508985013 ",
    ],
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
