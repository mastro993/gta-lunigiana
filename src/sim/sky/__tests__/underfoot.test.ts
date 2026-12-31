import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { BELOW, BENEATH, CENTRELINE, ROAD_Z } from "../../__tests__/viaduct.ts"
import { segDist2 } from "../../collide.ts"
import { atGrade, boreAt, facingAt, groundZ, terrainZ } from "../../map/ground.ts"
import { MAP } from "../../map/index.ts"
import { placeAt } from "../../map/tiles.ts"
import { alongLane, laneOf, lanePoint } from "../../route.ts"
import { DAY, daysFromCivil, utcFromRome } from "../calendar.ts"
import { airAt } from "../climate.ts"
import { DRY, groundAt } from "../local.ts"
import { underfoot } from "../underfoot.ts"

/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }

/** A clear, cold morning in mid-January. */
const JANUARY = airAt(utcFromRome(daysFromCivil(2027, 1, 15) * DAY + 10 * 3600), {
  cloud: 0,
  wind: 2,
  anomaly: -6,
})

test("underfoot: a wheel on a north face takes the snow the face holds under a line 150 m over it, where level ground lies bare", () => {
  // Bare terrain round the station facing at least half north, gentle enough for the snow to settle, found by geometry.
  let faces = 0
  for (let x = STATION.x - 600; x <= STATION.x + 600; x += 7.3)
    for (let y = STATION.y - 600; y <= STATION.y + 600; y += 7.3) {
      const z = terrainZ(x, y)
      if (groundZ(x, y, z) > z + 0.01) continue
      const face = facingAt(x, y, z)
      if (face.north < 0.5 || face.up < 0.81) continue
      const weather = { wet: 0, snowLine: z + 150 }
      assert.equal(underfoot(weather, JANUARY)(x, y, z).snow, 1, `snow on the face at (${x}, ${y})`)
      assert.equal(
        groundAt(weather, x, y, z, JANUARY).snow,
        0,
        "none on level ground at its height",
      )
      faces++
    }
  assert.ok(faces > 20, `${faces} north faces`)
})

/** Inside the SR445's 172 m tunnel by Groppoli, west of Gragnola, under 28 m of hill at its middle. */
const SR445 = { x: -2330, y: 4420 }
/** The tunnel's east mouth (the one of its road's mouths nearest SR445 farthest east), found by geometry. */
const EAST = (() => {
  const off = (m: { readonly x: number; readonly y: number }) =>
    Ops.hypot(m.x - SR445.x, m.y - SR445.y)
  const near = MAP.derived.mouths.reduce((a, b) => (off(b) < off(a) ? b : a))
  return MAP.derived.mouths
    .filter((m) => m.road === near.road)
    .reduce((a, b) => (b.x > a.x ? b : a))
})()
/** The tunnel's road `d` m in from its east mouth along its way (out of it, on its approach, where negative). */
const fromEast = (d: number) => {
  const x = EAST.x - Ops.cos(EAST.angle) * d,
    y = EAST.y - Ops.sin(EAST.angle) * d
  return { x, y, z: groundZ(x, y, EAST.z) }
}

test("underfoot: the floor of a road tunnel's bore lies dry and bare in rain and snow, the road outside its mouth and the hill over it wet and white", () => {
  const rain = underfoot({ wet: 1, snowLine: 6000 }, JANUARY),
    snow = underfoot({ wet: 0, snowLine: EAST.z - 300 }, JANUARY)
  let floor = 0
  for (let d = 1; d <= 120; d += 2) {
    const { x, y, z } = fromEast(d)
    if (boreAt(x, y, z) === undefined) continue
    assert.deepEqual(rain(x, y, z), DRY, `dry ${d} m in, at (${x.toFixed(1)}, ${y.toFixed(1)})`)
    assert.deepEqual(snow(x, y, z), DRY, `bare ${d} m in`)
    floor++
  }
  assert.ok(floor > 50, `${floor} of 60 points on the bore's floor`)
  const out = fromEast(-3)
  assert.deepEqual(rain(out.x, out.y, out.z), { wet: 1, snow: 0 }, "wet 3 m out of the mouth")
  assert.deepEqual(snow(out.x, out.y, out.z), { wet: 0, snow: 1 }, "white 3 m out of the mouth")
  const middle = fromEast(86),
    hill = terrainZ(middle.x, middle.y)
  assert.ok(hill - middle.z > 20, `the hill ${(hill - middle.z).toFixed(1)} m over the floor`)
  assert.equal(rain(middle.x, middle.y, hill).wet, 1, "the hill over it wet")
})

