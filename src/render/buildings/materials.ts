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

/** The roofs of a type: pitched ones, in a form its footprint takes (`roofOf`), or flat ones alone. */
type Roofing =
  | (RoofStyle & {
      readonly forms: Choice<RoofForm>
      /** What covers the pitched ones; a flat one takes FLAT. */
      readonly covers: Choice
      /** Whether the stone slabs of the upper valley cover a share of them (`slabShare`). */
      readonly slabs?: true
    })
  | {
      readonly forms?: undefined
      /** Their floors, in place of FLAT. */
      readonly floors?: Choice
      /** How far under the walls' top the floor lies, with no parapet over it, m: a roofless ruin's. */
      readonly sunk?: number
    }

/** How a type is drawn (GLOSSARY: Recipe); where its openings stand is `RHYTHMS`' (`facades.ts`). */
export interface Recipe {
  readonly roof: Roofing
  readonly walls: Choice
  /** Its shutters, where its windows have them, in place of WOOD. */
  readonly shutters?: Choice
  /** Its door, in place of wood. */
  readonly door?: number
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
/** Bare wood: a door's, and the shutters' of a type that names none. */
export const WOOD: Choice = [PALETTE.woodBrown]
/** Shutters painted green or brown. */
export const SHUTTERS: Choice = [PALETTE.shutterGreen, PALETTE.shutterGreen, PALETTE.woodBrown]
