/**
 * Traffic demand ([ADR 0008](../../../docs/adr/0008-traffic-demand.md)): how many traffic vehicles
 * should be round the player, and which kind each new one is, from the setting, the main roads near,
 * the Rome hour and the kind of day. The count is the larger of the setting's target (the peak the
 * residents round the player give × the hour's share) and the road's (a floor near motorway, trunk
 * and primary roads × the day's share), rounded. The mix draws a kind by the edge's setting, the
 * hour and the day (the truck ban included), then a model of it. The tables are the spec's
 * (docs/specs/realistic-traffic.md): estimates, to be tuned in playtests.
 *
 * @module population/traffic-demand
 */
import type { Random } from "@typeonce/ritmo-math"

import { isMotorRoad, type RoadClass, roadClassOf } from "../map/index.ts"
import { allowsModel, distanceToEdge, isFarmEdge, roadOf, trafficIndex } from "../route.ts"
import { civilFromDays, weekday } from "../sky/calendar.ts"
import { type KindOfDay, kindOfDay } from "../sky/holidays.ts"
import type { Kind, VEHICLES, VehicleModel } from "../vehicles.ts"
import { PEOPLED, residentsAlong, residentsNear } from "./density.ts"

/** When, as Rome's calendar reads it (`romeDay`): the day since 1970-01-01 and the second of the day. */
export interface When {
  readonly day: number
  readonly second: number
}

const HOUR = 3600

/**
 * The share of the peak out at hh:00, hour 0 to 23: each kind of day's own (an urban two-peak
 * profile), and the rural one-hump row (× the day's `RURAL_WEIGHT`). Shapes from FHWA's *Traffic
 * Monitoring Guide* (2022, appendix J), the morning peak's hours from Telepass's notes.
 */
const PROFILE = {
  working: [
    0.15, 0.08, 0.05, 0.05, 0.07, 0.15, 0.4, 0.85, 1, 0.8, 0.7, 0.7, 0.75, 0.7, 0.7, 0.75, 0.85, 1,
    0.95, 0.7, 0.45, 0.35, 0.25, 0.2,
  ],
  saturday: [
    0.2, 0.12, 0.08, 0.05, 0.05, 0.08, 0.2, 0.4, 0.6, 0.75, 0.8, 0.8, 0.75, 0.65, 0.6, 0.65, 0.7,
    0.75, 0.7, 0.6, 0.45, 0.4, 0.35, 0.25,
  ],
  holiday: [
    0.25, 0.15, 0.1, 0.07, 0.05, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.55, 0.55, 0.45, 0.45, 0.55, 0.6,
    0.6, 0.55, 0.45, 0.35, 0.3, 0.25, 0.2,
  ],
} as const satisfies Record<KindOfDay, ReadonlyArray<number>>
const RURAL = [
  0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.25, 0.5, 0.7, 0.8, 0.85, 0.9, 0.9, 0.85, 0.85, 0.9, 1, 0.95,
  0.8, 0.55, 0.35, 0.25, 0.15, 0.1,
] as const
/** The rural row's weight by the kind of day, so a holiday's countryside is no busier than its villages. */
const RURAL_WEIGHT = { working: 1, saturday: 0.8, holiday: 0.6 } as const satisfies Record<
  KindOfDay,
  number
>

/** `row`'s share at `second` of the day, read linearly between whole hours (23:00 to 24:00 toward 00:00's). */
export const shareAt = (row: ReadonlyArray<number>, second: number): number => {
  const h = Math.floor(second / HOUR),
    a = row[h]!,
    b = row[(h + 1) % 24]!
  return a + (b - a) * ((second - h * HOUR) / HOUR)
}

/** The setting round the player is the residents within this many metres of them, as `peopleOut` reads them. */
const SETTING_REACH = 140
/** The rural row blends into the day's as the residents round the player go from 0 to this. */
const BLEND = 30
/** The peak count by the residents round the player: 6 at 0, 10 at 30, 20 at 250 and over, linear between. */
const PEAK = [
  [0, 6],
  [BLEND, 10],
  [250, 20],
] as const

/** The peak count for `residents` round the player (`PEAK`). */
const peakFor = (residents: number): number => {
  const k = PEAK.findIndex(([r]) => residents < r)
  if (k < 0) return PEAK.at(-1)![1]
  const [r0, p0] = PEAK[k - 1]!,
    [r1, p1] = PEAK[k]!
  return p0 + ((p1 - p0) * (residents - r0)) / (r1 - r0)
}

