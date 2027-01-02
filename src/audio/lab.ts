import { GUNS } from "../sim/guns.ts"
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
import { TRAIN_MODELS } from "../sim/rail/models.ts"
import { VEHICLE_MODELS } from "../sim/vehicles.ts"
import { AMBIENT_DB, CABIN, gainToDb } from "./acoustics.ts"
import { capped, playOneShot } from "./director/one-shot.ts"
import { makeBurst } from "./lab-burst.ts"
import {
  drawn,
  type Form,
  HELD,
  type HeldForm,
  OPTIONS,
  type PlaceName,
  PLACES,
  PLAYED,
  RANGES,
  soundOf,
  UNIT_RANGE,
  voiceOf,
} from "./lab-forms.ts"
import { EARS, heard, type Where } from "./lab-heard.ts"
import { type Row, SHOTS, type Sound } from "./lab-render.ts"
import { renderRows } from "./lab-rows.ts"
import { makeSpeaker } from "./speaker.ts"
import { VOICES } from "./synth/tables.ts"
import type { CabinModel, Continuous, OneShot } from "./types.ts"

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

/**
 * Every sound plays through the game's speaker: one mix and one limiter, its cap on how many one-shots sound at once. It starts on
 * the first gesture.
 */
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
/** The held kinds, by what their panel reads now. */
const holding = new Map<Continuous["kind"], () => Continuous>()

/** The voice's key: a new one for another model or train horn tone, which fix its graph. */
const keyOf = (sound: Continuous): string =>
  `${sound.kind}:${"model" in sound ? sound.model : "tone" in sound ? sound.tone : ""}`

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
    sound = drawn(read() as OneShot),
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

const burst = makeBurst(speaker)
/** The gunshot panel's second button: holds a burst of its gun, fired at its rate until released. */
const burstButton = (): void => {
  const { box, read } = panels.find((p) => p.read().kind === "gunshot")!
  const button = element("button", box, "Hold burst")
  button.addEventListener("click", () => {
    speaker.unlock()
    if (burst.held()) burst.release()
    else
      burst.hold(() => {
        const sound = read() as Extract<OneShot, { readonly kind: "gunshot" }>
        void play(() => sound)
        return 60 / GUNS[sound.gun].rate
      })
    button.textContent = burst.held() ? "Release" : "Hold burst"
  })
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
        speaker.unlock()
        // The next frame holds it, silent at first, or drops it, and the speaker fades it out.
        if (holding.delete(defaults.kind)) button.textContent = "Hold"
        else {
          holding.set(defaults.kind, read)
          button.textContent = "Release"
        }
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
  speaker.bore(PLACES[at.place].bore)
  burst.tick()
  for (const read of holding.values()) {
    const sound = read()
    speaker.hold(keyOf(sound), sound, capped(sound.kind, heard(sound, at).hearing.placement))
  }
  speaker.flush()
  if (speaker.context() !== undefined) {
    const level = speaker.level()
    byId<HTMLMeterElement>("meter").value = level
    byId("meter-shown").textContent = `${level.toFixed(1)} dBFS`
  }
}

build()
frame()
Object.assign(window, { lab: { renderAll } })
