import { wheelsAt } from "../../sim/chassis.ts"
/**
 * The director: the brain of proximity and physical behaviour between the `Heard` frames of the
 * audio schedule and a `Speaker`. Each frame it finds the listener's ears (and the cabin around
 * them), the weather there (the sim's own laws, at the ears' height; its temperature sets how the
 * air absorbs), the masking floor, how enclosed the street or the tunnel is (and which reverb rings
 * there) and the rock faces that echo, lets its parts place every sound through the acoustic chain
 * (hearing.ts), keeps the loudest voices of each kind up to their caps, and flushes the speaker. Its
 * parts: vehicles, trains and level crossings, people (steps and cries), talk (conversations),
 * animals, the world around, thunder and gunfire. Pure TypeScript: Node tests drive it with a recording
 * speaker and a seeded random source.
 *
 * Time is the speaker's: before its context exists (and while it is suspended) no time passes;
 * the director still tracks who sits where, but measures and plays nothing. The bells follow the
 * game's clock, which the `Heard` frame carries.
 *
 * @module audio/director
 */
import { conditionsAt } from "../../sim/sky/local.ts"
import { VEHICLES } from "../../sim/vehicles.ts"
import { axesAt } from "../../sim/view.ts"
import { absorptionAt, EAR_HEIGHT } from "../acoustics.ts"
import { echoesAt, type Echo } from "../places.ts"
import { type Buried, buriedOnLine } from "../places/bores.ts"
import type { CabinModel, Heard, Speaker } from "../types.ts"
import { makeAnimals } from "./animals.ts"
import { makeCaptionedSpeech } from "./captioned-speech.ts"
import { makeCombatVoices } from "./combat.ts"
import { commit, makeFrame, type Offer } from "./frame.ts"
import { makeGunfire } from "./gunfire.ts"
import { makeOccluder } from "./occluder.ts"
import { makePassing } from "./passing.ts"
import { makePeople } from "./people.ts"
import { makeRail } from "./rail.ts"
import { makeTalk } from "./talk.ts"
import { makeThunder } from "./thunder.ts"
import { makeVehicles } from "./vehicles.ts"
import { makeWorld } from "./world.ts"

/** A frame longer than this (s) is a stall, not time passing. */
const MAX_DT = 0.25
/** A train's cab floor over the rail head, m: over the bogie and the power pack (the ATR 220's 1.2–1.3 m). */
const CAB_FLOOR = 1.2
/** Echoing rock faces are looked up again after this long (s) or this far (m). */
const ECHOES_EVERY = 1,
  ECHOES_MOVED = 10

/**
 * Where the listener sits: the level the ears ride over, the cabin around them, whether it stands in a tunnel and, in a train's
 * cab, the railway tunnel the ears themselves are in (a road's is found from where they are). In a car the
 * ears ride with it, in the air too, and in a train's cab over its rails (a rail deck, a tunnel); on foot over the ground the
 * sim has the player on (`listener.z`, their `Footing`): a bridge deck, not the river under it.
 */
export const seatOf = (
  heard: Heard,
): {
  readonly ground: number
  readonly inside: CabinModel | undefined
  readonly underground: boolean
  readonly buried?: Buried | undefined
} => {
  const { listener } = heard
  const seat = heard.vehicles.find((v) => v.id === listener.car)
  if (seat !== undefined)
    return { ground: wheelsAt(VEHICLES[seat.model], seat), inside: seat.model, underground: false }
  const cab = heard.trains.find((t) => t.id === listener.car)
  if (cab !== undefined) {
    const car = cab.cars[0]!,
      ahead =
        (listener.x - car.x) * Math.cos(car.angle) + (listener.y - car.y) * Math.sin(car.angle)
    return {
      ground: cab.cab + CAB_FLOOR,
      inside: cab.model,
      underground: car.tunnel,
      buried: buriedOnLine(cab.line, car.s + cab.facing * ahead),
    }
  }
  return { ground: listener.z, inside: undefined, underground: false }
}

/** The director playing through `speaker`; `random` drives birds, owls, dogs, animal calls and what people say. */
export const makeDirector = (
  speaker: Speaker,
  options: {
    readonly random?: () => number
    readonly combatCaption?: (text: string, delay: number, seconds: number) => void
  } = {},
): { readonly hear: (heard: Heard) => void } => {
  const random = options.random ?? Math.random
  const occluder = makeOccluder(),
    passing = makePassing(),
    speech = makeCaptionedSpeech(options.combatCaption),
    vehicles = makeVehicles(),
    rail = makeRail(),
    people = makePeople(speech),
    combatVoices = makeCombatVoices(speech),
    talk = makeTalk(),
    animals = makeAnimals(),
    world = makeWorld(),
    thunder = makeThunder(),
    gunfire = makeGunfire()
  let last: number | undefined
  let held: ReadonlySet<string> = new Set()
  let faces:
    | {
        readonly x: number
        readonly y: number
        readonly at: number
        readonly echoes: ReadonlyArray<Echo>
      }
    | undefined

  return {
    hear: (heard) => {
      const now = speaker.now(),
        live = now > 0
      const dt = last === undefined ? 0 : Math.min(MAX_DT, Math.max(0, now - last))
      last = now
      const { listener } = heard
      const { ground, inside, underground, buried } = seatOf(heard)
      const air = conditionsAt(heard.sky.seconds, heard.weather, listener.x, listener.y, ground)
      const ears = {
        x: listener.x,
        y: listener.y,
        z: ground + EAR_HEIGHT,
        vx: listener.vx,
        vy: listener.vy,
        right: axesAt(listener.yaw).right,
        absorption: absorptionAt(air.celsius),
      }
      const { ambient, street, bore } = world.listen(ears, now, dt, {
        sky: heard.sky,
        weather: heard.weather,
        discharge: heard.discharge,
        air,
        inside,
        underground,
      })
      if (
        live &&
        (faces === undefined ||
          now - faces.at >= ECHOES_EVERY ||
          Math.hypot(ears.x - faces.x, ears.y - faces.y) >= ECHOES_MOVED)
      ) {
        faces = { x: ears.x, y: ears.y, at: now, echoes: echoesAt(ears.x, ears.y) }
      }
      const offers: Array<Offer> = []
      const frame = makeFrame({
        heard,
        now,
        dt,
        live,
        ears,
        buried,
        air,
        inside,
        ambient,
        street,
        bore,
        random,
        occluder,
        passing,
        echoes: faces?.echoes ?? [],
        speaker,
        offers,
      })
      vehicles.hear(frame)
      rail.hear(frame)
      people.hear(frame)
      combatVoices(frame)
      talk.hear(frame)
      animals.hear(frame)
      world.hear(frame)
      thunder.hear(frame)
      gunfire.hear(frame)
      if (live) occluder.refresh(now)
      passing.next()
      held = commit(offers, speaker, held)
      speaker.bore(bore)
      speaker.flush()
    },
  }
}
