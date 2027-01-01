/**
 * Which of the map's parked spots hold a car, and which car: a hash of the spot's place and the
 * game's seed (`Parking`) decides both, so within one game a street looks the same each time the
 * player comes back to it, `?seed=N` parks another set, and a spot keeps its car when a build adds or
 * drops others (its index, which they move, plays no part). Only the spots round the player hold
 * their cars: `SpawnWorld` parks those round the start, `PopulateParked` those the player nears or jumps to.
 *
 * @module population/parked
 */
import { Random, Vec2 } from "@typeonce/ritmo-math"

import { wrapAngle } from "../body.ts"
import { resting } from "../chassis.ts"
import { staticGrid } from "../collide.ts"
import { mix } from "../hash.ts"
import { ANCHOR, MAP, type ParkedSpot, type Rest } from "../map/index.ts"
import { standsLevel } from "../map/parked-spots.ts"
import { clearsOn, restOn } from "../parking.ts"
import { roadOf, trafficIndex } from "../route.ts"
import { type DamageValue, Game, Parked, type PoseValue } from "../schema.ts"
import { parkedCar, randomColor } from "../spawning.ts"
import { LANE_CLASS_SPECS, VEHICLES, type VehicleModel } from "../vehicles.ts"
import { VIEW_REACH } from "../view.ts"
import { drawCar, settingOf } from "./traffic-demand.ts"

/**
 * At most this many vehicles that are not traffic stand at once, the Carabinieri's, the stolen and the wrecked included: what a
 * game parked over the whole map before parking followed the player. `TRAFFIC.max` more drive.
 */
export const PARKED = 200
/**
 * Parked cars round the player: spots `fill` m away fill out of view (at setup, every spot within `fill[1]` m of the start; the
 * step the player jumps, every one out of the view they jumped from), and a car still as it was parked goes beyond `despawn` m,
 * so its spot fills again when the player comes back.
 */
export const PARKING = { fill: [VIEW_REACH, 300], despawn: 400 } as const
/**
 * Share of a map's civilian spots (where a Panda stands level, the Carabinieri's two left out) that hold a car: what `PARKED` cars
 * made of them when every car was parked at setup, 198 of the 733 Lunigiana had then and 198 of Cesena's 1223, by the map's file
 * name (any other map takes Lunigiana's). Kept as the maps grow.
 */
const LUNIGIANA = 198 / 733
const SHARE: Readonly<Record<string, number>> = { monzone: LUNIGIANA, cesena: 198 / 1223 }
const share = SHARE[MAP.name] ?? LUNIGIANA
/**
 * A spot's car is a marble truck when its roll is under this, on a primary, secondary or tertiary road's spot where a truck fits; a
 * van when it is at least `VAN` and under `APE`, on a town's or a village's spot where a van fits (`vanFits`); an Ape when it is at least `APE`,
 * where an Ape stands level; else a car drawn by the car shares among those that stand level there (`drawCar`).
 */
const TRUCK = 0.1
const VAN = 0.7
const APE = 0.8
/** A parked car still stands as it was parked within this of its spot: m, and rad of heading. */
const ON_SPOT = { off: 0.5, turned: 0.1 } as const
const CARABINIERI_BLUE = 0x1d2b4f

const SPOTS = MAP.spawns.parked
/** Whether `model` stands level enough on `spot` to park there (the build baked a bit per parkable lane class, its model's: src/sim/parking.ts, which `restOn` agrees with). */
const level = (model: VehicleModel, spot: ParkedSpot): boolean =>
  standsLevel(spot, VEHICLES[model].laneClass)
/** The kerbs a marble truck parks by: the main roads with parked spots (spawns.ts parks none by a motorway or trunk road). */
const TRUCK_KERBS: ReadonlySet<string> = new Set(["primary", "secondary", "tertiary"])
const onMainRoad = (s: Vec2.Vec2) => TRUCK_KERBS.has(roadOf(trafficIndex.nearest(s.x, s.y)).cls)
/**
 * Whether a van parks on `spot`: on a town's or a village's street (its nearest traffic edge's setting, by the residents along
 * it), standing level and clear of the walls, which it is longer than the spot's box to reach (`clearsOn`, worked out here as its
 * rest is). Reads the tiles round the spot.
 */
const vanFits = (spot: ParkedSpot) => {
  if (!level("van", spot)) return false
  const setting = settingOf(trafficIndex.nearest(spot.x, spot.y)),
    rest = restOn("van", spot)
  return (
    (setting === "town" || setting === "village") &&
    rest !== undefined &&
    clearsOn("van", spot, rest)
  )
}

/** The two spots nearest the Carabinieri station the build chose (`MAP.spawns.carabinieri`) where a Carabinieri car stands level: theirs, never a civilian's. */
export const CARABINIERI: ReadonlyArray<number> = MAP.spawns.carabinieri.map((c) => c.spot)

const START_CAR_REACH = 25
const START_CAR =
  MAP.name === "cesena"
    ? SPOTS.flatMap((spot, index) => {
        const distance = Vec2.distanceSquared(spot, MAP.spawns.player)
        return distance <= START_CAR_REACH ** 2 &&
          level("panda", spot) &&
          !CARABINIERI.includes(index)
          ? [{ index, distance }]
          : []
      }).sort((a, b) => a.distance - b.distance || a.index - b.index)[0]?.index
    : undefined

/** A car to park: its model and paint. */
interface ParkedLook {
  readonly model: VehicleModel
  readonly color: number
}

/** A spot's place as one number: its x and y in whole decimetres (the build rounds spots to 0.1 m), hashed. */
const placeOf = (spot: ParkedSpot): number =>
  mix(Math.round(spot.x * 10) ^ mix(Math.round(spot.y * 10)))

