import assert from "node:assert/strict"
import { test } from "node:test"

import { arcLengths, segDist2, type V } from "../geometry.ts"
import { curveRoads as curved } from "../road-curves.ts"
import { turnOf } from "../round-corners.ts"

/** `curveRoads` with the play area everywhere, unless `inside` says. */
const curveRoads = <T extends Parameters<typeof curved>[0][number]>(
  roads: ReadonlyArray<T>,
  others: Parameters<typeof curved>[1],
  inside: Parameters<typeof curved>[2] = () => true,
) => curved(roads, others, inside)

type Node = readonly [x: number, y: number, id: string]
const road = (pts: ReadonlyArray<Node>, cls = "tertiary") => ({
  cls,
  pts: pts.map(([x, y, id]): V => ({ x, y, id })),
})
/** The sharpest turn at any vertex of `pts`, degrees. */
const sharpest = (pts: ReadonlyArray<V>) =>
  Math.max(0, ...pts.slice(1, -1).map((v, i) => turnOf(pts[i]!, v, pts[i + 2]!)))
/** How far `v` lies from the line `pts`, m. */
const off = (v: V, pts: ReadonlyArray<V>) =>
  Math.sqrt(
    Math.min(...pts.slice(1).map((b, i) => segDist2(v.x, v.y, pts[i]!.x, pts[i]!.y, b.x, b.y).d2)),
  )
const at = (pts: ReadonlyArray<V>, id: string) => pts.find((v) => v.id === id)

/** A bend of 30 m radius through 90° as OSM draws one: a node every 30°, and a straight of 50 m either side. */
const BEND: ReadonlyArray<Node> = [
  [-50, 0, "a"],
  [0, 0, "b"],
  [15, 4.02, "c"],
  [25.98, 15, "d"],
  [30, 30, "e"],
  [30, 80, "f"],
]

test("curveRoads draws a bend as a curve through OSM's nodes, within 1.5 m of its straights", () => {
  const osm = road(BEND)
  const [{ pts }] = curveRoads([osm], []) as [typeof osm]
  assert.ok(sharpest(osm.pts) > 28)
  assert.ok(sharpest(pts) < 15, `a corner of ${sharpest(pts)}° is left`)
  for (const [x, y, id] of BEND) assert.ok(off({ x, y }, pts) < 1e-9, `node ${id} is off the curve`)
  assert.ok(pts.every((v) => off(v, osm.pts) <= 1.5))
  // None of its own vertices past the play area's edge.
  const [{ pts: cut }] = curveRoads([osm], [], (_, y) => y >= 0) as [typeof osm]
  assert.ok(pts.some((v) => v.y < 0) && cut.every((v) => v.y >= 0 || v.id !== undefined))
})

test("curveRoads keeps a street's right angle a sharp turn, its point rounded by 0.3 m at most", () => {
  const osm = road([
    [0, 0, "a"],
    [60, 0, "b"],
    [60, 60, "c"],
  ])
  const [{ pts }] = curveRoads([osm], []) as [typeof osm]
  assert.ok(sharpest(pts) < 50)
  const d = off({ x: 60, y: 0 }, pts)
  assert.ok(d > 0.1 && d <= 0.3 + 1e-9, `the arc passes the corner at ${d} m`)
  // A metre from it the street is as straight as OSM draws it, and the corner's node is on the arc, for what stands at it.
  for (const p of [
    { x: 59, y: 0 },
    { x: 60, y: 1 },
  ])
    assert.ok(off(p, pts) < 1e-9)
  assert.ok(at(pts, "b") !== undefined)
})

test("curveRoads leaves a long straight straight past 20 m from the bend at its end, and curves a bend's long chords all along", () => {
  const [{ pts }] = curveRoads(
    [
      road([
        [0, 0, "a"],
        [120, 0, "b"],
        [150, 5, "c"],
        [190, 20, "d"],
      ]),
    ],
    [],
  ) as [ReturnType<typeof road>]
  for (let x = 0; x <= 100; x += 10) assert.ok(off({ x, y: 0 }, pts) < 1e-9, `bent at ${x} m`)
  assert.ok(off({ x: 110, y: 0 }, pts) > 0.05, "no lead into the bend")
  // Each chord of a 300 m bend, 60 m long, lies 1.5 m inside it.
  const bend = (k: number): Node => [300 * Math.sin(k / 5), 300 * (1 - Math.cos(k / 5)), `n${k}`]
  const [round] = curveRoads([road([0, 1, 2, 3, 4].map(bend))], [])
  const [x, y] = bend(1.5)
  assert.ok(off({ x, y }, round!.pts) < 0.6, `${off({ x, y }, round!.pts)} m off the bend`)
})

