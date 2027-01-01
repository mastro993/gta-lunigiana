/**
 * The recipes of the public buildings and the shops: town halls in ochre plaster with a balcony and
 * the flag, schools and offices of glass and concrete, the Carabinieri's stations, the railway's.
 *
 * @module render/buildings/public
 */
import { CODE, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { NEW_TILES, OLD_TILES, plaster, type Recipe, SHUTTERS } from "./materials.ts"

const glass = made(CODE.pane, PALETTE.windowGlass)

/** The recipes of the public family and of commerce. */
export const PUBLIC = {
  "town-hall": {
    roof: { forms: ["hip"], pitch: 0.4, eaves: 0.7, covers: OLD_TILES },
    walls: plaster(PALETTE.plasterOchre, PALETTE.plasterCream),
    shutters: [PALETTE.shutterGreen],
    details: { arched: 1, cornice: true, portico: 1, balcony: true, flag: true },
  },
  school: {
    roof: {},
    walls: plaster(PALETTE.concreteLight, PALETTE.plasterWhite),
    door: glass,
    details: {
      board: { hex: PALETTE.marbleWhite, stripe: PALETTE.posteBlue },
      canopy: { half: 3, out: 2.6 },
    },
  },
  hospital: {
    roof: {},
    walls: plaster(PALETTE.plasterWhite, PALETTE.concreteLight, PALETTE.plasterBeige),
    door: glass,
    details: {
      board: { hex: PALETTE.marbleWhite, stripe: PALETTE.signalRed },
      canopy: { half: 3.5, out: 2.6 },
    },
  },
  police: {
    roof: { forms: ["hip"], pitch: 0.35, eaves: 0.6, covers: NEW_TILES },
    walls: plaster(PALETTE.plasterSand),
    shutters: [PALETTE.rollerShutter],
    door: glass,
    details: {
      board: { hex: PALETTE.carabinieriBlue, stripe: PALETTE.marbleWhite },
      canopy: { half: 1.4, out: 1.4 },
      flag: true,
    },
  },
  civic: {
    roof: { forms: ["hip", "flat"], pitch: 0.35, eaves: 0.5, covers: OLD_TILES },
    walls: plaster(PALETTE.plasterSand, PALETTE.plasterCream, PALETTE.concreteLight),
    door: glass,
  },
  station: {
    roof: { forms: ["hip"], pitch: 0.35, eaves: 0.7, covers: OLD_TILES },
    walls: plaster(PALETTE.plasterOchre),
    shutters: SHUTTERS,
    details: {
      cornice: true,
      board: { hex: PALETTE.rfiBlue, stripe: PALETTE.marbleWhite },
    },
  },
  commercial: {
    roof: {},
    walls: plaster(PALETTE.concreteLight, PALETTE.concrete, PALETTE.plasterWhite),
    door: glass,
  },
} as const satisfies Record<string, Recipe>
