import assert from "node:assert/strict"
import { test } from "node:test"

import { distanceToSegment } from "../../sim/collide.ts"
import { enclosures, extractEnclosures } from "../enclosures.ts"
import type { RoadF } from "../features.ts"
import { osmOf, whole } from "./osm-fixture.ts"

/** A road of `w` m along `pts`. */
const road = (
  cls: RoadF["cls"],
  w: number,
  ...pts: ReadonlyArray<readonly [number, number]>
): RoadF => ({
  id: 1,
  cls,
  w,
  surface: "asphalt",
  private: false,
  pts: pts.map(([x, y]) => ({ x, y })),
})
const NO_OSM = osmOf([])
const wall = (...pts: ReadonlyArray<readonly [number, number]>) => ({
  kind: "wall" as const,
  pts: pts.flat(),
})
/** The surveyed walls `lines` as they stand among `roads` and `houses`. */
const stood = (
  lines: ReadonlyArray<ReturnType<typeof wall>>,
  roads: ReadonlyArray<RoadF> = [],
  houses: ReadonlyArray<ReadonlyArray<number>> = [],
  track: ReadonlyArray<ReadonlyArray<number>> = [],
) =>
  enclosures(
    NO_OSM,
    lines,
    { roads, buildings: houses.map((outer) => ({ outer })), track },
    whole,
  ).map((b) => b.pts)

test("extractEnclosures: OSM's garden walls, fences and hedges, with its height where tagged and likely; no kerb, retaining wall, city wall or guard rail", () => {
  const osm = osmOf([
    { barrier: "wall", height: "2" },
    { barrier: "fence" },
    { barrier: "hedge", height: "tall" },
    { barrier: "retaining_wall" },
    { barrier: "city_wall" },
    { barrier: "guard_rail" },
    { barrier: "wall", height: "33" },
    { barrier: "wall", height: "0.1" },
  ])
  assert.deepEqual(extractEnclosures(osm, whole), [
    { kind: "wall", height: 2, pts: [0, 0, 50, 0] },
    { kind: "fence", pts: [0, 10, 50, 10] },
    { kind: "hedge", pts: [0, 20, 50, 20] },
    { kind: "wall", pts: [0, 60, 50, 60] },
  ])
})

test("a gate OSM maps on an enclosure opens it, and the surveyed line that stands for it", () => {
  const osm = osmOf([{ barrier: "fence" }])
  osm.nodes.set("0:1", { ...osm.nodes.get("0:1")!, tags: { barrier: "gate" } })
  const among = { roads: [], buildings: [], track: [] }
  const [fence, ...none] = enclosures(osm, [], among, whole)
  assert.equal(none.length, 0)
  assert.ok(Math.abs(fence!.pts.at(-2)! - 48.8) < 0.3, `the fence ends at ${fence!.pts.at(-2)}`)
  const [before, after, ...rest] = enclosures(osm, [wall([0, 1], [80, 1])], among, whole)
  assert.equal(rest.length, 0)
  assert.equal(before!.kind, "wall")
  assert.ok(Math.abs(before!.pts.at(-2)! - 48.8) < 0.3 && Math.abs(after!.pts[0]! - 51.2) < 0.3)
})

test("an enclosure keeps 2 m off the track trains run on", () => {
  const track = [[0, 0, 100, 0]]
  assert.deepEqual(stood([wall([10, 1], [90, 1])], [], [], track), [])
  assert.deepEqual(stood([wall([10, 2.5], [90, 2.5])], [], [], track), [[10, 2.5, 90, 2.5]])
  const across = stood([wall([50, -10], [50, 10])], [], [], track)
  assert.equal(across.length, 2)
  for (const line of across) assert.ok(line.every((v, k) => k % 2 === 0 || Math.abs(v) >= 2))
})

test("no wall is drawn between two streets' edges where none ran", () => {
  // Between two streets 7.8 m apart, whose strips meet at y 3.9: past the middle it leaps from one to the other's far side.
  const streets = [
    road("residential", 6, [0, 0], [100, 0]),
    road("residential", 6, [0, 7.8], [100, 7.8]),
  ]
  for (const pts of stood([wall([10, 2], [90, 6])], streets))
    for (let k = 0; k + 3 < pts.length; k += 2)
      assert.ok(Math.abs(pts[k + 3]! - pts[k + 1]!) < 3, pts.join(" "))
})

