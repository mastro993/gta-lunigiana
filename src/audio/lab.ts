/**
 * The audition page (lab.html; the dev server serves it, the production build leaves it out):
 * every synth on a button with its params on controls, played through the real emitter and
 * mixer from a distance and a side of the screen you pick, beside the level, gain, pan, lowpass
 * and reverb send the director gives it there: its calibration (director/levels.ts) through its
 * acoustic chain (director/hearing.ts), over flat ground with nothing in the way, in the place you
 * pick (`PLACES`: its street, its rock faces, a tunnel's bore). One-shots play through the game's
 * speaker with its echoes (director/one-shot.ts); a gun also fires a held burst at its rate. "Render
 * all" renders every voice and shot offline at a few representative params (lab-rows.ts: the
 * crashes over a matrix of bodies, targets and speeds, the scrape along every material, each engine
 * at its redline under full load, where its trim is calibrated, and worn by damage, one misfiring,
 * a train rolling over switches, speech in every register, each animal's calls) and tabulates
 * peak, RMS, spectral centroid and NaNs; `window.lab.renderAll()` returns the same rows, for CDP
 * checks. Thunder is heard from its own `distance` and `ears` height (its render holds the air),
 * aloft (over no ground, as the director hears it), from its first sound, under its cap; a train's
 * wheels as its whole length broadside. The controls' tables are in lab-forms.ts.
 *
 * @module audio/lab
 */
import { TRAIN_MODELS, trainLength } from "../sim/rail/models.ts"
import { VEHICLE_MODELS } from "../sim/vehicles.ts"
import { screenAxes } from "../sim/view.ts"
import {
  absorptionAt,
  AMBIENT_DB,
  CABIN,
  type Cabin,
  dbToGain,
  EAR_HEIGHT,
  gainToDb,
  spreading,
} from "./acoustics.ts"
import { makeKit } from "./buffers.ts"
import { CLEAR, hear, type Hearing } from "./director/hearing.ts"
import {
  BEDS,
  ENGINE,
  GUNSHOT,
  type Level,
  LEVELS,
  OWL,
  OWN_ENGINE_DB,
  rainDb,
  ROLLING,
  roofDb,
  speechLevel,
  WATER_R_MIN,
  windDb,
} from "./director/levels.ts"
import { capped, playOneShot } from "./director/one-shot.ts"
import { type Emitter, makeEmitter } from "./emitter.ts"
import {
  type Form,
  HELD,
  type HeldForm,
  OPTIONS,
  type PlaceName,
  PLACES,
  PLAYED,
  RANGES,
  RATES,
  soundOf,
  UNIT_RANGE,
  voiceOf,
} from "./lab-forms.ts"
import { type Row, SHOTS, type Sound } from "./lab-render.ts"
import { renderRows } from "./lab-rows.ts"
import { makeMixer, type Mixer, SILENCE_DB } from "./mixer.ts"
import { makeSpeaker } from "./speaker.ts"
import { animalQuiet } from "./synth/animals.ts"
import { breakQuiet } from "./synth/breaks.ts"
import { cicadasQuiet } from "./synth/cicadas.ts"
import { crashQuiet } from "./synth/crash/index.ts"
import { engineQuiet } from "./synth/engine.ts"
import { clunkQuiet } from "./synth/impacts.ts"
import { brakesQuiet, curveSquealQuiet, railsQuiet } from "./synth/rail.ts"
import { rainQuiet } from "./synth/rain.ts"
import { VOICES } from "./synth/tables.ts"
import { IN_CLOUD, thunderQuiet } from "./synth/thunder.ts"
import type {
  CabinModel,
  Continuous,
  EngineModel,
  Kit,
  OneShot,
  TrainTone,
  Voice,
  VoiceFactory,
} from "./types.ts"

type WaterBody = Extract<Continuous, { readonly kind: "water" }>["body"]

/** The screen axes on the ground, with the view in its home seat. */
const { right: SCREEN_RIGHT, up: SCREEN_UP } = screenAxes(0)

// ponytail: water as a point source: the river (the Lucido) and the stream (a 4 m one) at their 2 m bank level + 6 dB, the fountain at
// its 1 m level; the director takes each body's line-source level at the listener from places.
const WATER_DB = { fountain: 65, stream: 61, river: 76 } as const satisfies Record<
  WaterBody,
  number
