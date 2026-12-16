import assert from "node:assert/strict"
import { test } from "node:test"

import { Random } from "@typeonce/ritmo-math"

import { FIVIZZANO, RURAL } from "../../__tests__/spots.ts"
import { roadClassOf } from "../../map/index.ts"
import {
  allowsModel,
  distanceToEdge,
  isFarmEdge,
  laneOf,
  roadOf,
  trafficIndex,
} from "../../route.ts"
import { daysFromCivil } from "../../sky/calendar.ts"
import type { Kind } from "../../vehicles.ts"
import { residentsNear } from "../density.ts"
import {
  drawKind,
  kindWeights,
  pickModel,
  type Setting,
  settingOf,
  settingTarget,
  trafficTarget,
  type When,
} from "../traffic-demand.ts"

/** A Thursday, a Saturday and a Sunday of October 2026, and a Sunday in July. */
const WORKING = daysFromCivil(2026, 10, 22),
  SATURDAY = daysFromCivil(2026, 10, 24),
  SUNDAY = daysFromCivil(2026, 10, 25),
  JULY_SUNDAY = daysFromCivil(2027, 7, 4)
/** `day` at `hour` (fractional for minutes), Rome time. */
const at = (day: number, hour: number): When => ({ day, second: hour * 3600 })

const SETTINGS: ReadonlyArray<Setting> = ["town", "village", "countryside", "motor"]
/** The spec's mix table, % (docs/specs/realistic-traffic.md), every kind in its hours. */
const TABLE: Readonly<Record<Setting, Readonly<Record<Kind, number>>>> = {
  town: { car: 78, van: 15, ape: 2, truck: 2, bus: 3, tractor: 0 },
  village: { car: 72, van: 10, ape: 10, truck: 3, bus: 3, tractor: 2 },
  countryside: { car: 70, van: 6, ape: 10, truck: 6, bus: 2, tractor: 6 },
  motor: { car: 75, van: 8, ape: 0, truck: 17, bus: 0, tractor: 0 },
}

/** Each kind's share of `n` draws by `weights`, %. */
const shares = (weights: Readonly<Record<Kind, number>>, n = 10_000, seed = 1) => {
  const random = Random.make(seed),
    counts: Record<Kind, number> = { car: 0, van: 0, ape: 0, truck: 0, bus: 0, tractor: 0 }
  for (let i = 0; i < n; i++) counts[drawKind(random, weights)]++
  return Object.fromEntries(
    Object.entries(counts).map(([kind, count]) => [kind, (100 * count) / n]),
  ) as Record<Kind, number>
}

/** The middle of the traffic edge of a class in `classes` nearest (x, y): a spot found by geometry, so it survives a rebuild. */
const onRoad = (x: number, y: number, classes: ReadonlyArray<string>) => {
  const edge = trafficIndex.where((e) => classes.includes(roadClassOf(roadOf(e)))).nearest(x, y)
  const lane = laneOf(edge, true)
  return { x: lane.x + (lane.dx * lane.length) / 2, y: lane.y + (lane.dy * lane.length) / 2 }
}
/** The spec's car shares, % (docs/specs/realistic-traffic.md). */
const CAR_SHARES: Readonly<Record<string, number>> = {
  panda: 35,
  punto: 20,
  cinquecento: 15,
  duster: 15,
  tipo: 15,
}
/** The A15 between Aulla and Pontremoli, no home within 140 m. */
const A15 = onRoad(-14335, 12735, ["motorway"])
/** A country road above Vinca, no home within 140 m and no motorway, trunk or primary road within 300 m. */
const COUNTRY = onRoad(2700, -2820, ["tertiary", "unclassified"])