test("OSM's enclosure goes where a surveyed one runs within 2 m of it, and stays past its end", () => {
  const built = enclosures(
    osmOf([{ barrier: "fence" }]),
    [wall([0, 1.5], [20, 1.5])],
    { roads: [], buildings: [], track: [] },
    whole,
  )
  assert.deepEqual(built[0], { kind: "wall", pts: [0, 1.5, 20, 1.5] })
  assert.equal(built.length, 2)
  assert.equal(built[1]!.kind, "fence")
  assert.ok(built[1]!.pts[0]! > 21 && built[1]!.pts[0]! < 22 && built[1]!.pts.at(-2) === 50)
})

test("an enclosure along a street stands past the strip its walkers and parked cars take, on its own side: 2.35 m off a kerb, 1.25 m off a service road", () => {
  for (const [cls, w, off] of [
    ["residential", 6, 5.35],
    ["service", 4, 3.25],
  ] as const)
    for (const side of [1, -1])
      for (const y of [1, w / 2 + 0.5]) {
        const [line, ...rest] = stood(
          [wall([10, y * side], [90, y * side])],
          [road(cls, w, [0, 0], [100, 0])],
        )
        assert.equal(rest.length, 0)
        assert.ok(
          line!.every((v, k) => k % 2 === 0 || Math.abs(v - off * side) < 0.06),
          `${cls}, ${y * side}: ${line!.join(" ")}`,
        )
      }
  // Clear of the strip it keeps its line; beside a path it does too.
  assert.deepEqual(stood([wall([10, 6], [90, 6])], [road("residential", 6, [0, 0], [100, 0])]), [
    [10, 6, 90, 6],
  ])
  assert.deepEqual(stood([wall([10, 1], [90, 1])], [road("path", 1.5, [0, 0], [100, 0])]), [
    [10, 1, 90, 1],
  ])
})

test("an enclosure past a street's corner goes round it, with no line cut across the strip", () => {
  const corner = [
    [0, 0, 50, 0],
    [50, 0, 50, 50],
  ] as const
  const lines = stood(
    [wall([30, -3], [90, 5])],
    [road("residential", 6, [0, 0], [50, 0], [50, 50])],
  )
  assert.ok(lines.length > 0)
  for (const pts of lines)
    for (let k = 0; k + 3 < pts.length; k += 2)
      for (let t = 0; t <= 1; t += 0.02) {
        const x = pts[k]! + (pts[k + 2]! - pts[k]!) * t,
          y = pts[k + 1]! + (pts[k + 3]! - pts[k + 1]!) * t,
          off = Math.min(
            ...corner.map(([ax, ay, bx, by]) => distanceToSegment(ax, ay, bx, by, x, y)),
          )
        assert.ok(off > 5.15, `${off.toFixed(2)} m off the street at (${x}, ${y})`)
      }
})

test("a wall square to a street ends at its strip, one across it opens over it, and a path or a building's passage through a wall opens it", () => {
  const street = road("residential", 6, [0, 0], [100, 0])
  const [side, ...rest] = stood([wall([50, 0.5], [50, 30])], [street])
  assert.equal(rest.length, 0)
  assert.ok(Math.abs(Math.min(side![1]!, side!.at(-1)!) - 5.35) < 0.11, side!.join(" "))
  const across = stood([wall([50, -30], [50, 30])], [street])
  assert.equal(across.length, 2)
  for (const line of across) assert.ok(line.every((v, k) => k % 2 === 0 || Math.abs(v) >= 5.2))
  const path = stood([wall([0, 0], [20, 0])], [road("path", 1.5, [10, -10], [10, 10])])
  assert.equal(path.length, 2)
  assert.ok(path[0]!.at(-2)! <= 9.25 && path[1]![0]! >= 10.75)
  const passage: RoadF = {
      ...road("service", 3.5, [10, -10], [10, 10]),
      tunnel: true,
      passage: true,
    },
    under = stood([wall([0, 0], [20, 0])], [passage])
  assert.equal(under.length, 2)
  assert.ok(under[0]!.at(-2)! <= 8.25 && under[1]![0]! >= 11.75, under.join(" | "))
})

test("an enclosure whose room beside the street a house takes is left out there, and one no street moves is kept through a house", () => {
  const street = road("residential", 6, [0, 0], [100, 0]),
    house = [40, 4, 60, 4, 60, 14, 40, 14]
  const lines = stood([wall([10, 3], [90, 3])], [street], [house])
  assert.equal(lines.length, 2)
  assert.ok(lines[0]!.at(-2)! <= 40 && lines[1]![0]! >= 60, lines.join(" | "))
  assert.deepEqual(stood([wall([30, 9], [70, 9])], [street], [house]), [[30, 9, 70, 9]])
})