/** The road floor within `FADE[0]` m of a motorway or trunk edge and of a primary one, fading linearly to 0 at `FADE[1]` m. */
const FLOOR: Readonly<Partial<Record<RoadClass, number>>> = { motorway: 14, trunk: 14, primary: 10 }
const FADE = [150, 300] as const
const mainRoads = trafficIndex.view((e) => FLOOR[roadClassOf(roadOf(e))] !== undefined)
/**
 * Half an edge, m: an edge whose centreline comes within `FADE[1]` m has its middle within this more. The build splits the roads
 * into edges of 25 m at most (`MAX_EDGE` in src/tools/graph.ts; the longest on Lunigiana's map is 25.08 m, its ends rounded), as
 * `edgeIndex`'s grid assumes, and traffic-demand.map-test.ts checks; scanning the 197,599 traffic edges for the longest took
 * 4–7 ms at load.
 */
export const HALF_EDGE = 13

/** The road floor at (x, y): the largest of each main-road edge's floor × its fade at that distance (0 beyond `FADE[1]` m). */
const roadFloor = (x: number, y: number): number => {
  let floor = 0
  for (const e of mainRoads.around(x, y, [0, FADE[1] + HALF_EDGE])) {
    const fade = (FADE[1] - distanceToEdge(e, x, y)) / (FADE[1] - FADE[0])
    floor = Math.max(floor, FLOOR[roadClassOf(roadOf(e))]! * Math.min(1, Math.max(0, fade)))
  }
  return floor
}

/**
 * The setting's target for `residents` round the player `when`, vehicles (unrounded): `peakFor` them
 * × the hour's share, the rural row blending into the day's over the first `BLEND` residents, so no
 * count of residents steps it.
 */
export const settingTarget = (residents: number, when: When): number => {
  const kind = kindOfDay(when.day),
    t = Math.min(1, residents / BLEND)
  const share =
    shareAt(RURAL, when.second) * RURAL_WEIGHT[kind] * (1 - t) +
    shareAt(PROFILE[kind], when.second) * t
  return peakFor(residents) * share
}

/**
 * How many traffic vehicles should be round a player at (x, y) `when`: the larger of the setting's
 * target for the residents within `SETTING_REACH` m and the road's, the road floor × the day's share
 * (through traffic keeps the commute's peaks), rounded.
 */
export const trafficTarget = (x: number, y: number, when: When): number => {
  const day = shareAt(PROFILE[kindOfDay(when.day)], when.second)
  return Math.round(
    Math.max(settingTarget(residentsNear(x, y, SETTING_REACH), when), roadFloor(x, y) * day),
  )
}

const KINDS: ReadonlyArray<Kind> = ["car", "van", "ape", "truck", "bus", "tractor"]
/** A traffic edge's setting for the mix: a town, village or countryside edge by its residents, or a motor road's. */
export type Setting = "town" | "village" | "countryside" | "motor"

/** Each kind's share on an edge of each setting, %, in its hours (`KEEP`); what a kind does not keep goes to cars. */
const MIX = {
  town: { car: 78, van: 15, ape: 2, truck: 2, bus: 3, tractor: 0 },
  village: { car: 72, van: 10, ape: 10, truck: 3, bus: 3, tractor: 2 },
  countryside: { car: 70, van: 6, ape: 10, truck: 6, bus: 2, tractor: 6 },
  motor: { car: 75, van: 8, ape: 0, truck: 17, bus: 0, tractor: 0 },
} as const satisfies Record<Setting, Record<Kind, number>>

/** Whether `second` of the day is in [`from`:00, `to`:00). */
export const between = (second: number, from: number, to: number): boolean =>
  second >= from * HOUR && second < to * HOUR

/**
 * Whether the truck ban holds `when`: goods vehicles over 7.5 t stay off the roads on holidays
 * from 09:00 to 22:00, and on June–September Sundays from 07:00, the ministry's yearly decree
 * simplified (its summer Fridays and Saturdays left out).
 */
const truckBan = ({ day, second }: When): boolean => {
  if (kindOfDay(day) !== "holiday") return false
  const { month } = civilFromDays(day),
    summerSunday = weekday(day) === 0 && month >= 6 && month <= 9
  return between(second, summerSunday ? 7 : 9, 22)
}