test("traffic target: the spec's worked targets at Fivizzano's centre, the SR445, the A15 and a country road, at 08:00 and 03:00 on a working day and 12:00 on a holiday", () => {
  assert.ok(residentsNear(FIVIZZANO.x, FIVIZZANO.y, 140) >= 250, "Fivizzano's centre is a town")
  for (const spot of [RURAL, A15, COUNTRY])
    assert.equal(residentsNear(spot.x, spot.y, 140), 0, `nobody lives by ${spot.x}, ${spot.y}`)
  const main = trafficIndex
    .around(COUNTRY.x, COUNTRY.y, [0, 320])
    .filter((e) => ["motorway", "trunk", "primary"].includes(roadClassOf(roadOf(e))))
  assert.ok(
    main.every((e) => distanceToEdge(e, COUNTRY.x, COUNTRY.y) > 300),
    "the country road is over 300 m from a main road",
  )
  assert.deepEqual(
    [FIVIZZANO, RURAL, A15, COUNTRY].map((spot) =>
      [at(WORKING, 8), at(WORKING, 3), at(SUNDAY, 12)].map((when) =>
        trafficTarget(spot.x, spot.y, when),
      ),
    ),
    [
      [20, 1, 11],
      [10, 1, 6],
      [14, 1, 8],
      [4, 0, 3],
    ],
  )
})

test("traffic target: no count of residents steps the setting's target, at any hour of any kind of day: it moves at most 1 per resident", () => {
  for (const day of [WORKING, SATURDAY, SUNDAY])
    for (let hour = 0; hour < 24; hour += 0.5) {
      const when = at(day, hour)
      for (let residents = 0; residents < 450; residents++) {
        const step =
          Math.round(settingTarget(residents + 1, when)) -
          Math.round(settingTarget(residents, when))
        assert.ok(
          Math.abs(step) <= 1,
          `${residents} residents at ${hour}:00 on day ${day}: ${step}`,
        )
      }
    }
  // 6 at 0 residents, 10 at 30 and 20 at 250 and over, at a working day's 08:00 peak (the rural row there is 0.70).
  assert.deepEqual(
    [0, 30, 140, 250, 400].map((residents) => settingTarget(residents, at(WORKING, 8))),
    [6 * 0.7, 10, 15, 20, 20],
  )
})

test("traffic target: walking away from the SR445 across its fade it moves at most 1 per 10 m, the road's floor whole to 150 m and gone from 300 m; out of Fivizzano's centre it falls from 20 to the countryside's", () => {
  const edge = trafficIndex.nearest(RURAL.x, RURAL.y),
    lane = laneOf(edge, true)
  assert.equal(roadClassOf(roadOf(edge)), "primary")
  const mainRoads = trafficIndex.where((e) =>
    ["motorway", "trunk", "primary"].includes(roadClassOf(roadOf(e))),
  )
  // The SR445's floor, 10, × the kind of day's share at each hour.
  for (const [when, floor] of [
    [at(WORKING, 8), 10],
    [at(WORKING, 3), 0.5],
    [at(SUNDAY, 12), 5.5],
  ] as const) {
    let whole = 0,
      gone = 0
    for (const side of [1, -1]) {
      const walk = Array.from({ length: 31 }, (_, k) => {
        const m = 100 + 10 * k,
          x = RURAL.x - lane.dy * side * m,
          y = RURAL.y + lane.dx * side * m
        const road = distanceToEdge(mainRoads.nearest(x, y), x, y),
          setting = settingTarget(residentsNear(x, y, 140), when),
          target = trafficTarget(x, y, when)
        if (road <= 150) {
          whole++
          assert.equal(target, Math.round(Math.max(setting, floor)), `${road.toFixed(0)} m off`)
        } else if (road >= 300) {
          gone++
          assert.equal(target, Math.round(setting), `${road.toFixed(0)} m off`)
        }
        return target
      })
      for (let k = 1; k < walk.length; k++)
        assert.ok(Math.abs(walk[k]! - walk[k - 1]!) <= 1, `side ${side}: ${walk.join(" ")}`)
    }
    assert.ok(whole > 0 && gone > 0, `${whole} points within 150 m, ${gone} from 300 m`)
  }
  // Off the A15, whose floor is 14, the first point 300 m from every main road reads the setting alone.
  const a15 = laneOf(trafficIndex.nearest(A15.x, A15.y), true)
  const off = Array.from({ length: 30 }, (_, k) => ({
    x: A15.x - a15.dy * (300 + 10 * k),
    y: A15.y + a15.dx * (300 + 10 * k),
  })).find((p) => distanceToEdge(mainRoads.nearest(p.x, p.y), p.x, p.y) >= 300)!
  assert.equal(
    trafficTarget(off.x, off.y, at(WORKING, 8)),
    Math.round(settingTarget(residentsNear(off.x, off.y, 140), at(WORKING, 8))),
    `${off.x}, ${off.y} off the A15`,
  )
  // West out of the walls, at a working day's 08:00, to a country road's 4.
  const west = (m: number) => trafficTarget(FIVIZZANO.x - m, FIVIZZANO.y, at(WORKING, 8))
  assert.deepEqual([west(0), west(700)], [20, 4])
})