>

/**
 * A source's calibration; `wet` marks one heard at the ears, with the director's reverb send for it (none); `under`, a bed
 * whose voice plays that many dB under its nominal by itself, which its gain gives back (world.ts); `quiet`, an engine, crash
 * or clunk that plays that many dB under its nominal, which masking counts (vehicles.ts).
 */
type Calibration = Level & {
  readonly wet?: number
  readonly under?: number
  readonly quiet?: number
}

/** How far a thunder is heard from, m: its strike point, or an in-cloud flash's start, by ears `ears` m over the ground under it. */
const rangeOf = (sound: Extract<OneShot, { readonly kind: "thunder" }>): number =>
  Math.hypot(sound.distance, (sound.bolt ? 0 : IN_CLOUD) - sound.ears)

/** A train's wheels heard broadside from `r` m: the line source of its whole length, as a point source's level re 1 m. */
const rollingAt = (r: number): number => {
  const d = Math.max(1, r),
    theta = 2 * Math.atan(trainLength(TRAIN_MODELS[0]) / 2 / d)
  return ROLLING.lw + 10 * Math.log10(theta / (4 * Math.PI * d)) + spreading(r, ROLLING.rMin)
}

/** `sound`'s calibration from `r` m: the beds and the own engine and the roof's drumming (from the driver's seat, through no cabin) sound at the ears. */
const sourceOf = (sound: Sound, r: number): Calibration =>
  sound.kind === "engine"
    ? sound.inside
      ? { db: OWN_ENGINE_DB, rMin: 1, wet: 0 }
      : {
          ...ENGINE[sound.model],
          quiet: engineQuiet(sound.model, sound.rpm, sound.load, sound.damage),
        }
    : sound.kind === "crash"
      ? { ...LEVELS.crash, quiet: crashQuiet(sound) }
      : sound.kind === "clunk"
        ? { ...LEVELS.clunk, quiet: clunkQuiet(sound.speed) }
        : sound.kind === "break"
          ? { ...LEVELS.break, quiet: breakQuiet(sound.speed) }
          : sound.kind === "talk" || sound.kind === "yell"
            ? speechLevel(sound.kind, sound.speaker)
            : sound.kind === "meow"
              ? { ...LEVELS.meow, quiet: animalQuiet(sound) }
              : sound.kind === "water"
                ? { db: WATER_DB[sound.body], rMin: WATER_R_MIN }
                : sound.kind === "wind"
                  ? {
                      db: windDb(sound.strength),
                      rMin: 1,
                      wet: 0,
                      under: BEDS.wind - windDb(sound.strength),
                    }
                  : sound.kind === "crickets"
                    ? { db: BEDS.crickets, rMin: 1, wet: 0 }
                    : sound.kind === "cicadas"
                      ? {
                          db: BEDS.cicadas - cicadasQuiet(sound.density),
                          rMin: 1,
                          wet: 0,
                          under: cicadasQuiet(sound.density),
                        }
                      : sound.kind === "rain"
                        ? { db: rainDb(sound.rate), rMin: 1, wet: 0, under: rainQuiet(sound.rate) }
                        : sound.kind === "roof"
                          ? {
                              db: roofDb(sound.rate),
                              rMin: 1,
                              wet: 0,
                              under: rainQuiet(sound.rate),
                            }
                          : sound.kind === "thunder"
                            ? { ...LEVELS.thunder, quiet: thunderQuiet(rangeOf(sound)) }
                            : sound.kind === "rails"
                              ? { db: rollingAt(r), rMin: ROLLING.rMin, quiet: railsQuiet(sound.v) }
                              : sound.kind === "brakes"
                                ? { ...LEVELS.brakes, quiet: brakesQuiet(sound) }
                                : sound.kind === "curveSqueal"
                                  ? { ...LEVELS.curveSqueal, quiet: curveSquealQuiet(sound) }
                                  : sound.kind === "gunshot"
                                    ? GUNSHOT[sound.gun]
                                    : sound.kind === "bird" && sound.species === "owl"
                                      ? OWL
                                      : LEVELS[sound.kind]

/** The listener's side of the page's controls: the source `r` m away towards `side` (−1 screen-left … 1 screen-right), their cabin and place. */
interface Where {
  readonly r: number
  readonly side: number
  readonly cabin: Cabin | undefined
  readonly place: PlaceName
}