/** The share of its `MIX` weight each kind keeps `when`, on a farm edge or not: its hours and days. */
const KEEP = {
  car: () => 1,
  van: (when) => (kindOfDay(when.day) !== "holiday" && between(when.second, 7, 19) ? 1 : 1 / 3),
  ape: (when) => (between(when.second, 6, 21) ? 1 : 0),
  truck: (when) => (truckBan(when) ? 0 : 1),
  bus: (when) =>
    between(when.second, 6, 21)
      ? { working: 1, saturday: 0.5, holiday: 0.25 }[kindOfDay(when.day)]
      : 0,
  tractor: (when, farm) =>
    farm && kindOfDay(when.day) !== "holiday" && between(when.second, 7, 19) ? 1 : 0,
} as const satisfies Record<Kind, (when: When, farm: boolean) => number>

/** Each kind's weight, %, on an edge of `setting` (a farm edge or not) `when`: the mix in its hours, cars taking what the rest give up. */
export const kindWeights = (
  setting: Setting,
  farm: boolean,
  when: When,
): Readonly<Record<Kind, number>> => {
  const weights = { car: 0, van: 0, ape: 0, truck: 0, bus: 0, tractor: 0 }
  for (const kind of KINDS) weights[kind] = MIX[setting][kind] * KEEP[kind](when, farm)
  weights.car = 100 - weights.van - weights.ape - weights.truck - weights.bus - weights.tractor
  return weights
}

/** A kind drawn by `weights` (one draw). */
export const drawKind = (random: Random.Random, weights: Readonly<Record<Kind, number>>): Kind =>
  random.weighted(KINDS, (kind) => weights[kind]) ?? "car"

/** A traffic edge from this many residents within 60 m (`residentsAlong`) is a town's, from `PEOPLED` a village's. */
const TOWN_EDGE = 45
/**
 * The setting of traffic `edge`: a motor road's, else by the residents along it (0 off the walk network), which reads the tiles
 * round it (`residentsAlong`). The traffic mix and the parked vans read it.
 */
export const settingOf = (edge: number): Setting => {
  if (isMotorRoad(roadOf(edge))) return "motor"
  const residents = residentsAlong(edge)
  return residents >= TOWN_EDGE ? "town" : residents >= PEOPLED ? "village" : "countryside"
}

/** The models of `kind`. */
type OfKind<K extends Kind> = {
  [M in VehicleModel]: (typeof VEHICLES)[M]["kind"] extends K ? M : never
}[VehicleModel]
/** A car traffic and the parked spots draw: every car but the Carabinieri's. */
type CivilCar = Exclude<OfKind<"car">, "carabinieri">

/**
 * Each car's share, %: an estimate weighting ACI's 2025 sales by the older fleet on the road, the
 * Panda first in both (the realistic-traffic spec).
 */
const CAR_SHARES = {
  panda: 35,
  punto: 20,
  cinquecento: 15,
  duster: 15,
  tipo: 15,
} as const satisfies Record<CivilCar, number>
const CARS = Object.keys(CAR_SHARES) as ReadonlyArray<CivilCar>

/**
 * A car drawn by `CAR_SHARES` among those `fits` (one draw; none and undefined when none fits).
 * Where a Giulia-class car does not fit (a lane too narrow, a spot too steep for it), the
 * Panda-class ones share its draw in their own ratio, the Panda 70% and the 500 30%.
 */
export const drawCar = (
  random: Random.Random,
  fits: (model: CivilCar) => boolean,
): CivilCar | undefined => random.weighted(CARS, (car) => (fits(car) ? CAR_SHARES[car] : 0))

/** The model a kind other than a car draws, one of that kind: the bus has none yet (its slice), so it draws a car. */
const MODELS: { readonly [K in Exclude<Kind, "car">]: OfKind<K> | undefined } = {
  van: "van",
  ape: "ape",
  truck: "truck",
  bus: undefined,
  tractor: "tractor",
}

/**
 * A traffic model for `edge` `when`: a kind drawn by the edge's weights, then its model where it
 * fits, else a car that fits (`drawCar`), else an Ape (only in its hours); undefined if none fits.
 * A tractor is drawn only on a farm edge (`isFarmEdge`), which is asked only where the setting and
 * the hour give a tractor a weight, since a first ask scans the land cover round the edge.
 */
export const pickModel = (
  random: Random.Random,
  edge: number,
  when: When,
): VehicleModel | undefined => {
  const setting = settingOf(edge),
    farm = MIX[setting].tractor > 0 && KEEP.tractor(when, true) > 0 && isFarmEdge(edge)
  const weights = kindWeights(setting, farm, when)
  const fits = (model: VehicleModel) => allowsModel(edge, model)
  const kind = drawKind(random, weights)
  const own = kind === "car" ? undefined : MODELS[kind]
  if (own !== undefined && fits(own)) return own
  return drawCar(random, fits) ?? (weights.ape > 0 && fits("ape") ? "ape" : undefined)
}
