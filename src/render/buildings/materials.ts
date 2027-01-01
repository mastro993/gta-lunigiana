/**
 * What the recipes are made of: the shape of one, and the palettes the families share, so a street
 * stays coherent. Wall and shutter colours are design values from photos; the roofs' are measured
 * (`render/palette`).
 *
 * @module render/buildings/materials
 */
import { CODE, type Code, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import type { Roof, RoofForm, RoofStyle } from "./roofs.ts"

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

/** A sign's board: its colour and that of the stripe across it (`signs.ts`). */
export interface Board {
  readonly hex: number
  readonly stripe: number
}

/** How a house hangs its balconies (`balconies.ts`). */
export interface Balconies {
  /** The windows one spans: all of its wall's where that has fewer. */
  readonly span: number
  /** The windows left between two along a wall; none where one hangs alone, over the door. */
  readonly gap?: number
  /** Whether the back has them too. */
  readonly back?: true
  /** Their railing's colour. */
  readonly rail: number
}

/** What a type's buildings carry beyond walls, openings and a roof (`details.ts`). */
interface Details {
  /** How many chimneys stand by the ridge: none on a flat roof or an annex. */
  readonly chimneys?: Choice
  /** Share of the buildings whose door has a round head. */
  readonly arched?: number
  /** Share of the buildings with stone stairs up the outside to the first floor, where a wall has room (`stairs.ts`). */
  readonly stairs?: number
  /** A course of stone under the eaves. */
  readonly corbels?: true
  /** A church's front, with a rose window of this radius at most, m (`church-front.ts`). */
  readonly rose?: number
  /** A belfry of arches under the eaves, on a building with no battlements (`towers.ts`). */
  readonly belfry?: true
  /** Merlons round a flat roof (`towers.ts`). */
  readonly battlements?: true
  /** Wood stacked against a wall. */
  readonly woodpile?: true
  /** A pale cornice under the eaves and a string course over the ground storey (`courses.ts`). */
  readonly cornice?: true
  /** Share of the buildings with a portico along the front, where no shop takes it (`frontage.ts`). */
  readonly portico?: number
  /** Share of the buildings with a loggia of arches at an end of the front's top storey, over another and with no shop on the front (`frontage.ts`). */
  readonly loggia?: number
  /** Whether a building tall enough stands open on its front, on brick piers, with no other opening (`open-front.ts`). */
  readonly openFront?: true
  /** Pale strips and panes on the slopes of its roof (`glass.ts`). */
  readonly skylights?: true
  /** Bars between its panes of glass, over its walls and its roof (`glass.ts`). */
  readonly bars?: true
  /** Hoops round its walls (`courses.ts`). */
  readonly hoops?: true
  /** The board over its door: a public use's own, which a tenant's sign does not take. */
  readonly board?: Board
  /** A slab over each of its doors, this far each way from its middle and this far out, m, on posts where it is deep, of concrete where it names no colour (`over-door.ts`). */
  readonly canopy?: { readonly half: number; readonly out: number; readonly hex?: number }
  /** A balcony on the first floor over the door (`over-door.ts`). */
  readonly balcony?: true
  /** The Italian flag over the door (`over-door.ts`). */
  readonly flag?: true
  /** The balconies of its upper storeys, or none (`balconies.ts`). */
  readonly balconies?: Choice<Balconies | undefined>
  /** Share of the buildings with roller shutters in place of its rhythm's. */
  readonly rollers?: number
  /** Share of the buildings with a garage door on the front, where no shop takes it (`frontage.ts`). */
  readonly garage?: number
  /** Share of the flat roofs that are terraces (`terrace.ts`). */
  readonly terrace?: number
  /** A beach club's veranda and cabins (`beach-club.ts`). */
  readonly club?: true
}

/** How a type is drawn (GLOSSARY: Recipe); where its openings stand is `RHYTHMS`' (`facades.ts`). */
export interface Recipe {
  readonly roof: Roofing
  readonly walls: Choice
  /** Its shutters, where its windows have them, in place of WOOD. */
  readonly shutters?: Choice
  /** Its door, in place of wood. */
  readonly door?: number
  readonly details?: Details
}

/** How one building is drawn: its recipe with what its id draws from it (`lookOf`). */
export interface Look {
  /** Render y of its eaves. */
  readonly eave: number
  readonly roof: Roof
  readonly roofHex: number
  readonly wallHex: number
  readonly shutterHex: number
  readonly doorHex: number
  readonly details: Details
  readonly chimneys: number
  readonly arched: boolean
  readonly stairs: boolean
  readonly belfry: boolean
  readonly portico: boolean
  readonly balconies: Balconies | undefined
  readonly rollers: boolean
  readonly garage: boolean
  readonly terrace: boolean
  readonly loggia: boolean
}

/** Colours of `code`, for a recipe to choose from. */
const madeOf =
  (code: Code) =>
  (...hexes: Choice): Choice =>
    hexes.map((hex) => made(code, hex)) as unknown as Choice
/** Walls of plaster, render or concrete. */
export const plaster = madeOf(CODE.plaster)
/** Walls of bare stone. */
export const stone = madeOf(CODE.stone)
/** Roofs of clay tiles. */
export const clay = madeOf(CODE.clay)

/** `hex` with each channel scaled by `by`. */
const shaded = (hex: number, by: number): number =>
  [16, 8, 0].reduce((sum, shift) => sum | (Math.round(((hex >> shift) & 0xff) * by) << shift), 0)

/** How light each house's stone is beside its kind's: no two quarries, nor two centuries of soot, are alike. */
const SHADES = [0.88, 1, 1.1] as const
/** Bare rubble stone: grey, brown and warm sandstone, each darker, as it is, and lighter. */
export const STONE = stone(
  ...(SHADES.flatMap((by) => [
    shaded(PALETTE.stoneGrey, by),
    shaded(PALETTE.stoneBrown, by),
    shaded(PALETTE.stoneWarm, by),
  ]) as unknown as Choice),
)
/** Old tiles: the villages' own, and a quarter of them dark with moss. */
export const OLD_TILES = clay(PALETTE.roofTile, PALETTE.roofTile, PALETTE.roofTile, PALETTE.tileOld)
/** The modern homes' tiles: bright new ones, and duller. */
export const NEW_TILES = clay(PALETTE.tileNew, PALETTE.tileNew, PALETTE.tileWorn, PALETTE.roofTile)
/** Piagne, the grey sandstone slabs of the upper valley's roofs. */
export const SLABS = madeOf(CODE.slab)(PALETTE.slab, PALETTE.slabLight)
/** Flat roofs: gravel, and tar. */
export const FLAT: Choice = [
  made(CODE.gravel, PALETTE.roofGravel),
  made(CODE.gravel, PALETTE.roofGravel),
  made(CODE.asphalt, PALETTE.roofTar),
]
/** Terraces on flat roofs: paved in pale stone or tiles of fired clay faded by the sun. */
export const PAVED = madeOf(CODE.paving)(PALETTE.limestone, PALETTE.plasterSand, PALETTE.stoneLight)
/** Bare wood: a door's, and the shutters' of a type that names none. */
export const WOOD: Choice = [PALETTE.woodBrown]
/** Shutters painted green or brown. */
export const SHUTTERS: Choice = [PALETTE.shutterGreen, PALETTE.shutterGreen, PALETTE.woodBrown]