/** Still ears over open, flat ground in air at 15 °C; sources stand at the same height, so `r` is the distance. */
const EARS = {
  x: 0,
  y: 0,
  z: EAR_HEIGHT,
  vx: 0,
  vy: 0,
  right: SCREEN_RIGHT,
  absorption: absorptionAt(15),
} as const

/** How `sound` reaches the listener at `where`, and its calibration. */
const heard = (
  sound: Sound,
  where: Where,
): { readonly hearing: Hearing; readonly source: Calibration } => {
  const source = sourceOf(sound, where.r),
    thunder = sound.kind === "thunder" ? rangeOf(sound) : undefined
  const r = thunder ?? (source.wet === undefined ? where.r : 0),
    ahead = Math.sqrt(1 - where.side * where.side)
  const at = {
    x: r * (where.side * SCREEN_RIGHT.x + ahead * SCREEN_UP.x),
    y: r * (where.side * SCREEN_RIGHT.y + ahead * SCREEN_UP.y),
    z: EAR_HEIGHT,
  }
  // The game plays the listener's own engine and the roof's drumming through no cabin (the synths make their own).
  const own = (sound.kind === "engine" && sound.inside) || sound.kind === "roof"
  const hearing = hear({
    ears: EARS,
    source: at,
    db: source.db,
    rMin: source.rMin,
    height: EAR_HEIGHT,
    aloft: source.aloft,
    quiet: source.quiet,
    between: CLEAR,
    ambient: AMBIENT_DB,
    street: PLACES[where.place].street,
    cabin: own ? undefined : where.cabin,
  })
  // Uncapped: the echoes keep the way's own level, and `capped` holds the direct sound down as the director does. Thunder's air
  // is in its render, so only the cabin closes it.
  const placement = {
    ...hearing.placement,
    gain: hearing.placement.gain * dbToGain(source.under ?? 0),
    cutoff: thunder === undefined ? hearing.placement.cutoff : (where.cabin?.cutoff ?? 20000),
    wet: source.wet ?? hearing.placement.wet,
  }
  return {
    hearing: { ...hearing, placement, delay: thunder === undefined ? hearing.delay : 0 },
    source,
  }
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  parent: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = parent.appendChild(document.createElement(tag))
  if (text !== undefined) node.textContent = text
  return node
}
/** An element of lab.html. */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- the caller knows the element's type from lab.html
const byId = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T

/** Renders every voice and shot offline, prints the table on the page and returns its rows. */
const renderAll = async (): Promise<ReadonlyArray<Row>> => {
  const rows = await renderRows()
  const table = byId("renders")
  table.replaceChildren()
  const head = element("tr", element("thead", table))
  for (const name of ["sound", "params", "peak", "RMS dBFS", "centroid Hz", "NaN", "s", "flags"])
    element("th", head, name)
  const body = element("tbody", table)
  for (const row of rows) {
    const line = element("tr", body)
    for (const cell of [
      row.name,
      row.params,
      row.peak,
      row.rms,
      row.centroid,
      row.nan ? "NaN" : "",
      row.seconds,
      row.flags,
    ])
      element("td", line, String(cell))
    if (row.flags !== "") line.className = "flagged"
  }
  return rows
}

interface Live {
  readonly ctx: AudioContext
  readonly kit: Kit
  readonly mixer: Mixer
}
let live: Live | undefined

/** The live context the held voices play in, made on the first button press (autoplay policy). */
const wake = (): Live => {
  if (live !== undefined) return live
  const ctx = new AudioContext(),
    kit = makeKit(ctx)
  return (live = { ctx, kit, mixer: makeMixer(ctx) })
}
/** The one-shots play through the game's speaker, with its cap on how many sound at once; it starts on the first gesture. */
const speaker = makeSpeaker(window, VOICES, SHOTS)