test("curveRoads draws a hairpin of a few sharp nodes as a round curve through each of them", () => {
  const hairpin: ReadonlyArray<Node> = [
    [-60, 0, "a"],
    [0, 0, "b"],
    [6.9, 4, "c"],
    [6.9, 12, "d"],
    [0, 16, "e"],
    [-60, 16, "f"],
  ]
  const osm = road(hairpin)
  const [{ pts }] = curveRoads([osm], []) as [typeof osm]
  assert.ok(sharpest(osm.pts) > 59)
  assert.ok(sharpest(pts) < 32, `a corner of ${sharpest(pts)}° is left`)
  for (const [x, y, id] of hairpin)
    assert.ok(off({ x, y }, pts) < 1e-9, `node ${id} is off the curve`)
})

test("curveRoads carries the curve over the joint where OSM splits a road, whichever way each part is drawn", () => {
  const first = road(BEND.slice(0, 4)),
    second = road(BEND.slice(3).toReversed())
  const [a, b] = curveRoads([first, second], []) as [typeof first, typeof second]
  const whole = curveRoads([road(BEND)], [])[0]!.pts
  assert.deepEqual([...a.pts, ...b.pts.toReversed().slice(1)], whole)
  assert.deepEqual(a.pts.at(-1), first.pts.at(-1))
})

// Regression: the curve ran on into a bore from the bend outside it and turned its mouth, and the portal there had no room.
test("curveRoads bends the road outside a tunnel's mouth, not the bore", () => {
  const out = road(BEND.slice(0, 4)),
    bore = { ...road(BEND.slice(3)), tunnel: true as const }
  const [open, { pts }] = curveRoads([out, bore], []) as [typeof out, typeof bore]
  assert.ok(open.pts.length > out.pts.length, "the road outside is a curve")
  const [mouth, next] = bore.pts as [V, V]
  assert.ok(turnOf({ x: 2 * mouth.x - next.x, y: 2 * mouth.y - next.y }, mouth, pts[1]!) < 3)
  const turn = (a: ReadonlyArray<V>, b: ReadonlyArray<V>) => turnOf(a.at(-2)!, a.at(-1)!, b[1]!)
  assert.ok(turn(open.pts, pts) < turn(out.pts, bore.pts), "and turns into the bore's heading")
})

test("curveRoads leaves a junction and a level crossing where they are, and runs the curve through them", () => {
  const osm = road(BEND)
  const side = road([
    [25.98, 15, "d"],
    [60, -10, "g"],
  ])
  const rail = road(
    [
      [15, -40, "h"],
      [15, 4.02, "c"],
      [15, 40, "i"],
    ],
    "rail",
  )
  const [main, joining] = curveRoads([osm, side], [rail]) as [typeof osm, typeof side]
  for (const id of ["c", "d"]) assert.deepEqual(at(main.pts, id), at(osm.pts, id))
  assert.deepEqual(joining.pts, side.pts)
  assert.ok(sharpest(main.pts) < 15)
  // A corner it may not move stays one where no curve through it keeps near OSM's straights.
  const corner = road([
    [0, 0, "a"],
    [60, 0, "b"],
    [60, 60, "c"],
  ])
  const into = road([
    [60, 0, "b"],
    [60, -60, "d"],
  ])
  assert.deepEqual(at(curveRoads([corner, into], [])[0]!.pts, "b"), { x: 60, y: 0, id: "b" })
})

test("curveRoads does not bend two side roads that meet at a junction into each other", () => {
  const through = road([
    [-50, 0, "w"],
    [0, 0, "j"],
    [50, 0, "e"],
  ])
  const sides = [
    road([
      [0, 0, "j"],
      [-20, 40, "l"],
    ]),
    road([
      [0, 0, "j"],
      [20, 40, "r"],
    ]),
  ]
  const roads = [through, ...sides]
  assert.deepEqual(curveRoads(roads, []), roads)
})

test("curveRoads rounds a roundabout all the way round, its joint too", () => {
  const ring = Array.from({ length: 8 }, (_, k): Node => {
    const a = (k * Math.PI) / 4
    return [12 * Math.cos(a), 12 * Math.sin(a), `n${k}`]
  })
  const [{ pts }] = curveRoads([road([...ring, ring[0]!])], []) as [ReturnType<typeof road>]
  const round = [...pts, pts[1]!]
  assert.ok(sharpest(round) < 25, `a corner of ${sharpest(round)}° is left`)
  assert.ok(Math.abs(arcLengths(pts).at(-1)! - 2 * Math.PI * 12) < 0.5)
})

test("curveRoads leaves paths and steps, and a straight road, as OSM draws them", () => {
  const roads = [road(BEND, "path"), road(BEND, "steps"), road(BEND.slice(0, 2), "service")]
  assert.deepEqual(curveRoads(roads, []), roads)
})