test("traffic mix: over 10,000 draws on a farm edge of each setting at 10:00 on a working day, each kind's share is within 1 point of the table", () => {
  for (const setting of SETTINGS) {
    const drawn = shares(kindWeights(setting, true, at(WORKING, 10)))
    for (const [kind, share] of Object.entries(TABLE[setting]))
      assert.ok(
        Math.abs(drawn[kind as Kind] - share) <= 1,
        `${setting} ${kind}: ${drawn[kind as Kind]}% for ${share}%`,
      )
  }
})

test("traffic mix: no marble truck in the holiday ban (09:00–22:00, 07:00 on a June–September Sunday), and the kinds it gives up go to cars", () => {
  for (const setting of SETTINGS) {
    const noon = kindWeights(setting, true, at(SUNDAY, 12))
    assert.equal(noon.truck, 0, `${setting} on a Sunday at 12:00`)
    assert.equal(shares(noon).truck, 0, `${setting}: no truck drawn`)
    assert.equal(
      Object.values(noon).reduce((a, b) => a + b),
      100,
      `${setting}: the weights still make 100`,
    )
  }
  assert.equal(kindWeights("motor", false, at(JULY_SUNDAY, 8)).truck, 0, "07:00 on a July Sunday")
  assert.equal(kindWeights("motor", false, at(SUNDAY, 8)).truck, 17, "08:00 on an October Sunday")
  assert.equal(kindWeights("motor", false, at(SUNDAY, 22)).truck, 17, "22:00 on a Sunday")
  assert.equal(kindWeights("motor", false, at(SATURDAY, 12)).truck, 17, "a Saturday")
  // Ferragosto 2028, a Tuesday: a summer holiday but no Sunday, so the ban starts at 09:00.
  const ferragosto = daysFromCivil(2028, 8, 15)
  assert.deepEqual(
    [8, 9].map((hour) => kindWeights("motor", false, at(ferragosto, hour)).truck),
    [17, 0],
    "Ferragosto on a Tuesday at 08:00 and 09:00",
  )
})

test("traffic mix: the Ape keeps to 06:00–21:00 and the tractor to farm edges by day on working days and Saturdays; neither on a motor road", () => {
  for (const [when, ape, tractor] of [
    [at(WORKING, 5.99), 0, 0],
    [at(WORKING, 6), 10, 0],
    [at(WORKING, 7), 10, 6],
    [at(WORKING, 18.99), 10, 6],
    [at(WORKING, 19), 10, 0],
    [at(WORKING, 20.99), 10, 0],
    [at(WORKING, 21), 0, 0],
    [at(WORKING, 22), 0, 0],
    [at(SATURDAY, 10), 10, 6],
    [at(SUNDAY, 10), 10, 0],
  ] as const) {
    const weights = kindWeights("countryside", true, when)
    assert.deepEqual([weights.ape, weights.tractor], [ape, tractor], JSON.stringify(when))
  }
  assert.equal(kindWeights("countryside", false, at(WORKING, 10)).tractor, 0, "off a farm edge")
  for (const hour of [3, 8, 12, 18, 23]) {
    const motor = kindWeights("motor", true, at(WORKING, hour))
    assert.deepEqual([motor.ape, motor.tractor], [0, 0], `motor road at ${hour}:00`)
  }
})