/**
 * The car the game of `seed` draws for spot `index` (where its model tilts, a Panda parks in its place: `standing`), or undefined when the spot stays empty (or is the Carabinieri's, or too steep
 * for a Panda): a random stream seeded by the hash of the seed and the spot's place decides whether it holds one, then the kind,
 * the car's model, and the paint. A Giulia-class car (the Punto, the Duster, the Tipo SW) parks only where its class stands
 * level, elsewhere the Panda-class ones share its draw. Only a van's draw reads the tiles round the spot (`vanFits`). Cesena's nearest level civilian spot within 25 m of the start always
 * holds a Panda.
 */
export const carOn = (seed: number, index: number): ParkedLook | undefined => {
  const spot = SPOTS[index]
  if (spot === undefined || !level("panda", spot) || CARABINIERI.includes(index)) return undefined
  const random = Random.make(mix(seed ^ placeOf(spot)))
  if (index === START_CAR) return { model: "panda", color: randomColor(random, "panda") }
  if (random.next() >= share) return undefined
  const roll = random.next()
  const model =
    roll < TRUCK && spot.truck === true && onMainRoad(spot)
      ? "truck"
      : roll >= APE && level("ape", spot)
        ? "ape"
        : roll >= VAN && roll < APE && vanFits(spot)
          ? "van"
          : // The Panda stands level here, so some car does.
            drawCar(random, (car) => level(car, spot))!
  return { model, color: randomColor(random, model) }
}

const grid = staticGrid(
  SPOTS.length,
  (i) => [SPOTS[i]!.x, SPOTS[i]!.y, SPOTS[i]!.x, SPOTS[i]!.y],
  100,
  ANCHOR,
)
/** The indices of the spots within `r` m of `at`, in a fixed order: by the grid's cells, south to north and west to east, then by index. */
export const spotsWithin = (at: Vec2.Vec2, r: number): Array<number> => {
  const found: Array<number> = []
  grid(at.x - r, at.y - r, at.x + r, at.y + r, (i) => {
    if (Vec2.distanceSquared(SPOTS[i]!, at) <= r * r) found.push(i)
  })
  return found
}

/** `model` in `color` at rest on `spot` with `rest`: its Pose the spot's alone, not the bakes beside it. */
const atRest = (model: VehicleModel, color: number, spot: ParkedSpot, [z, pitch, roll]: Rest) =>
  parkedCar(model, color, { x: spot.x, y: spot.y, angle: spot.angle }, resting(z, pitch, roll))
/** A Carabinieri car at rest on spot `index`, as the build baked it (the station's ground is not in memory wherever the player is): no `Parked`, so it stays wherever the player goes. */
export const carabinieriOn = (index: number) => {
  const baked = MAP.spawns.carabinieri.find((c) => c.spot === index)
  if (baked === undefined) throw new Error(`parked spot ${index} is not the Carabinieri's`)
  return atRest("carabinieri", CARABINIERI_BLUE, SPOTS[index]!, baked.rest)
}
/**
 * The model that parks on `spot` when the dice gave `model`, and its rest there (`restOn`: reads the ground at the spot): `model`
 * where it stands level; else, for a model that is not its lane class's own, a Panda where one does. A level bit is its class
 * model's, whose wheels stand elsewhere than another model's of the class: on a bank's edge the 500, the Punto, the Duster or
 * the Tipo SW can tilt past the limit where the Panda or the Giulia does not (under one spot in a hundred over Lunigiana's), and
 * a Panda parks there in its place. A class's own model gets none: its bit was baked on its own rest.
 */
export const standing = (
  model: VehicleModel,
  spot: ParkedSpot,
): readonly [VehicleModel, Rest] | undefined => {
  const own = restOn(model, spot)
  if (own !== undefined) return [model, own]
  if (model === LANE_CLASS_SPECS[VEHICLES[model].laneClass].model) return undefined
  const panda = restOn("panda", spot)
  return panda === undefined ? undefined : ["panda", panda]
}

/** A car as it parks on a spot: the model that stands there (`standing`), its paint, and its rest. */
interface ParkingCar extends ParkedLook {
  readonly rest: Rest
}

/**
 * The car that parks on spot `index` when the dice gave `car` (`carOn`): `car`'s model where it stands level, else a Panda in its
 * place (`standing`: reads the ground there, so the tiles round the player are in memory), in `car`'s paint and at rest there.
 * Throws where nothing stands level, which `carOn` never gives.
 */
export const asParked = (index: number, car: ParkedLook): ParkingCar => {
  const stands = standing(car.model, SPOTS[index]!)
  if (stands === undefined)
    throw new Error(`a ${car.model} does not stand level on parked spot ${index}`)
  return { model: stands[0], color: car.color, rest: stands[1] }
}

/** `car` at rest on spot `index`, the spot's (`Parked`). */
export const parkedOn = (index: number, { model, color, rest }: ParkingCar) =>
  Game.Command.extend(atRest(model, color, SPOTS[index]!, rest), [Parked, { spot: index }])

/** Whether a car parked on spot `index` is still as it was parked: undamaged, its engine not drowned, and at `pose` on its spot. */
export const pristine = (index: number, pose: PoseValue, damage: DamageValue): boolean => {
  const spot = SPOTS[index]
  return (
    spot !== undefined &&
    damage.amount === 0 &&
    !damage.drowned &&
    Vec2.distanceSquared(pose, spot) <= ON_SPOT.off ** 2 &&
    Math.abs(wrapAngle(pose.angle - spot.angle)) <= ON_SPOT.turned
  )
}
