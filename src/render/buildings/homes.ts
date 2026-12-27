/**
 * The recipes of the villas, the villette and the blocks of flats, and of the coast's beach clubs:
 * pastel plaster under new tiles.
 *
 * @module render/buildings/homes
 */
import { PALETTE } from "../palette.ts"
import { NEW_TILES, type Recipe, SHUTTERS } from "./materials.ts"

const wood = PALETTE.woodBrown
/** The villette's plasters. */
const PASTELS = [
  PALETTE.plasterCream,
  PALETTE.plasterPeach,
  PALETTE.plasterYellow,
  PALETTE.plasterRose,
  PALETTE.plasterWhite,
] as const

/** The recipes of the villa, the modern homes and the beach club. */
export const HOMES = {
  villa: {
    roof: { forms: ["hip"], pitch: 0.35, eaves: 0.8, covers: NEW_TILES },
    walls: [
      PALETTE.plasterSalmon,
      PALETTE.plasterWhite,
      PALETTE.plasterOchre,
      PALETTE.plasterCream,
    ],
    shutters: SHUTTERS,
    door: wood,
  },
  villetta: {
    roof: { forms: ["hip", "hip", "gable"], pitch: 0.4, eaves: 0.6, covers: NEW_TILES },
    walls: PASTELS,
    shutters: [PALETTE.shutterGreen, wood, PALETTE.shutterBrown],
    door: wood,
  },
  "row-house": {
    roof: { forms: ["gable"], pitch: 0.38, eaves: 0.45, covers: NEW_TILES },
    walls: PASTELS,
    shutters: [PALETTE.shutterGreen, PALETTE.shutterBrown],
    door: wood,
  },
  palazzina: {
    roof: {
      forms: ["hip", "hip", "gable", "flat"],
      pitch: 0.35,
      eaves: 0.6,
      covers: [PALETTE.tileWorn, PALETTE.tileWorn, PALETTE.roofTile, PALETTE.tileNew],
    },
    walls: [
      PALETTE.plasterBeige,
      PALETTE.plasterApricot,
      PALETTE.plasterWhite,
      PALETTE.plasterYellow,
    ],
    shutters: [PALETTE.rollerShutter],
    door: wood,
  },
  condominio: {
    roof: {
      forms: ["hip", "hip", "flat"],
      pitch: 0.3,
      eaves: 0.5,
      covers: [PALETTE.tileWorn, PALETTE.tileWorn, PALETTE.roofTile],
    },
    walls: [
      PALETTE.plasterBeige,
      PALETTE.plasterApricot,
      PALETTE.plasterGrey,
      PALETTE.plasterWhite,
    ],
    shutters: [PALETTE.rollerShutter],
    door: wood,
  },
  "beach-club": {
    roof: { forms: ["flat", "shed"], pitch: 0.12, eaves: 0.4, covers: [PALETTE.plasterWhite] },
    walls: [PALETTE.plasterWhite, PALETTE.plasterCream, PALETTE.plasterRose],
    shutters: [PALETTE.shutterGreen],
    door: PALETTE.windowGlass,
  },
} as const satisfies Record<string, Recipe>
