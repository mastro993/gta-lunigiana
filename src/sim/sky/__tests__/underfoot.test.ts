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
import { airAt, snowAspect } from "../climate.ts"
import { DRY, groundAt } from "../local.ts"
import { snowyUnderfoot, underfoot } from "../underfoot.ts"

/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }

/** A clear, cold morning in mid-January: its time, its air and its snow aspect. */
const MORNING = utcFromRome(daysFromCivil(2027, 1, 15) * DAY + 10 * 3600),
  JANUARY = airAt(MORNING, { cloud: 0, wind: 2, anomaly: -6 }),
  ASPECT = snowAspect(MORNING)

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
      assert.equal(
        underfoot(weather, JANUARY, ASPECT)(x, y, z).snow,
        1,
        `snow on the face at (${x}, ${y})`,
      )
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
  const rain = underfoot({ wet: 1, snowLine: 6000 }, JANUARY, ASPECT),
    snow = underfoot({ wet: 0, snowLine: EAST.z - 300 }, JANUARY, ASPECT)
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

/** The building passages' roads (`passage` set) a lookup at `at` reads. */
const passagesAt = (at: { readonly x: number; readonly y: number }) => {
  const { ids, items } = placeAt(at.x, at.y).vectors.roads
  return items.filter((_, k) => MAP.roads[ids[k]!]!.passage === true)
}

/** The unit vector from (ax, ay) to (bx, by). */
const unit = (ax: number, ay: number, bx: number, by: number) => {
  const l = Ops.hypot(bx - ax, by - ay)
  return { x: (bx - ax) / l, y: (by - ay) / l }
}

/** In Via Casola's building passage in Casola, under its house: 6.2 m long in one segment, its road 4.5 m wide. */
const CASOLA = { x: 3577, y: 4152 }
/** In the building passage of the A15's junction at Aulla: 12.9 m long in two segments, its road 14 m wide. */
const AULLA = { x: -13520, y: 6224 }
/** On a path under the houses off Largo Alfiero Spinelli in Aulla, which curls round a courtyard back past its first end. */
const SPINELLI = { x: -12880, y: 7285 }

test("underfoot: a building passage's road lies dry and bare under its house in rain and snow, the street past either end wet and white", () => {
  for (const [name, at] of [
    ["CASOLA", CASOLA],
    ["AULLA", AULLA],
    ["SPINELLI", SPINELLI],
  ] as const) {
    // The passage nearest `at`, found by geometry; no other passage carries on from its ends.
    const near = (pts: ArrayLike<number>) => {
      let d2 = Infinity
      for (let k = 0; k + 3 < pts.length; k += 2)
        d2 = Math.min(d2, segDist2(at.x, at.y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!).d2)
      return d2
    }
    const { pts, z } = passagesAt(at).reduce((a, b) => (near(b.pts) < near(a.pts) ? b : a))
    assert.ok(near(pts) < 25, `a building passage by ${name}`)
    const rain = underfoot({ wet: 1, snowLine: 6000 }, JANUARY, ASPECT),
      snow = underfoot({ wet: 0, snowLine: z[0]! - 300 }, JANUARY, ASPECT)
    // Every metre of its road.
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const length = Ops.hypot(pts[k + 2]! - pts[k]!, pts[k + 3]! - pts[k + 1]!)
      for (let d = 0.5; d < length; d += 1) {
        const x = pts[k]! + ((pts[k + 2]! - pts[k]!) * d) / length,
          y = pts[k + 1]! + ((pts[k + 3]! - pts[k + 1]!) * d) / length,
          level = groundZ(x, y, z[k / 2])
        assert.deepEqual(rain(x, y, level), DRY, `dry ${d} m along ${name}'s segment ${k / 2}`)
        assert.deepEqual(snow(x, y, level), DRY, `bare ${d} m along ${name}'s segment ${k / 2}`)
      }
    }
    // The street on from the house's walls at either end, out along its end's segment, nearer the end than half the road's width.
    const n = pts.length
    for (const [end, k, from] of [
      ["first", 0, 2],
      ["last", n - 2, n - 4],
    ] as const) {
      const out = unit(pts[from]!, pts[from + 1]!, pts[k]!, pts[k + 1]!)
      for (const d of [0.5, 2]) {
        const x = pts[k]! + out.x * d,
          y = pts[k + 1]! + out.y * d,
          level = groundZ(x, y, z[k / 2])
        assert.deepEqual(
          rain(x, y, level),
          { wet: 1, snow: 0 },
          `wet ${d} m past ${name}'s ${end} end`,
        )
        assert.deepEqual(
          snow(x, y, level),
          { wet: 0, snow: 1 },
          `white ${d} m past ${name}'s ${end} end`,
        )
      }
    }
  }
})

/** In Pontremoli by the Ponte del Casotto, where one building passage ends and another turns off it at a right angle under the house. */
const CASOTTO = { x: -19661, y: 23704 }

test("underfoot: where another building passage carries on from a passage's end round a corner, the corner's outside lies dry under the house", () => {
  // The passage ending by CASOTTO and the one starting at its end, found by geometry.
  const lines = passagesAt(CASOTTO),
    into = lines.find(
      ({ pts }) => Ops.hypot(pts.at(-2)! - CASOTTO.x, pts.at(-1)! - CASOTTO.y) < 1,
    )!,
    jx = into.pts.at(-2)!,
    jy = into.pts.at(-1)!,
    on = lines.find(({ pts }) => pts[0] === jx && pts[1] === jy)
  assert.ok(on !== undefined, "a passage carrying on from its end")
  const a = unit(into.pts.at(-4)!, into.pts.at(-3)!, jx, jy),
    b = unit(jx, jy, on.pts[2]!, on.pts[3]!)
  assert.ok(Math.abs(a.x * b.x + a.y * b.y) < 0.2, "turning a right angle")
  // 1.5 m on past the first's end and 1.5 m back before the other's start: past both ends, outside the corner.
  const x = jx + 1.5 * (a.x - b.x),
    y = jy + 1.5 * (a.y - b.y),
    level = groundZ(x, y, into.z.at(-1))
  assert.deepEqual(underfoot({ wet: 1, snowLine: 6000 }, JANUARY, ASPECT)(x, y, level), DRY, "dry")
  assert.deepEqual(
    underfoot({ wet: 0, snowLine: level - 300 }, JANUARY, ASPECT)(x, y, level),
    DRY,
    "bare",
  )
})

test("underfoot: the road under a bridge's deck lies dry and bare in rain and snow, the deck over it and the road beside it wet and white", () => {
  const rain = underfoot({ wet: 1, snowLine: 6000 }, JANUARY, ASPECT),
    snow = underfoot({ wet: 0, snowLine: ROAD_Z - 300 }, JANUARY, ASPECT)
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

test("snowyUnderfoot: a foot sinks into the snow where it covers half the ground or more, never on a road tunnel's floor", () => {
  const out = fromEast(-3),
    inside = fromEast(60)
  assert.notEqual(boreAt(inside.x, inside.y, inside.z), undefined)
  for (const [line, sinks] of [
    [EAST.z - 300, true],
    [EAST.z + 1000, false],
  ] as const) {
    const snowy = snowyUnderfoot(line, ASPECT)
    assert.equal(
      snowy(out.x, out.y, out.z),
      sinks,
      `3 m out of the mouth, the snow line at ${line}`,
    )
    assert.equal(snowy(inside.x, inside.y, inside.z), false, "60 m in")
  }
})