/** In Via Casola's building passage in Casola, under its house. */
const CASOLA = { x: 3577, y: 4152 }

test("underfoot: a building passage's road lies dry and bare under its house in rain and snow, the street at either end wet and white", () => {
  // The passage nearest CASOLA, found by geometry: 6.2 m long.
  const { ids, items } = placeAt(CASOLA.x, CASOLA.y).vectors.roads,
    n = items.findIndex(
      ({ pts }, k) =>
        MAP.roads[ids[k]!]!.passage === true &&
        segDist2(CASOLA.x, CASOLA.y, pts[0]!, pts[1]!, pts[2]!, pts[3]!).d2 < 25,
    )
  assert.ok(n >= 0, "a building passage by CASOLA")
  const { pts, z } = items[n]!,
    [ax, ay, bx, by] = [pts[0]!, pts[1]!, pts[2]!, pts[3]!],
    length = Ops.hypot(bx - ax, by - ay),
    profile = z[0]!
  /** The passage's road `d` m along it from its first end (past its ends where under 0 or over its length). */
  const along = (d: number) => {
    const x = ax + ((bx - ax) * d) / length,
      y = ay + ((by - ay) * d) / length
    return { x, y, z: groundZ(x, y, profile) }
  }
  const rain = underfoot({ wet: 1, snowLine: 6000 }, JANUARY),
    snow = underfoot({ wet: 0, snowLine: profile - 300 }, JANUARY)
  for (let d = 0.5; d < length; d += 1) {
    const { x, y, z: level } = along(d)
    assert.deepEqual(rain(x, y, level), DRY, `dry ${d} m along`)
    assert.deepEqual(snow(x, y, level), DRY, `bare ${d} m along`)
  }
  for (const d of [-3, length + 3]) {
    const { x, y, z: level } = along(d)
    assert.deepEqual(rain(x, y, level), { wet: 1, snow: 0 }, `wet ${d.toFixed(1)} m along`)
    assert.deepEqual(snow(x, y, level), { wet: 0, snow: 1 }, `white ${d.toFixed(1)} m along`)
  }
})

test("underfoot: the road under a bridge's deck lies dry and bare in rain and snow, the deck over it and the road beside it wet and white", () => {
  const rain = underfoot({ wet: 1, snowLine: 6000 }, JANUARY),
    snow = underfoot({ wet: 0, snowLine: ROAD_Z - 300 }, JANUARY)
  // The road under the SR445's viaduct west of Gragnola, the deck's surface 6.1 m over it, which spans it from about 5 m south
  // of BENEATH to 1 m north.
  const lane = laneOf(BELOW, true),
    start = alongLane(lane, BENEATH.x, BENEATH.y)
  const road = (metres: number) => {
    const at = lanePoint(lane, start + metres, 0)
    return { ...at, z: atGrade(at.x, at.y) }
  }
  for (const metres of [0, -2, -4]) {
    const { x, y, z } = road(metres)
    assert.deepEqual(rain(x, y, z), DRY, `dry under the deck ${metres} m past BENEATH`)
    assert.deepEqual(snow(x, y, z), DRY, `bare under the deck ${metres} m past BENEATH`)
  }
  const beside = road(-12)
  assert.deepEqual(rain(beside.x, beside.y, beside.z), { wet: 1, snow: 0 }, "wet beside the deck")
  assert.deepEqual(snow(beside.x, beside.y, beside.z), { wet: 0, snow: 1 }, "white beside it")
  const { at, deck } = CENTRELINE
  assert.deepEqual(rain(at.x, at.y, deck), { wet: 1, snow: 0 }, "the deck wet")
  assert.deepEqual(snow(at.x, at.y, deck), { wet: 0, snow: 1 }, "the deck white")
})
