/**
 * The recipes of the villas, the villette and the blocks of flats, and of the coast's beach clubs:
 * pastel plaster under new tiles, balconies, roller shutters, terraces and garages; and by the sea
 * white villas with terraces.
 *
 * @module render/buildings/homes
 */
import { CODE, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { type Balconies, clay, NEW_TILES, plaster, type Recipe, SHUTTERS } from "./materials.ts"

/** The villette's plasters. */
const PASTELS = plaster(
  PALETTE.plasterCream,
  PALETTE.plasterPeach,
  PALETTE.plasterYellow,
  PALETTE.plasterRose,
  PALETTE.plasterWhite,
)

const iron = PALETTE.railingIron,
  white = PALETTE.plasterWhite,
  concrete = PALETTE.concreteLight
/** One balcony over the door. */
const single = (rail: number): Balconies => ({ span: 1, rail })
/** One wide balcony along the middle of the front. */
const wide = (rail: number): Balconies => ({ span: 3, rail })
/** A block's, a pair of windows each or all along the wall, front and back. */
const pairs = (rail: number): Balconies => ({ span: 2, gap: 1, back: true, rail })
const bands = (rail: number): Balconies => ({ span: Number.POSITIVE_INFINITY, back: true, rail })

/** The recipes of the villa, the modern homes and the beach club. */
export const HOMES = {
  villa: {
    roof: { forms: ["hip"], pitch: 0.35, eaves: 0.8, covers: NEW_TILES },
    walls: plaster(
      PALETTE.plasterSalmon,
      PALETTE.plasterWhite,
      PALETTE.plasterOchre,
      PALETTE.plasterCream,
    ),
    shutters: SHUTTERS,
    details: {
      chimneys: [1, 2],
      balconies: [single(PALETTE.limestone), wide(PALETTE.limestone), undefined],
      terrace: 0.5,
    },
  },
  villetta: {
    roof: { forms: ["hip", "hip", "gable"], pitch: 0.4, eaves: 0.6, covers: NEW_TILES },
    walls: PASTELS,
    shutters: [PALETTE.shutterGreen, PALETTE.woodBrown, PALETTE.shutterBrown],
    details: {
      chimneys: [1, 1, 0],
      balconies: [single(iron), { ...single(iron), back: true }, wide(white), undefined],
      rollers: 0.3,
      garage: 0.3,
      terrace: 0.6,
    },
  },
  "row-house": {
    roof: { forms: ["gable"], pitch: 0.38, eaves: 0.45, covers: NEW_TILES },
    walls: PASTELS,
    shutters: [PALETTE.shutterGreen, PALETTE.shutterBrown],
    details: {
      chimneys: [1, 0],
      balconies: [
        { ...single(iron), back: true },
        { ...single(white), back: true },
        single(iron),
        undefined,
      ],
      rollers: 0.4,
      garage: 0.6,
      terrace: 0.4,
    },
  },
  palazzina: {
    roof: {
      forms: ["hip", "hip", "gable", "flat"],
      pitch: 0.35,
      eaves: 0.6,
      covers: clay(PALETTE.tileWorn, PALETTE.tileWorn, PALETTE.roofTile, PALETTE.tileNew),
    },
    walls: plaster(
      PALETTE.plasterBeige,
      PALETTE.plasterApricot,
      PALETTE.plasterWhite,
      PALETTE.plasterYellow,
    ),
    shutters: [PALETTE.rollerShutter],
    details: {
      balconies: [pairs(iron), pairs(white), { ...single(iron), back: true }, bands(iron)],
      garage: 0.4,
      terrace: 0.4,
    },
  },
  condominio: {
    roof: {
      forms: ["hip", "hip", "flat"],
      pitch: 0.3,
      eaves: 0.5,
      covers: clay(PALETTE.tileWorn, PALETTE.tileWorn, PALETTE.roofTile),
    },
    walls: plaster(
      PALETTE.plasterBeige,
      PALETTE.plasterApricot,
      PALETTE.plasterGrey,
      PALETTE.plasterWhite,
    ),
    shutters: [PALETTE.rollerShutter],
    details: {
      balconies: [pairs(iron), pairs(iron), pairs(concrete), bands(white)],
      terrace: 0.3,
    },
  },
  "beach-club": {
    roof: {
      forms: ["flat", "shed"],
      pitch: 0.12,
      eaves: 0.4,
      covers: plaster(PALETTE.plasterWhite),
    },
    walls: plaster(PALETTE.plasterWhite, PALETTE.plasterCream, PALETTE.plasterRose),
    door: made(CODE.pane, PALETTE.windowGlass),
    details: { club: true },
  },
} as const satisfies Record<string, Recipe>

/** What the villas and the villette of the coast share: white walls, sea-blue or green shutters, wide balconies, and terraces wherever the roof is flat. */
const COAST = {
  walls: plaster(
    PALETTE.plasterWhite,
    PALETTE.plasterCream,
    PALETTE.marbleWhite,
    PALETTE.plasterRose,
    PALETTE.plasterYellow,
  ),
  shutters: [PALETTE.awningBlue, PALETTE.shutterGreen],
  details: {
    chimneys: [0, 1],
    balconies: [wide(white), wide(iron), single(white)],
    rollers: 0.3,
    garage: 0.3,
    terrace: 1,
  },
} as const

/** The recipes the types that change their look there take by the sea (`seaside.ts`). */
export const SEASIDE = {
  villa: {
    ...COAST,
    roof: { forms: ["flat", "hip"], pitch: 0.35, eaves: 0.8, covers: NEW_TILES },
  },
  villetta: {
    ...COAST,
    roof: { forms: ["flat", "hip", "hip", "gable"], pitch: 0.35, eaves: 0.6, covers: NEW_TILES },
  },
} as const satisfies Record<string, Recipe>
