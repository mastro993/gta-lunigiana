/**
 * Walls as segments, shared by `walls.test.ts` and `build-walls.test.ts`.
 *
 * @module tools/__tests__/wall-segments
 */

/** The walls' segments as [ax, ay, bx, by] tuples. */
export const segments = (flat: ArrayLike<number>) =>
  Array.from({ length: flat.length / 4 }, (_, k) =>
    Array.from({ length: 4 }, (_, i) => flat[4 * k + i]!),
  )
