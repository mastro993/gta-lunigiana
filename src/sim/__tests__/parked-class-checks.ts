// Checks 7 and 10 of the parked cars, which the spots by Monzone (parked-class.test.ts,
// parked.test.ts) and every spot of the map (parked-class.map-test.ts, parked.map-test.ts) share.
// Check 7's rest half (issue #170): a spot's level bit is its lane class's,
// which the build works out on the class model alone, and every model of the class parks by it
// (`carOn`, `parkedOn` in population/parked.ts), which throws where nothing stands level. Rests are
// worked out where a car parks (ADR 0009), so each model stands on its own rig: the class's model
// stands upright wherever its bit says so, and another model of the class does too where a car parks
// (a Panda stands level) or, on the few spots where its own wheels tilt it past the limit
// (`standing`), a Panda parks in its place.
import assert from "node:assert/strict"

import { Ops } from "@typeonce/ritmo-math"

import { byTile, MAP, type ParkedSpot } from "../map/index.ts"
import { standsLevel } from "../map/parked-spots.ts"
import { clearsOn, restOn } from "../parking.ts"
import { carOn, standing } from "../population/parked.ts"
import { settingOf } from "../population/traffic-demand.ts"
import { trafficIndex } from "../route.ts"
import { LANE_CLASS_SPECS, VEHICLE_MODELS, VEHICLES } from "../vehicles.ts"

/** Monzone, and the spots within this of it (m): the sample `bake.test.ts` bakes again. */
const MONZONE = { x: -493.8, y: 436.9 },
  REACH = 1000
/** The indices of the parked spots within `reach` m of Monzone, the sample `pnpm test` checks. */
export const byMonzone = (reach = REACH): Array<number> =>
  MAP.spawns.parked.flatMap((s, index) =>
    Ops.hypot(s.x - MONZONE.x, s.y - MONZONE.y) <= reach ? [index] : [],
  )

/**
 * At most this share of the spots a model's class's bit marks have a Panda park in its place: under
 * 0.5% over Lunigiana's (the 500's 85 of 21,083), but 3 of the 139 spots by Monzone for the 500
 * (2.2%), one spot there 0.7 points, since the lanes lie on their hillsides (ADR 0014) and Via
 * Vittorio Veneto at Collecchia climbs 17% beside its spot at (-125.0, -464.4).
 */
const IN_ITS_PLACE = 0.025

/** Asserts every model, or a Panda in its place, parks upright on each of `spots` where its lane class's bit says it does, visiting them tile by tile; returns how many it checked. */
export const assertParksByClass = (spots: ReadonlyArray<ParkedSpot>): number => {
  const marked: Record<string, number> = {},
    inItsPlace: Record<string, number> = {}
  for (const k of byTile(spots.length, (k) => spots[k]!))
    for (const model of VEHICLE_MODELS) {
      const spot = spots[k]!,
        cls = VEHICLES[model].laneClass
      if (!standsLevel(spot, cls)) continue
      if (model === LANE_CLASS_SPECS[cls].model) {
        assert.notEqual(restOn(model, spot), undefined, `${model} on ${JSON.stringify(spot)}`)
        marked[model] = (marked[model] ?? 0) + 1
        continue
      }
      // `carOn` parks a car only where a Panda stands level.
      if (!standsLevel(spot, "panda")) continue
      const stands = standing(model, spot)
      assert.notEqual(stands, undefined, `${model} on ${JSON.stringify(spot)}`)
      marked[model] = (marked[model] ?? 0) + 1
      if (stands![0] !== model) inItsPlace[model] = (inItsPlace[model] ?? 0) + 1
    }
  for (const model of Object.keys(inItsPlace))
    assert.ok(
      inItsPlace[model]! <= IN_ITS_PLACE * marked[model]!,
      `a Panda parks in the ${model}'s place on ${inItsPlace[model]} of ${marked[model]} spots`,
    )
  return Object.values(marked).reduce((sum, n) => sum + n, 0)
}

/** The spec's car shares, % (docs/specs/realistic-traffic.md). */
const SHARES = { panda: 35, punto: 20, cinquecento: 15, duster: 15, tipo: 15 } as const
type Car = keyof typeof SHARES
const CARS = Object.keys(SHARES) as ReadonlyArray<Car>
const isCar = (model: string): model is Car => model in SHARES

/**
 * Check 10's draws (issue #171) over the spots `indices` for seed 1: asserts no car is drawn for a spot where its lane class does
 * not stand level, and returns how many cars were drawn, each car's count, and the count the car shares give it among the cars
 * that stand level on each spot.
 */
export const drawsByClass = (indices: Iterable<number>) => {
  const got = new Map(CARS.map((car) => [car, 0])),
    expected = new Map(CARS.map((car) => [car, 0]))
  let n = 0
  for (const index of indices) {
    const model = carOn(1, index)?.model
    if (model === undefined || !isCar(model)) continue
    const spot = MAP.spawns.parked[index]!,
      fit = CARS.filter((car) => standsLevel(spot, VEHICLES[car].laneClass))
    assert.ok(
      fit.includes(model),
      `a ${model} on spot ${index}, where its class does not stand level`,
    )
    const total = fit.reduce((sum, car) => sum + SHARES[car], 0)
    for (const car of fit) expected.set(car, expected.get(car)! + SHARES[car] / total)
    got.set(model, got.get(model)! + 1)
    n++
  }
  return { n, got, expected }
}

/**
 * Check 10's vans (issue #172) over the spots `indices` for seed 1, visited tile by tile: asserts no van parks on a countryside
 * spot (its nearest traffic edge's setting, by the residents along it), where a van does not stand level or where it reaches a
 * wall, and returns how many cars were drawn on the spots a van may park on and how many of those are vans.
 */
export const vanDraws = (indices: ReadonlyArray<number>) => {
  const spots = MAP.spawns.parked
  let cars = 0,
    vans = 0
  for (const k of byTile(indices.length, (k) => spots[indices[k]!]!)) {
    const index = indices[k]!,
      model = carOn(1, index)?.model
    if (model === undefined) continue
    const spot = spots[index]!,
      setting = settingOf(trafficIndex.nearest(spot.x, spot.y)),
      rest = restOn("van", spot),
      may =
        standsLevel(spot, "van") &&
        (setting === "town" || setting === "village") &&
        rest !== undefined &&
        clearsOn("van", spot, rest)
    assert.ok(model !== "van" || may, `a van on spot ${index}: ${setting}, level ${spot.level}`)
    if (!may) continue
    cars++
    if (model === "van") vans++
  }
  return { cars, vans }
}
