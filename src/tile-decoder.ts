/**
 * The page's side of the tile worker (`src/tile-worker.ts`): starts it with the first tile file it is
 * asked to decode, never before, and hands back each file's parts. The worker may fail in any way a
 * browser has (no workers, no module workers, a script that does not load, a crash, no answer): the
 * answer is then `undefined`, the caller still holds the file and decodes it itself, and after a
 * failure that is not the one file's the worker is ended and the page decodes every tile of the visit.
 *
 * @module tile-decoder
 */
import { provideDecoded } from "./sim/map/tiles.ts"
import { assembled, type TileParts } from "./tile-parts.ts"
import type { TileAnswer, TileRequest } from "./tile-worker.ts"

/** The parts of a `Worker` the decoder uses. */
export type TileWorker = Pick<
  Worker,
  "onmessage" | "onmessageerror" | "onerror" | "postMessage" | "terminate"
>

/**
 * How long (ms) the worker may take over a file, its own start and the files before it included: far
 * more than it needs (docs/architecture.md, "Tile streaming"). The game never stands still for it: the
 * page decodes a tile it waits for itself (`src/stream.ts`).
 */
const ANSWER = 5000

/** A tile decoder on the worker `make` starts: gives a gunzipped tile file's parts, or `undefined` when the page must decode it itself. It never rejects. */
export const makeTileDecoder = (make: () => TileWorker) => {
  let worker: TileWorker | undefined
  let ended = false
  let last = 0
  const waiting = new Map<number, (parts: TileParts | undefined) => void>()
  const end = (why: string) => {
    if (ended) return
    ended = true
    console.warn(`tile worker: ${why}; the page decodes the tiles itself`)
    worker?.terminate()
    worker = undefined
    for (const answer of waiting.values()) answer(undefined)
  }
  const started = (): TileWorker => {
    const made = make()
    made.onmessage = ({ data }: MessageEvent<TileAnswer>) => {
      if ("error" in data) console.warn(`tile worker: ${data.error}`)
      waiting.get(data.id)?.("parts" in data ? data.parts : undefined)
    }
    made.onmessageerror = () => end("an answer that could not be read")
    made.onerror = (event) => end(event.message || "its script did not load")
    return made
  }
  const posted = (file: Uint8Array): Promise<TileParts | undefined> =>
    new Promise((done) => {
      const id = last++
      const late = setTimeout(() => end(`no answer in ${ANSWER} ms`), ANSWER)
      waiting.set(id, (parts) => {
        clearTimeout(late)
        waiting.delete(id)
        done(parts)
      })
      try {
        worker ??= started()
        // A copy: the page keeps the file, to decode it itself should the worker fail or the game need it at once.
        // oxlint-disable-next-line unicorn/require-post-message-target-origin
        worker.postMessage({ id, file } satisfies TileRequest)
      } catch (error) {
        end(error instanceof Error ? error.message : String(error))
      }
    })
  return (file: Uint8Array): Promise<TileParts | undefined> =>
    ended ? Promise.resolve(undefined) : posted(file)
}

/** The tile stream's decoder (`TileStreamHost.decode`): the files go to the tile worker, and the page puts each tile together from its parts. */
export const decodeInWorker = () => {
  const decode = makeTileDecoder(
    () => new Worker(new URL("./tile-worker.ts", import.meta.url), { type: "module" }),
  )
  const putTogether = function* (parts: TileParts): Generator<void, void> {
    provideDecoded(yield* assembled(parts))
  }
  return async (file: Uint8Array): Promise<Generator<void, void> | undefined> => {
    const parts = await decode(file)
    return parts && putTogether(parts)
  }
}
