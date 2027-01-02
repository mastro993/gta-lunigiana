import assert from "node:assert/strict"
import { test } from "node:test"

import { atGrade } from "../../sim/map/ground.ts"
import { MAP } from "../../sim/map/index.ts"
import { BORE_KERB } from "../../sim/map/kinds.ts"
import { setTileSource, tileFromDisk } from "../../sim/map/source.ts"
import {
  dropTile,
  isResident,
  placeAt,
  provideTile,
  residentTiles,
  tilesOver,
} from "../../sim/map/tiles.ts"
import { locationAt, roadOn } from "../location.ts"
import { liftedNear, roadOracle } from "./road-oracle.ts"
import { layersAround } from "./tile-paint.ts"

/** Takes into memory, from disk, the tiles a lookup at each point reads: the host keeps those round the player. */
const residentAt = (...points: ReadonlyArray<readonly [number, number]>) => {
  for (const [x, y] of points)
    for (const key of tilesOver(x, y, x, y)) if (!isResident(key)) provideTile(tileFromDisk(key))
}

test("the Carabinieri station is on Via Cesare Battisti, by the station", () => {
  residentAt([-414.4, 433.1])
  assert.deepEqual(locationAt(-414.4, 433.1, atGrade(-414.4, 433.1)), {
    road: "Via Cesare Battisti",
    district: "Monzone (Stazione)",
  })
})

test("deep in the woods there is no road", () => {
  residentAt([300, -300])
  assert.equal(locationAt(300, -300, atGrade(300, -300)).road, undefined)
})

// Regression: only named roads were searched, so on an unnamed road the HUD showed a side street within 15 m.
test("on an unnamed road, the side street beside it is not named", () => {
  residentAt([-689, 852])
  assert.equal(locationAt(-689, 852, atGrade(-689, 852)).road, undefined)
})

// Regression: every path was passed over, so in Equi Terme's lanes the HUD named the road nearby or nothing.
test("on Via Buca, the pedestrian lane OSM names in Equi Terme, the HUD names it", () => {
  const equi = MAP.districts.find((d) => d.name === "Equi Terme")!
  residentAt([equi.x, equi.y])
  // Via Buca's line in the place round the district's centre, by its name and class, and the middle of its longest segment.
  const { ids, items } = placeAt(equi.x, equi.y).vectors.roads
  const k = ids.findIndex(
    (id) => MAP.roads[id]!.name === "Via Buca" && MAP.roads[id]!.cls === "path",
  )
  const { pts } = items[k]!
  let x = 0,
    y = 0,
    longest = 0
  for (let s = 0; s + 3 < pts.length; s += 2) {
    const length = Math.hypot(pts[s + 2]! - pts[s]!, pts[s + 3]! - pts[s + 1]!)
    if (length > longest)
      [longest, x, y] = [length, (pts[s]! + pts[s + 2]!) / 2, (pts[s + 1]! + pts[s + 3]!) / 2]
  }
  residentAt([x, y])
  assert.equal(locationAt(x, y, atGrade(x, y)).road, "Via Buca")
})

/** A straight road of the hand-built scenes: its class's name, its line, level from end to end unless `more` gives its levels, and what else it is. */
const road = (
  name: string | undefined,
  pts: ReadonlyArray<number>,
  z: number,
  more: {
    w?: number
    cls?: string
    ref?: string
    bridge?: boolean
    tunnel?: boolean
    z?: ReadonlyArray<number>
  } = {},
) => ({
  cls: "secondary",
  w: 7,
  name,
  pts,
  z: Array.from(pts.slice(0, pts.length / 2), () => z) as ReadonlyArray<number>,
  ...more,
})

