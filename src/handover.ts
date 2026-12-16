/**
 * The start's one hand-over between `boot.ts` and `main.ts`: `main.ts` is imported while the tiles
 * round the start download, so that its modules evaluate in tasks of their own, and waits here
 * before it reads a tile or the plan of the chunks `boot.ts` makes. It imports nothing.
 *
 * @module handover
 */

let resolve: () => void = () => {}

/** Settles once `boot.ts` has handed over the tiles round the start and the plan of the chunks they hold. */
export const handedOver: Promise<void> = new Promise((done) => {
  resolve = done
})

/** Says the tiles and the plan are handed over: `main.ts` goes on. */
export const handOver = (): void => resolve()
