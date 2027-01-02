/**
 * What goes on sounding in a vehicle after a crash, on voices the game already holds, so nothing is
 * rendered for it: a parked car's alarm on its own horn, the horn of a nose crushed onto it stuck, and
 * a destroyed engine coughing out instead of stopping dead. Each ends by itself, or in the water that
 * drowns the car.
 *
 * @module audio/director/stricken
 */
import { destroyed } from "../../sim/damage.ts"
import { VEHICLES, type VehicleModel } from "../../sim/vehicles.ts"
import { hash01 } from "../../tools/geometry.ts"
import type { HeardVehicle } from "../types.ts"
import type { Frame } from "./frame.ts"
import type { Source } from "./hearing.ts"
import { LEVELS } from "./levels.ts"

/**
 * An alarm on the car's own horn, as UN R116 (6.3.2) has it: 25–30 s from the hit, on as long as
 * off, 1–3 times a second. `share` of the cars have one (an estimate).
 */
const ALARM = { seconds: 27, beat: 0.4, share: 0.5 } as const
/** The models sold with alarms: no work vehicle's, three-wheeler's or the Carabinieri's. */
const ALARMED: ReadonlySet<VehicleModel> = new Set([
  "panda",
  "cinquecento",
  "punto",
  "duster",
  "tipo",
  "van",
])
/**
 * A nose crushed from this barrier-equivalent speed, m/s, jams `share` of the horns on, for a time
 * drawn over `seconds` (estimates).
 */
const STUCK = { from: 10, share: 0.3, seconds: [3, 8] } as const
/**
 * A dying engine: for `seconds` its revs run down from what they were (at most `top` of the redline)
 * to `end` of its idle, the ignition cut but in the `coughs` (from, to, as shares of the time), each
 * catching weaker (estimates, no recording measured).
 */
const DYING = {
  seconds: 2.4,
  top: 0.6,
  end: 0.4,
  coughs: [
    [0.08, 0.2],
    [0.28, 0.38],
    [0.46, 0.55],
    [0.66, 0.72],
    [0.85, 0.9],
  ],
} as const

/** The engine of `model` `t` s after it died at `rpm`: its revs, load and whether it misfires; undefined once it has stopped. */
export const dyingEngine = (
  model: VehicleModel,
  rpm: number,
  t: number,
): { readonly rpm: number; readonly load: number; readonly misfire: boolean } | undefined => {
  const { idle, redline } = VEHICLES[model].engine,
    x = t / DYING.seconds
  if (!(x < 1)) return undefined
  const from = Math.min(rpm, DYING.top * redline),
    catches = DYING.coughs.some(([a, b]) => x >= a && x < b)
  return {
    rpm: DYING.end * idle + Math.max(0, from - DYING.end * idle) * (1 - x) ** 1.5,
    load: catches ? 1 - x : 0,
    misfire: !catches,
  }
}

/** A horn sounding by itself since `at`: an alarm's beats, or stuck, for `seconds`, where its car was last seen. */
interface Horn {
  readonly at: number
  readonly seconds: number
  readonly alarm: boolean
  readonly model: VehicleModel
  readonly source: Source
}

/** Whether `v` is a wreck, destroyed or drowned: neither its alarm nor its horn can start (the sim's `wrecked`). */
const dead = (v: HeardVehicle): boolean => destroyed(v.damage) || v.drowned

/** The stricken vehicles, with what is remembered between frames. */
export const makeStricken = () => {
  const horns = new Map<number, Horn>()
  /** Vehicle → its engine's revs when it last ran, and when it died, if it did. */
  const engines = new Map<number, { readonly rpm: number; readonly died?: number }>()
  /** The vehicles someone has driven: parked again, their alarm is not set. */
  const driven = new Set<number>()

  return {
    /** Vehicle `v` was hit where it stands: parked and untouched, its alarm goes off, if it has one and it is not already sounding. */
    bump: (v: HeardVehicle, now: number): void => {
      const { id, model } = v
      if (v.running || driven.has(id) || horns.has(id) || dead(v)) return
      if (ALARMED.has(model) && hash01(id, 11) < ALARM.share)
        horns.set(id, { at: now, seconds: ALARM.seconds, alarm: true, model, source: v })
    },
    /** The nose of vehicle `v` was crushed at `speed` (barrier-equivalent, m/s), at `worn` at most before: the first hit hard enough may jam its horn on. */
    crush: (v: HeardVehicle, speed: number, worn: number, now: number): void => {
      const { id, model } = v
      if (dead(v) || speed < STUCK.from || worn >= STUCK.from) return
      if (hash01(id, 12) >= STUCK.share) return
      const [from, to] = STUCK.seconds
      horns.set(id, {
        at: now,
        seconds: from + (to - from) * hash01(id, 13),
        alarm: false,
        model,
        source: v,
      })
    },
    /**
     * How `v`'s engine, destroyed while it ran, still coughs; undefined while it runs, once it has stopped, or switched off whole.
     * A drowned one stops dead, the water in its cylinders locking it.
     */
    engine: (v: HeardVehicle, now: number): ReturnType<typeof dyingEngine> => {
      if (v.running) return void engines.set(v.id, { rpm: v.rpm })
      const { rpm = 0, died = now } = engines.get(v.id) ?? {}
      const coughing =
        v.burning && !v.drowned && rpm > 0 ? dyingEngine(v.model, rpm, now - died) : undefined
      if (coughing === undefined) engines.delete(v.id)
      else engines.set(v.id, { rpm, died })
      return coughing
    },
    /** Whether the horn of vehicle `id` goes on by itself. */
    sounding: (id: number): boolean => horns.has(id),
    /** Holds the horns that still sound this frame, and forgets the engines out of earshot. */
    hear: (frame: Frame, byId: ReadonlyMap<number, HeardVehicle>): void => {
      const { heard, now } = frame,
        mine = heard.listener.car,
        keyOf = (id: number) => (id === mine ? undefined : `car:${id}`)
      for (const v of byId.values()) if (v.running) driven.add(v.id)
      for (const id of engines.keys()) if (!byId.has(id)) engines.delete(id)
      for (const h of heard.happenings) if (h.kind === "explosion") horns.delete(h.source)
      for (const [id, horn] of horns) {
        // A parked car standing still is no longer heard: its horn goes on where it was last seen.
        const v = byId.get(id),
          source = v ?? { ...horn.source, vx: 0, vy: 0 },
          t = now - horn.at
        // It dies with the battery in the fire or under water, and an alarm with whoever starts the car.
        if (
          t >= horn.seconds ||
          v?.burning === true ||
          v?.drowned === true ||
          (horn.alarm && v?.running === true)
        ) {
          horns.delete(id)
          continue
        }
        horns.set(id, { ...horn, source })
        if (horn.alarm && Math.floor(t / ALARM.beat) % 2 === 1) continue
        frame.hold(
          `horn:${id}`,
          { kind: "horn", model: horn.model },
          frame.path(keyOf(id), source, LEVELS.horn, { doppler: true }),
        )
      }
    },
  }
}
