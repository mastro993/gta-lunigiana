/**
 * Material codes: what each face of the lit static meshes is made of, as one small number a vertex
 * (the `code` attribute), which surface detail draws its pattern from (`render/sky/detail`). A
 * colour says how a face looks, its code what it is, so two materials may share a colour and a
 * change to the palette moves no code.
 *
 * A builder gives the two together: the geometry sinks take a colour as `0xCCRRGGBB`, its code in
 * the top byte (`made`), so what hands a colour on hands its material on too. A bare palette colour
 * is code 0, `plain`.
 *
 * @module render/material-code
 */

/**
 * The materials, by code: `plain` draws no pattern (iron, painted wood, what moves, and edges too thin to show one, as
 * cornices, kerbs, wall caps and balcony slabs); from `glass` on, the windows', which `render/sky/windows` draws whatever
 * Surface detail says. Under 128, so a colour with its code stays a positive integer.
 */
export const CODE = {
  plain: 0,
  /** Coppi: rows of clay tiles down a roof's slope. */
  clay: 1,
  /** Piagne: the upper valley's roofs of stone slabs. */
  slab: 2,
  /** Sheet metal: a shed's roof, a silo. */
  sheet: 3,
  /** Bare stone in courses: houses, churches, castles, city walls, old bridges. */
  stone: 4,
  /** Plaster, render and concrete. */
  plaster: 5,
  asphalt: 6,
  /** Cobbles, flagstones and tiled floors. */
  paving: 7,
  /** Gravel, ballast, scree and a river's pebbles. */
  gravel: 8,
  /** Beaten earth and sand. */
  earth: 9,
  /** Meadows, lawns, crops and a wood's floor. */
  grass: 10,
  /** Bare rock. */
  rock: 11,
  /** The leaves of a crown or a hedge. */
  leaves: 12,
  /** Glass level with its face: a church's rose. */
  glass: 13,
  /** A window's or a glass door's pane, set in its wall. */
  pane: 14,
  /** A pane under a roller shutter let part-way down, whose foot hides the top of it. */
  shaded: 15,
  /** What else fills a window set in its wall: closed shutters, and the dark of an opening with no glass. */
  inset: 16,
} as const

/** A material code. */
export type Code = (typeof CODE)[keyof typeof CODE]

/** The sRGB colour of `hex` alone, without its code. */
export const bare = (hex: number): number => hex & 0xffffff

/** The sRGB colour `hex` of a face made of `code`, whatever it was made of before. */
export const made = (code: Code, hex: number): number => bare(hex) | (code << 24)

/** What a face coloured `hex` is made of. */
export const codeOf = (hex: number): number => hex >>> 24
