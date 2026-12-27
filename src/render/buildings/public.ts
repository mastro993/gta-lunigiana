/**
 * The recipes of the public buildings and the shops: town halls in ochre plaster, schools and
 * offices of glass and concrete, the Carabinieri's stations, the railway's.
 *
 * @module render/buildings/public
 */
import { PALETTE } from "../palette.ts"
import { NEW_TILES, OLD_TILES, type Recipe, SHUTTERS } from "./materials.ts"

const wood = PALETTE.woodBrown,
  glass = PALETTE.windowGlass

/** The recipes of the public family and of commerce. */
export const PUBLIC = {
  "town-hall": {
    roof: { forms: ["hip"], pitch: 0.4, eaves: 0.7, covers: OLD_TILES },
    walls: [PALETTE.plasterOchre, PALETTE.plasterCream],
    shutters: [PALETTE.shutterGreen],
    door: wood,
  },
  school: {
    roof: { forms: ["flat"], pitch: 0.3, eaves: 0.5, covers: NEW_TILES },
    walls: [PALETTE.concreteLight, PALETTE.plasterWhite],
    shutters: [glass],
    door: glass,
  },
  hospital: {
    roof: { forms: ["flat"], pitch: 0.3, eaves: 0.5, covers: NEW_TILES },
    walls: [PALETTE.plasterWhite, PALETTE.concreteLight, PALETTE.plasterBeige],
    shutters: [glass],
    door: glass,
  },
  police: {
    roof: { forms: ["hip"], pitch: 0.35, eaves: 0.6, covers: NEW_TILES },
    walls: [PALETTE.plasterSand],
    shutters: [PALETTE.rollerShutter],
    door: glass,
  },
  civic: {
    roof: { forms: ["hip", "flat"], pitch: 0.35, eaves: 0.5, covers: OLD_TILES },
    walls: [PALETTE.plasterSand, PALETTE.plasterCream, PALETTE.concreteLight],
    shutters: [glass],
    door: glass,
  },
  station: {
    roof: { forms: ["hip"], pitch: 0.35, eaves: 0.7, covers: OLD_TILES },
    walls: [PALETTE.plasterOchre],
    shutters: SHUTTERS,
    door: wood,
  },
  commercial: {
    roof: { forms: ["flat"], pitch: 0.12, eaves: 0.3, covers: [PALETTE.metalRoof] },
    walls: [PALETTE.concreteLight, PALETTE.concrete, PALETTE.plasterWhite],
    shutters: [glass],
    door: glass,
  },
} as const satisfies Record<string, Recipe>
