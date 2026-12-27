/**
 * What the recipes are made of: the shape of one, and the palettes the families share, so a street
 * stays coherent. Wall and shutter colours are design values from photos; the roofs' are measured
 * (`render/palette`).
 *
 * @module render/buildings/materials
 */
import { PALETTE } from "../palette.ts"
import type { RoofForm, RoofStyle } from "./roofs.ts"

/** Values a building takes one of by its id: one listed twice is taken twice as often. */
export type Choice<T = number> = readonly [T, ...ReadonlyArray<T>]

/** How a type is drawn (GLOSSARY: Recipe); where its openings stand is `RHYTHMS`' (`facades.ts`). */
export interface Recipe {
  readonly roof: RoofStyle & {
    readonly forms: Choice<RoofForm>
    /** The covers of a pitched roof. */
    readonly covers: Choice
    /** The floor of a flat one, in place of FLAT. */
    readonly floors?: Choice
    /** Whether the stone slabs of the upper valley cover a share of them (`slabShare`). */
    readonly slabs?: true
  }
  readonly walls: Choice
  readonly shutters: Choice
  readonly door: number
}

/** Bare rubble stone: grey, brown and warm sandstone. */
export const STONE: Choice = [PALETTE.stoneGrey, PALETTE.stoneBrown, PALETTE.stoneWarm]
/** Old tiles: the villages' own, and a quarter of them dark with moss. */
export const OLD_TILES: Choice = [
  PALETTE.roofTile,
  PALETTE.roofTile,
  PALETTE.roofTile,
  PALETTE.tileOld,
]
/** The modern homes' tiles: bright new ones, and duller. */
export const NEW_TILES: Choice = [
  PALETTE.tileNew,
  PALETTE.tileNew,
  PALETTE.tileWorn,
  PALETTE.roofTile,
]
/** Piagne, the grey sandstone slabs of the upper valley's roofs. */
export const SLABS: Choice = [PALETTE.slab, PALETTE.slabLight]
/** Flat roofs: gravel, and tar. */
export const FLAT: Choice = [PALETTE.roofGravel, PALETTE.roofGravel, PALETTE.roofTar]
/** Shutters painted green or brown. */
export const SHUTTERS: Choice = [PALETTE.shutterGreen, PALETTE.shutterGreen, PALETTE.woodBrown]