// Regression: steps took no name from addresses any more ("Via Aurelia" on 375205230), and on a
// flight with no name the HUD named no street, where beside an unnamed path it names the road.
test("a path or a flight of steps is named by its name, never by its ref: on one without a name, the road beside it", () => {
  const path = { cls: "path", w: 1.5 }
  const scene = [
    road("Via Alta", [0, 0, 100, 0], 100),
    road("Via Buca", [0, 10, 100, 10], 100, path),
    road(undefined, [0, -10, 100, -10], 100, { ...path, ref: "172" }),
    road(undefined, [200, -5, 300, -5], 100, { cls: "steps", w: 2 }),
    road("Via Alta", [200, 0, 300, 0], 100),
  ]
  const at = (x: number, y: number) => roadOn(scene, x, y, 100, 100)
  assert.equal(at(50, 9), "Via Buca")
  assert.equal(at(50, -9), "Via Alta", "a CAI path's trail number is no name")
  for (const code of ["291", "37B", "V1"])
    assert.equal(
      roadOn([scene[0]!, road(code, [0, 10, 100, 10], 100, path)], 50, 9, 100, 100),
      "Via Alta",
      `nor is a code as its name, ${code}`,
    )
  assert.equal(at(250, -5), "Via Alta", "steps with no name")
})

// Regression (issue #269): the nearest line in plan won, whatever its level, so in a tunnel the HUD
// named the roads over the hill and the next bore, on a deck the road under it.
test("in a tunnel the HUD names its road, not one over the hill, in the next bore or past the mouth", () => {
  const scene = [
    road("Fuori", [-50, 0, 0, 0], 100),
    road("Galleria", [0, 0, 100, 0], 100, { tunnel: true }),
    road("Altra canna", [0, 9, 100, 9], 100, { tunnel: true }),
    road("Via Serra", [50, -50, 50, 50], 130),
  ]
  const at = (x: number, y: number, z = 100, grade = 130) => roadOn(scene, x, y, z, grade)
  assert.equal(at(50, 3.5), "Galleria", "under the road over the hill")
  assert.equal(at(50, 5.5), "Altra canna", "in the other bore")
  assert.equal(at(50, 3.5, 130), "Via Serra", "on the hill, on the road there")
  assert.equal(at(80, 3.5, 130), undefined, "on the hill off it: not the tunnel's road")
  assert.equal(at(-10, 0, 100, 100), "Fuori", "short of the mouth")
})

test("just inside a mouth its road bends at, the HUD names the tunnel's road, not the nearer one outside", () => {
  const scene = [
    road("Fuori", [0, 50, 0, 0], 100),
    road("Galleria", [0, 0, 100, 0], 100, { tunnel: true }),
  ]
  assert.equal(roadOn(scene, 1, 3.4, 100, 101), "Galleria")
})

test("on a bridge's deck the HUD names its road, under it the road there", () => {
  const scene = [
    road("Via Bassa", [50, -50, 50, 50], 100),
    road("Ponte", [0, 0, 100, 0], 106, { bridge: true }),
    road(undefined, [0, 30, 100, 30], 106, { bridge: true }),
    road(undefined, [0, -30, 100, -30], 106, { bridge: true, cls: "path", w: 1.5 }),
  ]
  const at = (x: number, y: number, z: number) => roadOn(scene, x, y, z, 100)
  assert.equal(at(51, 3.5, 106), "Ponte")
  assert.equal(at(53, 0, 100), "Via Bassa")
  assert.equal(at(51, 30, 106), undefined, "a bridge with no name")
  assert.equal(at(51, -30, 106), undefined, "a footbridge: not the road under it")
})

// Regression: under a deck that comes down farther on, its nearest stretch on the level there, 10 m away, named the bridge.
test("under a deck that slopes down to the ground farther on the HUD does not name the bridge", () => {
  const scene = [
    road("Ponte", [0, 0, 20, 0, 26, 0, 60, 0], 100, { bridge: true, z: [106, 103, 101.5, 100] }),
  ]
  const at = (x: number, z: number) => roadOn(scene, x, 0, z, 100)
  assert.equal(at(18, 100), undefined)
  assert.equal(at(18, 103.3), "Ponte", "on its deck there")
  assert.equal(at(50, 100), "Ponte", "on its ramp")
})