test("traffic mix: the van keeps a third of its share off its hours and on holidays, the bus half on Saturdays, a quarter on holidays and none at night", () => {
  assert.equal(kindWeights("town", false, at(WORKING, 10)).van, 15)
  assert.equal(kindWeights("town", false, at(SATURDAY, 10)).van, 15)
  assert.equal(kindWeights("town", false, at(WORKING, 20)).van, 5)
  assert.equal(kindWeights("town", false, at(SUNDAY, 10)).van, 5)
  assert.deepEqual(
    [WORKING, SATURDAY, SUNDAY].map((day) => kindWeights("town", false, at(day, 10)).bus),
    [3, 1.5, 0.75],
  )
  assert.deepEqual(
    [5, 21].map((hour) => kindWeights("town", false, at(WORKING, hour)).bus),
    [0, 0],
  )
  // At 23:00 on a holiday a town edge keeps a third of its vans and its trucks (the ban is over): 93 cars, 5 vans, 2 trucks.
  assert.deepEqual(kindWeights("town", false, at(SUNDAY, 23)), {
    car: 93,
    van: 5,
    ape: 0,
    truck: 2,
    bus: 0,
    tractor: 0,
  })
})

test("traffic models: on the A15 a car draws a car by the car shares, a van a Ducato, and no Ape comes; where only the Panda class fits, a Panda or a 500 at 35:15; in a lane only an Ape fits, an Ape by day and nothing at night", () => {
  const a15 = trafficIndex.nearest(A15.x, A15.y)
  const models = (edge: number, when: When) => {
    const random = Random.make(1),
      counts = new Map<string, number>()
    for (let i = 0; i < 10_000; i++) {
      const model = String(pickModel(random, edge, when))
      counts.set(model, (counts.get(model) ?? 0) + 1)
    }
    return Object.fromEntries([...counts].map(([model, n]) => [model, n / 100]))
  }
  // A motor road's cars (75) draw a car by the car shares, its vans (8) are Ducatos and its trucks (17) marble trucks.
  const motorway = models(a15, at(WORKING, 10))
  assert.deepEqual(
    Object.keys(motorway).toSorted(),
    [...Object.keys(CAR_SHARES), "truck", "van"].toSorted(),
  )
  for (const [car, share] of Object.entries(CAR_SHARES))
    assert.ok(Math.abs(motorway[car]! - 0.75 * share) <= 1, `${car}: ${motorway[car]}%`)
  assert.ok(Math.abs(motorway.van! - 8) <= 1, `van: ${motorway.van}%`)
  assert.ok(Math.abs(motorway.truck! - 17) <= 1, `truck: ${motorway.truck}%`)
  // The street nearest Fivizzano's centre that the Panda class fits and the Giulia class does not: a Panda or a 500, 70:30.
  const narrow = trafficIndex
    .where((e) => allowsModel(e, "panda") && !allowsModel(e, "punto"))
    .nearest(FIVIZZANO.x, FIVIZZANO.y)
  const street = models(narrow, at(WORKING, 10))
  for (const car of ["punto", "duster", "tipo"]) assert.equal(street[car], undefined, car)
  const small = street.panda! / (street.panda! + street.cinquecento!)
  assert.ok(Math.abs(small - 0.7) <= 0.01, `Panda ${small} of the small cars`)
  // Vinca's alleys: the lane nearest its centre that an Ape fits and a Panda does not.
  const alley = trafficIndex
    .where((e) => allowsModel(e, "ape") && !allowsModel(e, "panda"))
    .nearest(2273, -2620)
  assert.deepEqual(Object.keys(models(alley, at(WORKING, 12))), ["ape"])
  assert.deepEqual(models(alley, at(WORKING, 23)), { undefined: 100 })
})