/** A control per param of `defaults` in `box`; returns a reader of the current params. */
const controls = <F extends { readonly kind: string }>(
  box: HTMLElement,
  defaults: F,
): (() => F) => {
  const readers: Array<readonly [string, () => unknown]> = []
  for (const [name, value] of Object.entries(defaults)) {
    if (name === "kind") continue
    const label = element("label", box, `${name} `)
    if (typeof value === "boolean") {
      const input = Object.assign(element("input", label), { type: "checkbox", checked: value })
      readers.push([name, () => input.checked])
    } else if (typeof value === "string") {
      const select = element("select", label)
      for (const option of OPTIONS[`${defaults.kind}.${name}`] ?? OPTIONS[name] ?? [])
        select.add(new Option(option, option, false, option === value))
      readers.push([name, () => select.value])
    } else {
      const [min, max, step] = RANGES[`${defaults.kind}.${name}`] ?? RANGES[name] ?? UNIT_RANGE
      const input = Object.assign(element("input", label), {
        type: "range",
        min: String(min),
        max: String(max),
        step: String(step),
        value: String(value),
      })
      const output = element("output", label, String(value))
      input.addEventListener("input", () => (output.textContent = input.value))
      readers.push([name, () => Number(input.value)])
    }
  }
  return () => ({
    ...defaults,
    ...Object.fromEntries(readers.map(([name, read]) => [name, read()])),
  })
}

/** One panel per sound kind: its controls, a hold or play button, and the readout of how it is heard. */
const panels: Array<{
  readonly read: () => Sound
  readonly readout: HTMLElement
  readonly box: HTMLElement
}> = []
/** A held kind: its emitter, and its voice with the model or the train horn's tone it was built for (they fix its graph). */
interface Held {
  readonly read: () => Continuous
  readonly emitter: Emitter
  voice: Voice<Continuous>
  built: EngineModel | TrainTone | undefined
}
const holding = new Map<Continuous["kind"], Held>()

const builtFor = (sound: Continuous): Held["built"] =>
  "model" in sound ? sound.model : "tone" in sound ? sound.tone : undefined
/** A new voice for `sound` into `emitter`. */
const voiceIn = ({ ctx, kit }: Live, emitter: Emitter, sound: Continuous): Voice<Continuous> =>
  (VOICES[sound.kind] as VoiceFactory<Continuous>)({
    ctx,
    out: emitter.input,
    cents: emitter.cents,
    kit,
  })

/** A panel for the sound `soundOf` makes of the params on its controls (from `defaults`). */
const panel = <F extends { readonly kind: string }, S extends Sound>(
  parent: HTMLElement,
  defaults: F,
  soundOf: (form: F) => S,
  label: string,
  press: (read: () => S, button: HTMLButtonElement) => void,
): void => {
  const box = element("fieldset", parent)
  element("legend", box, defaults.kind)
  const form = controls(box, defaults),
    read = () => soundOf(form())
  const button = element("button", box, label)
  button.addEventListener("click", () => press(read, button))
  panels.push({ read, readout: element("output", box), box })
}

const where = (): Where => {
  const value = (id: string) => Number(byId<HTMLInputElement>(id).value)
  const cabin = byId<HTMLSelectElement>("cabin").value
  // The slider is logarithmic: 0.5 m … 2 km.
  return {
    r: 0.5 * 4000 ** (value("distance") / 1000),
    side: value("side"),
    cabin: cabin in CABIN ? CABIN[cabin as CabinModel] : undefined,
    place: byId<HTMLSelectElement>("place").value as PlaceName,
  }
}

const describe = (sound: Sound, at: Where): string => {
  const {
    hearing: { placement: uncapped, level, delay },
    source,
  } = heard(sound, at)
  const placement = capped(sound.kind, uncapped)
  const gain = placement.gain > 0 ? `gain ${gainToDb(placement.gain).toFixed(1)} dB` : "inaudible"
  return `${Math.round(source.db)} dB(A)${source.wet === undefined ? " @1 m" : " here"} → ${level.toFixed(0)} dB(A) · ${gain} · pan ${placement.pan.toFixed(2)} · lowpass ${Math.round(placement.cutoff)} Hz · send ${placement.wet.toFixed(2)}${delay > 0 ? ` · delay ${Math.round(delay * 1000)} ms` : ""}`
}

