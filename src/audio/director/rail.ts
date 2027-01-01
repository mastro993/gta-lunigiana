/**
 * Every train and level-crossing sound. A train's power packs, one under each end car, at the revs
 * and load its power gives; its wheels on the rails as a line source along its cars in the open,
 * with the clacks of its axles over the switches (places/track.ts), its brakes squealing to a stand
 * and their air venting as they release from holding it, from the same place; its wheels squealing
 * round a tight curve on dry rail, from the bogie on it nearest the ears; the player's horn
 * from the cab (H its high tone, N its low one) and the AI drivers' (the sim's `Whistle`). What
 * sounds in a tunnel is heard out of the mouth losing least on the way to the ears (./ways.ts): a power pack, a horn, and each
 * car's own length of the rolling, which with the cars in the open is one voice, their sound summed
 * at the ears, so the level runs on as the cars pass a mouth. The player's own train is heard from
 * its cab as a car's own engine is from its seat (`OWN_TRAIN_DB`): from where each source is,
 * through the cab's lowpass, with nothing in the way. A level crossing whose bell rings is one
 * voice at its centre. What stands in the way is cached for each end car's power pack
 * (`train:id:k`), the horn (`train:id:horn`), the place the wheels and brakes, and their air, in
 * the open are heard from (`train:id:wheels`, so it eases on as that place runs along the train),
 * each car in a tunnel (`train:id:wheels:k`) and the squealing bogie (`train:id:squeal`).
 *
 * @module audio/director/rail
 */
import { serviceShare } from "../../sim/rail/dynamics.ts"
import { LINES, pointAt } from "../../sim/rail/lines.ts"
import { TRAINS } from "../../sim/rail/models.ts"
import { airAt, snowAspect } from "../../sim/sky/climate.ts"
import { underfoot } from "../../sim/sky/underfoot.ts"
import { hash01 } from "../../tools/geometry.ts"
import {
  CABIN,
  type LineSegment,
  lineLevel,
  mixGain,
  panOf,
  spreading,
  sumDb,
} from "../acoustics.ts"
import { type Buried, buriedOnLine, cutAtMouths } from "../places/bores.ts"
import { curveAt, switchesBetween } from "../places/track.ts"
import type { HeardCar, HeardTrain } from "../rail-types.ts"
import { engineQuiet } from "../synth/engine.ts"
import {
  axleOffsets,
  bogieOffsets,
  brakesQuiet,
  brakesTargets,
  curveSquealQuiet,
  curveSquealTargets,
  LOOKAHEAD,
  railsQuiet,
} from "../synth/rail.ts"
import { type Frame, groundAt } from "./frame.ts"
import { type Ears, type Hearing, SILENT, type Source } from "./hearing.ts"
import { ENGINE, type Level, LEVELS, OWN_TRAIN_DB, ROLLING } from "./levels.ts"

/** Source heights over the rail head, m: the wheels, the power packs under the floor, the horn on the cab's roof. */
const OVER_RAIL = { wheels: 0.4, pack: 0.8, horn: 3.6 } as const
/** A crossing's bell on its post, m over the road. */
const BELL_HEIGHT = 2.5
/** A point source's level at 1 m under its sound power, dB: 10·log10(4π). */
const FREE_FIELD = 10 * Math.log10(4 * Math.PI)

/**
 * The player's own train from its cab, as a car's own engine is heard from its seat (`OWN_ENGINE` in ./vehicles.ts): `seat`
 * dB(A) at the ears from anywhere within half the cab's car of them, falling off with distance down the train past that, panned
 * from where the source is and dulled by the cab's lowpass; no Doppler, no ground, nothing in the way.
 */
const fromCab = (frame: Frame, train: HeardTrain, source: Source, seat: number): Hearing => {
  const { ears } = frame,
    reach = TRAINS[train.model].cars[0] / 2
  const dx = source.x - ears.x,
    dy = source.y - ears.y,
    r = Math.hypot(dx, dy, source.z - ears.z)
  const loss = spreading(r, reach) - spreading(reach, reach)
  return {
    placement: {
      gain: mixGain(seat, loss),
      pan: panOf(dx, dy, ears.right),
      cutoff: CABIN[train.model].cutoff,
      cents: 0,
      wet: 0,
    },
    level: seat - loss,
    audible: true,
    r,
    delay: 0,
  }
}

