/**
 * The page's side of the sound worker (`src/audio/sound-worker.ts`): starts it with the first
 * one-shot of any kind (a footstep, a bird: the game runs by then, and the first blast finds it
 * ready), and from when it is ready hands it the sounds it renders and gives back their samples.
 * The page renders every other kind itself, and also these: any sound until the worker is ready or
 * while it holds enough (`HOLDS`; a thunder has it alone), and for the rest of the visit once it
 * failed in any way a browser has (no workers, a script that does not load, a crash, no answer), when
 * the ones it still held come back without samples.
 *
 * @module audio/sound-renderer
 */
import type { SoundAnswer, SoundRequest, WorkerSound } from "./sound-worker.ts"
import type { OneShot } from "./types.ts"

/** The parts of a `Worker` the renderer uses. */
export interface SoundWorker {
  onmessage: ((event: MessageEvent<SoundAnswer>) => void) | null
  onmessageerror: ((event: MessageEvent) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  postMessage(request: SoundRequest): void
  terminate(): void
}

/** A sound's samples, or none when the page must render it itself. */
type Samples = SoundAnswer["samples"]

/**
 * The worker holds at most this many sounds; the page renders any more itself, beside it. The worker renders them one after
 * another: without a limit the last of many at once would wait for all the others, and start later than from the page.
 */
const HOLDS = 2
/**
 * The kinds the worker renders, dear and new every time, and how many of the `HOLDS` places each takes: a thunder all of them, since
 * its render is long and nobody waits for it yet, while a blast or a call behind it would start later for it.
 */
const TAKES = {
  talk: 1,
  explosion: 1,
  thunder: HOLDS,
  moo: 1,
  grunt: 1,
  squeal: 1,
  yelp: 1,
  meow: 1,
  hiss: 1,
} satisfies Record<WorkerSound["kind"], number>
const inWorker = (sound: OneShot): sound is WorkerSound => Object.hasOwn(TAKES, sound.kind)

/** The worker may go this long (ms) without an answer while it holds sounds: far more than its dearest render takes on a phone. */
const ANSWER = 1000
/** And then this long (ms): after a task that held the page that long, the answers it has not read yet come first. */
const UNREAD = 100

/** A sound renderer on the worker `make` starts: gives `sound`'s samples at `rate` Hz once they come (it never rejects; the same samples for the same object), or `undefined` when the page renders it at once. */
export const makeSoundRenderer = (make: () => SoundWorker) => {
  let worker: SoundWorker | undefined
  let state: "off" | "starting" | "ready" | "ended" = "off"
  let last = 0
  let late: ReturnType<typeof setTimeout> | undefined
  const waiting = new Map<
    number,
    { readonly takes: number; readonly done: (samples: Samples) => void }
  >()
  const taken = () => [...waiting.values()].reduce((sum, { takes }) => sum + takes, 0)
  // An echo plays its sound's own object again: from the samples to come, or from the page's render.
  const known = new WeakMap<WorkerSound, Promise<Samples> | undefined>()

  const end = (why: string) => {
    if (state === "ended") return
    state = "ended"
    console.warn(`sound worker: ${why}; the page renders the sounds itself`)
    clearTimeout(late)
    worker?.terminate()
    worker = undefined
    for (const { done } of waiting.values()) done(undefined)
    waiting.clear()
  }
  /** Starts the wait for the next answer anew, while a sound is waiting. */
  const watch = () => {
    clearTimeout(late)
    if (waiting.size === 0) return
    late = setTimeout(() => {
      late = setTimeout(() => end(`no answer in ${ANSWER} ms`), UNREAD)
    }, ANSWER)
  }
  const post = (request: SoundRequest) => {
    try {
      worker ??= started()
      // oxlint-disable-next-line unicorn/require-post-message-target-origin
      worker.postMessage(request)
    } catch (error) {
      end(error instanceof Error ? error.message : String(error))
    }
  }
  const started = (): SoundWorker => {
    const made = make()
    made.onmessage = ({ data: { id, samples } }) => {
      if (state === "starting") state = "ready"
      waiting.get(id)?.done(samples)
      waiting.delete(id)
      watch()
    }
    made.onmessageerror = () => end("an answer that could not be read")
    made.onerror = (event) => {
      // Handled here: it must not reach the page's own error handlers.
      event.preventDefault()
      end(event.message || "its script did not load")
    }
    return made
  }

  return (sound: OneShot, rate: number): Promise<Samples> | undefined => {
    if (state === "off") {
      state = "starting"
      post({ id: last++, rate })
    }
    if (!inWorker(sound)) return undefined
    if (known.has(sound)) return known.get(sound)
    if (state !== "ready" || taken() + TAKES[sound.kind] > HOLDS) {
      known.set(sound, undefined)
      return undefined
    }
    const made = new Promise<Samples>((done) => {
      waiting.set(last, { takes: TAKES[sound.kind], done })
      if (waiting.size === 1) watch()
      post({ id: last++, rate, sound })
    })
    known.set(sound, made)
    return made
  }
}