// Regression: past an end on a segment shorter than the deck is wide, the segment before it still claimed the point.
test("past a bridge's end the HUD names the road there, however short the deck's last segment is", () => {
  const scene = [
    road("Ponte", [0, 0, 99, 0, 100, 0.3], 106, { bridge: true }),
    road("Via Alta", [100, 0.3, 150, 0.3], 106),
  ]
  const at = (x: number, y: number) => roadOn(scene, x, y, 106, 106)
  assert.equal(at(101.5, 0.5), "Via Alta")
  assert.equal(at(99.5, 3), "Ponte", "beside its last segment")
  assert.equal(at(98, -3), "Ponte", "beside the one before")
})

// Regression: at the very edge of a bore the answer hung on which of two roads came first.
test("at a bore's wall the HUD names the tunnel's road, in whatever order the roads come", () => {
  const scene = [
    road("Galleria", [0, 0, 100, 0], 100, { tunnel: true }),
    road("Accanto", [0, 7, 100, 7], 100),
  ]
  for (const roads of [scene, scene.toReversed()])
    assert.equal(roadOn(roads, 50, 3.5 + BORE_KERB, 100, 100), "Galleria")
})

/** The box round Monzone station the check below reads, m: across the x = 0 and y = 0 tile seams. */
const BOX = { minX: -1500, minY: -500, maxX: 500, maxY: 1500 }
/** Points 25 m apart over `BOX`, and along both seams 3 m apart. */
const GRID = [
  ...Array.from(
    { length: 81 * 81 },
    (_, k) => [-1500 + 25 * (k % 81), -500 + 25 * Math.floor(k / 81)] as const,
  ),
  ...Array.from({ length: 667 }, (_, k) =>
    [-0.05, 0, 0.05, 14].flatMap((d) => [[d, -500 + 3 * k] as const, [-1500 + 3 * k, d] as const]),
  ).flat(),
]

test("round Monzone, away from bridges and tunnels, the road named is the old answer over every road near it, whichever tiles are in memory, and none where its tile is not", () => {
  // the roads of the tiles round the station's (every road within 2 km of its tile), in the whole map's order
  const { roads } = layersAround(-1, 0)
  const old = roadOracle(roads)
  /** Whether a bridge or a tunnel passes within the HUD's 15 m, where the level counts too. */
  const byLifted = liftedNear(roads)
  // the grid, and every road vertex in the box: where roads meet, the nearest are tied
  const points = [
    ...GRID,
    ...roads.flatMap(({ pts }) =>
      Array.from(
        { length: pts.length / 2 },
        (_, k) => [pts[2 * k]!, pts[2 * k + 1]!] as const,
      ).filter(([x, y]) => x >= BOX.minX && x <= BOX.maxX && y >= BOX.minY && y <= BOX.maxY),
    ),
  ].filter(([x, y]) => !byLifted(x, y))
  const want = points.map(([x, y]) => old(x, y))
  assert.ok(new Set(want).size > 20, "many roads named")
  const keys = [...new Set(points.flatMap(([x, y]) => tilesOver(x, y, x, y)))]
  setTileSource(undefined) // a read of a tile not in memory throws, as in the browser
  try {
    for (const order of [keys, [...keys].reverse()]) {
      for (const key of residentTiles()) dropTile(key)
      for (const key of order) provideTile(tileFromDisk(key))
      assert.deepEqual(
        points.map(([x, y]) => locationAt(x, y, atGrade(x, y)).road),
        want,
      )
    }
    dropTile("-1_0")
    assert.equal(
      locationAt(-414.4, 433.1, 0).road,
      undefined,
      "its tile not in memory: no name, no read",
    )
  } finally {
    setTileSource(tileFromDisk)
  }
})