/** Car `car` of `train`'s velocity on the ground, m/s: the train's speed toward its front along the car. */
const velocityOf = (train: HeardTrain, car: HeardCar) => ({
  vx: train.v * train.facing * Math.cos(car.angle),
  vy: train.v * train.facing * Math.sin(car.angle),
})

/** The end of `car` toward the train's front (`sign` 1) or its rear (−1). */
const endOf = (car: HeardCar, sign: 1 | -1) => ({
  x: car.x + (sign * Math.cos(car.angle) * car.length) / 2,
  y: car.y + (sign * Math.sin(car.angle) * car.length) / 2,
})

/** Each of `train`'s axles' s along its line. */
const axlesOf = (train: HeardTrain): ReadonlyArray<number> =>
  axleOffsets(train.model).map((at) => train.s - train.facing * at)

/**
 * The bogie of `train` that squeals loudest at `ears`: of those on its tightest curve (`curveAt`), the nearest; that curve's
 * radius (m, Infinity off one) and the bogie's s.
 */
const squealingBogie = (
  ears: Ears,
  train: HeardTrain,
): { readonly radius: number; readonly s: number } => {
  const track = LINES[train.line]!
  let best = { radius: Infinity, s: train.s, far: Infinity }
  for (const offset of bogieOffsets(train.model)) {
    const s = train.s - train.facing * offset,
      radius = curveAt(train.line, s)
    if (radius > best.radius) continue
    const at = pointAt(track, s),
      far = Math.hypot(at.x - ears.x, at.y - ears.y)
    if (radius < best.radius || far < best.far) best = { radius, s, far }
  }
  return best
}

/** A part of a train's rolling: what of it runs in the open together, or a car's length in a tunnel. */
interface Part {
  /** The key its obstacles are kept under. */
  readonly key: string
  readonly source: Source
  readonly level: Level
  /** The tunnel it lies in. */
  readonly buried: Buried | undefined
  /** Its share of the train's length. */
  readonly share: number
}

/**
 * The parts of `train`'s rolling: its length in the open as a line source, heard from its nearest point (the player's own train,
 * all of it), and each car's length in a tunnel a point of that length's sound power. A car across a portal is cut there.
 */
export const rollingOf = (ears: Ears, train: HeardTrain): ReadonlyArray<Part> => {
  const { cars } = train,
    whole = cars.reduce((sum, car) => sum + car.length, 0),
    parts: Array<Part> = [],
    open: Array<{
      readonly car: HeardCar
      readonly line: LineSegment
      readonly from: number
      readonly length: number
    }> = []
  cars.forEach((car, k) => {
    const [ux, uy] = [Math.cos(car.angle), Math.sin(car.angle)]
    for (const { from, to, tunnel } of train.mine
      ? [{ from: -car.length / 2, to: car.length / 2, tunnel: false }]
      : cutAtMouths(train.line, car.s, car.length, train.facing)) {
      const length = to - from,
        middle = (from + to) / 2
      if (!tunnel) {
        open.push({
          car,
          line: {
            ax: car.x + ux * from,
            ay: car.y + uy * from,
            bx: car.x + ux * to,
            by: car.y + uy * to,
            lw: ROLLING.lw,
          },
          from,
          length,
        })
        continue
      }
      parts.push({
        key: `train:${train.id}:wheels:${k}`,
        source: {
          x: car.x + ux * middle,
          y: car.y + uy * middle,
          z: car.z + OVER_RAIL.wheels,
          ...velocityOf(train, car),
        },
        level: { db: ROLLING.lw + 10 * Math.log10(length) - FREE_FIELD, rMin: ROLLING.rMin },
        buried: buriedOnLine(train.line, car.s + train.facing * middle),
        share: length / whole,
      })
    }
  })
  if (open.length === 0) return parts
  // The point of it nearest the ears, at the rail's own height there: it runs on as another car comes out.
  const near = open
    .map(({ car, line, from, length }) => {
      const [ux, uy] = [Math.cos(car.angle), Math.sin(car.angle)],
        along = Math.min(length, Math.max(0, (ears.x - line.ax) * ux + (ears.y - line.ay) * uy)),
        [x, y] = [line.ax + ux * along, line.ay + uy * along]
      return { car, x, y, s: car.s + train.facing * (from + along) }
    })
    .reduce((a, b) =>
      Math.hypot(b.x - ears.x, b.y - ears.y) < Math.hypot(a.x - ears.x, a.y - ears.y) ? b : a,
    )
  const z = pointAt(LINES[train.line]!, near.s).z + OVER_RAIL.wheels,
    source = { x: near.x, y: near.y, z, ...velocityOf(train, near.car) },
    r = Math.hypot(near.x - ears.x, near.y - ears.y, z - ears.z)
  // Over or under the train (a deck, a hill over a cutting), the ears are as far from it as their height.
  const level = lineLevel(
    open.map(({ line }) => line),
    ears.x,
    ears.y,
    ears.z - z,
  )
  return [
    {
      key: `train:${train.id}:wheels`,
      source,
      // Its level there re 1 m.
      level: { db: level + spreading(r, ROLLING.rMin), rMin: ROLLING.rMin },
      buried: undefined,
      share: open.reduce((sum, { length }) => sum + length, 0) / whole,
    },
    ...parts,
  ]
}

