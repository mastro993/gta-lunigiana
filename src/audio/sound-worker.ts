/**
 * The sound worker: renders the one-shots that are new every time and can start a little late (talk,
 * animal calls, blasts) or are known seconds before they are due (thunder) with the synths' own
 * functions, off the page's main thread, and hands their samples over (`src/audio/sound-renderer.ts`
 * is the page's side). The renders are plain arithmetic on Float32Arrays: no Web Audio, which a
 * worker lacks.
 *
 * @module audio/sound-worker
 */
import { renderSpeech } from "./speech/render.ts"
import { type AnimalCall, renderAnimal } from "./synth/animals.ts"
import { renderExplosion } from "./synth/explosion.ts"
import { thunderSamples } from "./synth/thunder.ts"
import type { OneShot } from "./types.ts"

/** A one-shot the worker renders. */
export type WorkerSound = Extract<
  OneShot,
  { readonly kind: "talk" | "explosion" | "thunder" | AnimalCall["kind"] }
>

/** What the page posts: a sound to render at `rate` Hz (a thunder at its own rate) and a number the answer carries, or no sound, to get ready for that rate (`WARM_UP`). */
export interface SoundRequest {
  readonly id: number
  readonly rate: number
  readonly sound?: WorkerSound
}

/** What the worker answers: the samples, or none once it is ready and for a sound whose render threw (the page's own render then tells why). */
export interface SoundAnswer {
  readonly id: number
  readonly samples?: Float32Array<ArrayBuffer>
}

/** The parts of the worker's global scope it uses (the project's TypeScript has no `webworker` library). */
interface SoundWorkerScope {
  onmessage: ((event: { readonly data: SoundRequest }) => void) | null
  postMessage(answer: SoundAnswer, transfer?: ReadonlyArray<ArrayBuffer>): void
}
const worker = globalThis as unknown as SoundWorkerScope

const render = (sound: WorkerSound, rate: number): Float32Array<ArrayBuffer> => {
  switch (sound.kind) {
    case "talk":
      return renderSpeech(sound, false, rate, Math.random)
    case "explosion":
      return renderExplosion(sound, rate, Math.random)
    case "thunder":
      return thunderSamples(sound)
    case "moo":
    case "grunt":
    case "squeal":
    case "yelp":
    case "meow":
    case "hiss":
      return renderAnimal(sound, rate, Math.random)
  }
}

/**
 * Rendered twice before the worker is ready, with nobody waiting: a render's first run, not compiled yet, takes two to five times
 * as long as its later ones (in Node on a busy machine, a blast 46 ms against 25, a line of talk 67 against 13): heard late.
 */
const WARM_UP: ReadonlyArray<WorkerSound> = [
  { kind: "explosion", surface: "asphalt" },
  {
    kind: "talk",
    speaker: { voice: 0.5, age: "adult", female: false },
    line: { text: "ciao", words: [["tʃ", "ˈa", "o"]], tune: "say" },
  },
  { kind: "meow", size: 1, yowl: false },
]

worker.onmessage = ({ data: { id, rate, sound } }) => {
  try {
    if (sound !== undefined) {
      const samples = render(sound, rate)
      worker.postMessage({ id, samples }, [samples.buffer])
      return
    }
    // They make the blast's noise loops too, once per rate.
    for (const warm of [...WARM_UP, ...WARM_UP]) render(warm, rate)
  } catch {
    // Answered below: the page renders the sound itself, and mutes its kind if that throws too.
  }
  // A worker's `postMessage` takes no target origin (the lint rule is for windows).
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  worker.postMessage({ id })
}