/** Plays the one-shot `read` gives where the listener is, once the speaker has its shots. */
const play = async (read: () => Sound): Promise<void> => {
  speaker.unlock()
  await speaker.ready()
  const at = where(),
    sound = read() as OneShot,
    { hearing } = heard(sound, at),
    { street, echoes } = PLACES[at.place]
  // Thunder is capped before its echoes (director/thunder.ts); every other shot is capped as it plays.
  const placement =
    sound.kind === "thunder" ? capped(sound.kind, hearing.placement) : hearing.placement
  playOneShot(sound, { ...hearing, placement }, 0, {
    speaker,
    ears: EARS,
    street,
    ambient: AMBIENT_DB,
    echoes,
  })
}

/** The gun whose burst is held, fired at its rate until released: when its next round is due, speaker time. */
let burst: { readonly read: () => Sound; next: number } | undefined
/** The gunshot panel's second button: holds a burst. */
const burstButton = (): void => {
  const { box, read } = panels.find((p) => p.read().kind === "gunshot")!
  const button = element("button", box, "Hold burst")
  button.addEventListener("click", () => {
    speaker.unlock()
    burst = burst === undefined ? { read, next: 0 } : undefined
    button.textContent = burst === undefined ? "Hold burst" : "Release"
  })
}
/** Fires the held burst's rounds as they come due. */
const fire = (): void => {
  if (burst === undefined) return
  const sound = burst.read()
  if (sound.kind !== "gunshot" || speaker.now() < burst.next) return
  // From now after a stall or at the start, not a volley of what was missed.
  burst.next = Math.max(burst.next, speaker.now() - 0.05) + 60 / RATES[sound.gun]
  void play(() => sound)
}

const build = (): void => {
  const cabin = byId<HTMLSelectElement>("cabin")
  for (const model of [...VEHICLE_MODELS, ...TRAIN_MODELS]) cabin.add(new Option(model, model))
  for (const defaults of Object.values(HELD)) {
    panel(
      byId("held"),
      defaults as HeldForm,
      (form) => voiceOf(form, performance.now() / 1000),
      "Hold",
      (read, button) => {
        const audio = wake(),
          now = audio.ctx.currentTime,
          held = holding.get(defaults.kind)
        if (held !== undefined) {
          held.voice.stop(now)
          held.emitter.release(now)
          holding.delete(defaults.kind)
          button.textContent = "Hold"
          return
        }
        // Silent at first: the next frame's placement fades it in.
        const sound = read(),
          emitter = makeEmitter(audio.ctx, audio.mixer, {
            ...capped(sound.kind, heard(sound, where()).hearing.placement),
            gain: 0,
          })
        holding.set(defaults.kind, {
          read,
          emitter,
          voice: voiceIn(audio, emitter, sound),
          built: builtFor(sound),
        })
        button.textContent = "Release"
      },
    )
  }
  for (const defaults of Object.values(PLAYED)) {
    panel(byId("played"), defaults as Form, soundOf, "Play", (read) => void play(read))
  }
  burstButton()
  const render = byId<HTMLButtonElement>("render")
  render.addEventListener("click", () => {
    render.disabled = true
    void renderAll().finally(() => (render.disabled = false))
  })
}

/** Every frame: the readouts, the held voices' params and placements, the meter. */
const frame = (): void => {
  // First, so a synth that throws costs one frame, not the loop.
  requestAnimationFrame(frame)
  const at = where()
  byId("distance-shown").textContent = `${at.r < 10 ? at.r.toFixed(1) : Math.round(at.r)} m`
  for (const { read, readout } of panels) readout.textContent = describe(read(), at)
  const { bore } = PLACES[at.place]
  speaker.bore(bore)
  fire()
  if (live !== undefined) {
    const now = live.ctx.currentTime
    for (const held of holding.values()) {
      const sound = held.read()
      if (builtFor(sound) !== held.built) {
        held.voice.stop(now)
        held.voice = voiceIn(live, held.emitter, sound)
        held.built = builtFor(sound)
      }
      held.emitter.place(capped(sound.kind, heard(sound, at).hearing.placement), now)
      held.voice.update(sound, now)
    }
    live.mixer.bore(bore, now)
  }
  // The louder of the held voices' mix and the speaker's.
  const level = Math.max(live?.mixer.level() ?? SILENCE_DB, speaker.level())
  if (live !== undefined || speaker.context() !== undefined) {
    byId<HTMLMeterElement>("meter").value = level
    byId("meter-shown").textContent = `${level.toFixed(1)} dBFS`
  }
}

build()
frame()
Object.assign(window, { lab: { renderAll } })
