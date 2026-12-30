import assert from "node:assert/strict"
import { test } from "node:test"

import { besideStreets } from "../beside-streets.ts"
import { extractCityWalls, joined } from "../city-walls.ts"
import type { RoadF } from "../features.ts"
import type { Tags } from "../osm.ts"
import { osmOf, whole } from "./osm-fixture.ts"

test("extractCityWalls: a city wall takes OSM's height or the default; an archaeological site's outline and other barriers are none", () => {
  const walls = extractCityWalls(
    osmOf([
      { barrier: "city_wall", height: "6" },
      { barrier: "city_wall" },
      { barrier: "city_wall", height: "unknown" },
      { barrier: "city_wall", historic: "archaeological_site" },
      { barrier: "wall", height: "2" },
    ]),
    whole,
  )
  assert.deepEqual(walls, [
    { kind: "city_wall", height: 6, pts: [0, 0, 50, 0] },
    { kind: "city_wall", height: 4, pts: [0, 10, 50, 10] },
    { kind: "city_wall", height: 4, pts: [0, 20, 50, 20] },
  ])
})

test("extractCityWalls: a gate, a sally port or an entrance on the wall opens it 1.2 m either side; any other node leaves it whole", () => {
  const openedBy = (tags: Tags) => {
    const osm = osmOf([{ barrier: "city_wall" }]),
      end = osm.nodes.get("0:1")!
    osm.nodes.set("0:1", { ...end, tags })
    return extractCityWalls(osm, whole)[0]!.pts
  }
  for (const tags of [
    { barrier: "gate" },
    { barrier: "sally_port" },
    { entrance: "main" },
    { historic: "city_gate" },
  ] as ReadonlyArray<Tags>) {
    // It ends at the last free 0.25 m sample, rounded to 0.1 m.
    const gap = 50 - openedBy(tags).at(-2)!
    assert.ok(gap >= 1.2 && gap <= 1.2 + 0.3 + 1e-9, `${JSON.stringify(tags)} opens ${gap} m`)
  }
  assert.deepEqual(openedBy({ highway: "street_lamp" }), [0, 0, 50, 0])
})

/** A road of `w` m along `pts`. */
const road = (
  cls: RoadF["cls"],
  w: number,
  pts: ReadonlyArray<readonly [number, number]>,
): RoadF => ({
  id: 1,
  cls,
  w,
  surface: "asphalt",
  private: false,
  pts: pts.map(([x, y]) => ({ x, y })),
})
const wall = (height: number, ...pts: Array<number>) => ({ kind: "city_wall", height, pts })

// Regression (#346's review): OSM draws Caprigliola's walls 1.3 to 2 m off the centrelines of the
// streets inside them, and left in the carriageway they took all the traffic off Via Portello and
// Via Sotto 'l Po.
test("a city wall in a street's carriageway stands at its edge, on its own side; beside a path, or clear of the street, it keeps its line", () => {
  const street = road("residential", 6, [
    [0, 0],
    [100, 0],
  ])
  for (const side of [1, -1]) {
    const [moved, ...rest] = besideStreets([wall(4, 10, 1.5 * side, 90, 2 * side)], [street])
    assert.deepEqual([rest.length, moved!.pts[0], moved!.pts.at(-2)], [0, 10, 90])
    assert.ok(
      moved!.pts.every((v, k) => k % 2 === 0 || v === 3 * side),
      moved!.pts.join(" "),
    )
  }
  assert.deepEqual(besideStreets([wall(4, 10, 3.2, 90, 5)], [street]), [wall(4, 10, 3.2, 90, 5)])
  const path = road("path", 1.5, [
    [0, 0],
    [100, 0],
  ])
  assert.deepEqual(besideStreets([wall(4, 10, 0.5, 90, 0.5)], [path]), [wall(4, 10, 0.5, 90, 0.5)])
  // Within 1.2 m of the street's centreline, where a way through a wall opens it, it is moved all the same (#346's review).
  assert.equal(besideStreets([wall(4, 10, 0.4, 90, 0.4)], [street]).length, 1)
  // Between two streets 4 m apart it has no room: it is open there.
  const twin = road("residential", 6, [
    [0, 4],
    [100, 4],
  ])
  assert.deepEqual(besideStreets([wall(4, 10, 2, 90, 2)], [street, twin]), [])
})

test("a street through a city wall opens it over its whole width, square to it, aslant or with a vertex on its centreline", () => {
  const street = road("residential", 6, [
    [0, -50],
    [0, 50],
  ])
  for (const line of [
    [-20, 0, 20, 0],
    [-20, -10, 20, 10],
    [-20, 0, 0, 0, 20, 0],
    [-20.2, 0, 20, 0],
  ]) {
    const walls = besideStreets([wall(4, ...line)], [street])
    assert.equal(walls.length, 2, line.join(" "))
    assert.ok(walls[0]!.pts.every((x, k) => k % 2 === 1 || x <= -2.9))
    assert.ok(walls[1]!.pts.every((x, k) => k % 2 === 1 || x >= 2.9))
  }
})

test("city walls of one height that meet end to end are one, whichever way each is drawn; of two heights they stay apart", () => {
  assert.deepEqual(
    joined([wall(4, 0, 0, 10, 0), wall(4, 20, 20, 10, 10), wall(4, 10, 0, 10, 10)]),
    [wall(4, 0, 0, 10, 0, 10, 10, 20, 20)],
  )
  assert.equal(joined([wall(4, 0, 0, 10, 0), wall(6, 10, 0, 10, 10)]).length, 2)
})
