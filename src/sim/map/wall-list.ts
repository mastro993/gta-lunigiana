/**
 * The walls as one list, whatever they stop: the build makes it (src/tools/walls.ts), a tile holds
 * its share of it, and a query takes those that stop its kind of body (`./walls.ts`). A house's wall
 * stops people and vehicles alike, so it lies in the list once, with a flag for each.
 *
 * @module map/wall-list
 */

/**
 * What a wall's byte says, a bit each: it stops people (`walk`), it stops vehicles (`drive`), it is
 * the water's edge (`shore`), people see over it (`low`: a garden wall), it is a fence, which they
 * see through, or a hedge.
 */
export const WALL = { walk: 1, drive: 2, shore: 4, low: 8, fence: 16, hedge: 32 } as const
/** One of the things a wall's byte says. */
export type WallFlag = keyof typeof WALL

/** Walls one after another: the i-th runs from (flat[4i], flat[4i + 1]) to (flat[4i + 2], flat[4i + 3]), m. */
export interface WallList {
  readonly flat: ArrayLike<number>
  /** Each wall's byte (`WALL`). */
  readonly flags: ArrayLike<number>
  /**
   * Each wall's level, m a.s.l. (a bridge's parapet's, a wall's under a deck or of a house or a
   * barrier over a bore), NaN for one that stands at every level.
   */
  readonly levels: ArrayLike<number>
}

/** The places in a list whose bytes are `flags` of the walls that say any of `mask`, ascending. */
export const wallsSaying = (flags: ArrayLike<number>, mask: number): Int32Array => {
  let n = 0
  for (let i = 0; i < flags.length; i++) if ((flags[i]! & mask) !== 0) n++
  const out = new Int32Array(n)
  n = 0
  for (let i = 0; i < flags.length; i++) if ((flags[i]! & mask) !== 0) out[n++] = i
  return out
}
