/**
 * The tile worker: decodes the tile files the page posts it (`src/tile-decoder.ts`) and posts each back
 * in parts (`src/tile-parts.ts`), so that the main thread never holds a whole decode. It keeps nothing
 * between two files.
 *
 * @module tile-worker
 */
import { split, type TileParts } from "./tile-parts.ts"

/** What the page posts: a gunzipped tile file, and a number the answer carries. */
export interface TileRequest {
  readonly id: number
  readonly file: Uint8Array
}

/** What the worker answers: the file's parts, or why it could not decode it. */
export type TileAnswer =
  | { readonly id: number; readonly parts: TileParts }
  | { readonly id: number; readonly error: string }

/** The parts of the worker's global scope it uses (the project's TypeScript has no `webworker` library). */
interface TileWorkerScope {
  onmessage: ((event: { readonly data: TileRequest }) => void) | null
  postMessage(answer: TileAnswer, transfer?: ReadonlyArray<ArrayBufferLike>): void
}
const worker = globalThis as unknown as TileWorkerScope

worker.onmessage = ({ data: { id, file } }) => {
  try {
    const { parts, transfer } = split(file)
    worker.postMessage({ id, parts }, transfer)
  } catch (error) {
    // A worker's `postMessage` takes no target origin (the lint rule is for windows).
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    worker.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
}