test("traffic models: a tractor comes on a farm edge by day on a working day at its setting's share, and never off a farm edge, at 22:00, on a Sunday or on a motor road", () => {
  /** The share of 10,000 draws on `edge` `when` that are tractors, %. */
  const tractors = (edge: number, when: When) => {
    const random = Random.make(7)
    let n = 0
    for (let i = 0; i < 10_000; i++) if (pickModel(random, edge, when) === "tractor") n++
    return n / 100
  }
  // the farm edge nearest a farm in the fields below Gragnola that a tractor fits
  const farm = trafficIndex
    .where((e) => isFarmEdge(e) && allowsModel(e, "tractor"))
    .nearest(RURAL.x, RURAL.y)
  const weights = kindWeights(settingOf(farm), true, at(WORKING, 10)),
    share = (100 * weights.tractor) / Object.values(weights).reduce((a, b) => a + b, 0)
  assert.ok(share > 0, `a ${settingOf(farm)} farm edge draws tractors`)
  assert.ok(Math.abs(tractors(farm, at(WORKING, 10)) - share) <= 1, `${share}% expected`)
  assert.ok(tractors(farm, at(SATURDAY, 10)) > 0, "on a Saturday")
  for (const when of [at(WORKING, 22), at(SUNDAY, 10), at(WORKING, 6.5)])
    assert.equal(tractors(farm, when), 0, JSON.stringify(when))
  // the edge nearest Fivizzano's centre that is no farm edge, and the A15
  const street = trafficIndex.where((e) => !isFarmEdge(e)).nearest(FIVIZZANO.x, FIVIZZANO.y)
  assert.equal(tractors(street, at(WORKING, 10)), 0, "off a farm edge")
  assert.equal(tractors(trafficIndex.nearest(A15.x, A15.y), at(WORKING, 10)), 0, "on the A15")
  assert.ok(!isFarmEdge(trafficIndex.nearest(A15.x, A15.y)), "a motor road is no farm edge")
})

test("traffic models: a bus comes on a town edge it fits from 06:00 to 21:00 at the town's share, half that on a Saturday and a quarter on a holiday, and never at night, where it does not fit or on a motor road", () => {
  /** The share of 10,000 draws on `edge` `when` that are buses, %. */
  const buses = (edge: number, when: When) => {
    const random = Random.make(7)
    let n = 0
    for (let i = 0; i < 10_000; i++) if (pickModel(random, edge, when) === "bus") n++
    return n / 100
  }
  const town = trafficIndex
    .where((e) => allowsModel(e, "bus") && settingOf(e) === "town")
    .nearest(FIVIZZANO.x, FIVIZZANO.y)
  const share = (when: When) => {
    const weights = kindWeights("town", false, when)
    return (100 * weights.bus) / Object.values(weights).reduce((a, b) => a + b, 0)
  }
  assert.equal(share(at(WORKING, 8)), 3)
  assert.equal(share(at(SATURDAY, 8)), 1.5)
  assert.equal(share(at(SUNDAY, 8)), 0.75)
  for (const when of [at(WORKING, 8), at(SATURDAY, 8), at(SUNDAY, 8)])
    assert.ok(Math.abs(buses(town, when) - share(when)) <= 0.5, JSON.stringify(when))
  for (const when of [at(WORKING, 5.5), at(WORKING, 21.5)])
    assert.equal(buses(town, when), 0, JSON.stringify(when))
  const narrow = trafficIndex
    .where((e) => allowsModel(e, "panda") && !allowsModel(e, "bus"))
    .nearest(FIVIZZANO.x, FIVIZZANO.y)
  assert.equal(buses(narrow, at(WORKING, 8)), 0, "where it does not fit")
  assert.equal(buses(trafficIndex.nearest(A15.x, A15.y), at(WORKING, 8)), 0, "on the A15")
})