/** One voice's `parts` as heard, their energy summed, from where the loudest is heard. */
const together = (parts: ReadonlyArray<Hearing>): Hearing => {
  const heard = parts.filter((part) => part.audible)
  if (heard.length < 2) return heard[0] ?? SILENT
  const loudest = heard.reduce((a, b) => (b.placement.gain > a.placement.gain ? b : a))
  return {
    ...loudest,
    level: sumDb(heard.map((part) => part.level)),
    placement: {
      ...loudest.placement,
      gain: Math.hypot(...heard.map((part) => part.placement.gain)),
    },
  }
}

/** The train and crossing part of the director, with what it remembers between frames. */
export const makeRail = () => {
  /** Train → its brakes last frame (0…1 of the emergency rate): to hear them release. */
  const braking = new Map<number, number>()
  return {
    hear: (frame: Frame): void => {
      const { heard } = frame
      for (const train of heard.trains) {
        const { cars } = train,
          spec = TRAINS[train.model],
          was = braking.get(train.id)
        braking.set(train.id, train.brake)
        // One power pack under each end car.
        for (let i = 0; i < Math.min(spec.engines, cars.length); i++) {
          const k = i === 0 ? 0 : cars.length - 1,
            car = cars[k]!
          const source = {
            x: car.x,
            y: car.y,
            z: car.z + OVER_RAIL.pack,
            ...velocityOf(train, car),
          }
          frame.hold(
            `engine:${train.id}:${i}`,
            {
              kind: "engine",
              model: train.model,
              rpm: train.rpm,
              load: train.load,
              inside: false,
              variant: hash01(train.id, i),
              damage: 0,
              misfire: false,
            },
            train.mine
              ? fromCab(frame, train, source, OWN_TRAIN_DB.pack)
              : frame.path(`train:${train.id}:${k}`, source, ENGINE[train.model], {
                  doppler: true,
                  quiet: engineQuiet(train.model, train.rpm, train.load),
                  buried: buriedOnLine(train.line, car.s),
                }),
          )
        }
        const rolling = rollingOf(frame.ears, train),
          [first] = rolling
        if (first !== undefined) {
          /** Another train's rolling as heard, `quiet` dB under its nominal: each part at its own level, or its share of `level`. */
          const outside = (level: Level | undefined, quiet: number, doppler = true) =>
            together(
              rolling.map(({ key, source, level: own, buried, share }) =>
                frame.path(
                  key,
                  source,
                  level === undefined ? own : { ...level, db: level.db + 10 * Math.log10(share) },
                  { doppler, quiet, buried },
                ),
              ),
            )
          const axles = axlesOf(train),
            reach = Math.abs(train.v) * LOOKAHEAD + 1
          frame.hold(
            `rails:${train.id}`,
            {
              kind: "rails",
              v: train.v,
              axles,
              joints: switchesBetween(
                train.line,
                Math.min(...axles) - reach,
                Math.max(...axles) + reach,
              ),
            },
            train.mine
              ? fromCab(frame, train, first.source, OWN_TRAIN_DB.rails)
              : outside(undefined, railsQuiet(train.v)),
          )
          const brakes = { kind: "brakes", speed: Math.abs(train.v), brake: train.brake } as const
          if (brakesTargets(brakes) > 0)
            frame.hold(
              `brakes:${train.id}`,
              brakes,
              train.mine
                ? fromCab(frame, train, first.source, OWN_TRAIN_DB.brakes)
                : outside(LEVELS.brakes, brakesQuiet(brakes)),
            )
          // Brakes released from holding it (the full service step or more): their cylinders' air venting, as a bus's
          // does, once as they fall under the hold (the emergency brake easing back to it still holds the train).
          const hold = serviceShare(spec) - 1e-9
          if (was !== undefined && was >= hold && train.brake < hold)
            frame.play(
              { kind: "airBrake" },
              train.mine
                ? frame.path(undefined, first.source, LEVELS.airBrake)
                : outside(LEVELS.airBrake, 0, false),
            )
        }
        // Round a tight curve its wheels squeal, from the bogie on it nearest the ears, unless the rail is wet or under snow there
        // (dry in a tunnel); the player's from its cab, as its brakes are.
        const bogie = squealingBogie(frame.ears, train),
          dry = {
            kind: "curveSqueal",
            radius: bogie.radius,
            speed: Math.abs(train.v),
            wet: 0,
          } as const
        if (curveSquealTargets(dry) > 0) {
          const rail = pointAt(LINES[train.line]!, bogie.s),
            seconds = heard.sky.seconds,
            ground = rail.tunnel
              ? undefined
              : underfoot(heard.weather, airAt(seconds, heard.weather), snowAspect(seconds))(
                  rail.x,
                  rail.y,
                  rail.z,
                ),
            squeal = { ...dry, wet: ground === undefined ? 0 : Math.max(ground.wet, ground.snow) },
            car = cars.reduce((a, c) =>
              Math.abs(c.s - bogie.s) < Math.abs(a.s - bogie.s) ? c : a,
            ),
            source = {
              x: rail.x,
              y: rail.y,
              z: rail.z + OVER_RAIL.wheels,
              ...velocityOf(train, car),
            }
          if (curveSquealTargets(squeal) > 0)
            frame.hold(
              `curveSqueal:${train.id}`,
              squeal,
              train.mine
                ? fromCab(frame, train, source, OWN_TRAIN_DB.squeal)
                : frame.path(`train:${train.id}:squeal`, source, LEVELS.curveSqueal, {
                    doppler: true,
                    quiet: curveSquealQuiet(squeal),
                    buried: buriedOnLine(train.line, bogie.s),
                  }),
            )
        }
        // The player's horn, on the active cab's roof: through the cab, as a car's horn is heard from its seat.
        const cab = cars[0]
        // Its lever gives one tone at a time: the high one while both keys are held.
        const tone = heard.horn ? "high" : heard.lowHorn ? "low" : undefined
        if (train.mine && tone !== undefined && cab !== undefined)
          frame.hold(
            `trainHorn:${train.id}:${tone}`,
            { kind: "trainHorn", tone },
            frame.path(
              undefined,
              { ...endOf(cab, 1), z: cab.z + OVER_RAIL.horn, ...velocityOf(train, cab) },
              LEVELS.trainHorn,
              { doppler: true },
            ),
          )
      }
      const trains = new Map(heard.trains.map((t) => [t.id, t]))
      for (const h of heard.happenings) {
        if (h.kind !== "whistle") continue
        const train = trains.get(h.train),
          cab = train?.cars[0]
        const at = { x: h.x, y: h.y, z: h.z + OVER_RAIL.horn }
        const onTrain = train !== undefined && cab !== undefined
        frame.play(
          { kind: "trainHonk", urgent: h.urgent },
          frame.path(
            `train:${h.train}:horn`,
            onTrain ? { ...at, ...velocityOf(train, cab) } : at,
            LEVELS.trainHonk,
            { buried: onTrain ? buriedOnLine(train.line, train.s) : undefined },
          ),
        )
      }
      // One bell per box, at its centre: two posts' bells started apart would flam. It gets no louder inside its posts, where
      // its bells stand: at the centre it would play 15 dB over its level there and duck the whole mix on every stroke.
      for (const crossing of heard.crossings) {
        if (!crossing.ringing) continue
        const key = `plBell:${crossing.id}`
        frame.hold(
          key,
          { kind: "plBell", variant: hash01(crossing.id, 7) },
          frame.path(
            key,
            { x: crossing.x, y: crossing.y, z: groundAt(crossing.x, crossing.y) + BELL_HEIGHT },
            { ...LEVELS.plBell, rMin: Math.max(LEVELS.plBell.rMin, crossing.posts) },
            { doppler: true },
          ),
        )
      }
      for (const id of braking.keys()) if (!trains.has(id)) braking.delete(id)
    },
  }
}
