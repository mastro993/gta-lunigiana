/**
 * The recipes of the countryside and of industry: stone farmhouses and barns, chestnut dryers,
 * sheds and garages, concrete works under metal roofs, and what stands unfinished or in ruins.
 *
 * @module render/buildings/rural
 */
import { CODE, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { clay, NEW_TILES, OLD_TILES, plaster, type Recipe, STONE, stone } from "./materials.ts"

/** Sheet metal roofs. */
const SHEET = [made(CODE.sheet, PALETTE.metalRoof)] as const
const metal = { metal: true, pitch: 0.12, eaves: 0.3, covers: SHEET } as const

/** The recipes of the rural, industrial and minor buildings, the ruins and the building sites. */
export const RURAL = {
  farmhouse: {
    roof: { forms: ["gable", "gable", "hip"], pitch: 0.4, eaves: 0.5, covers: OLD_TILES },
    // Three in five show bare stone.
    walls: [
      ...STONE,
      ...plaster(
        PALETTE.plasterFaded,
        PALETTE.plasterFaded,
        PALETTE.plasterFaded,
        PALETTE.plasterOchre,
        PALETTE.plasterOchre,
        PALETTE.plasterOchre,
      ),
    ],
    shutters: [PALETTE.woodBrown, PALETTE.shutterGreen],
    details: { chimneys: [1, 1, 2, 0], stairs: 0.5, portico: 0.35, loggia: 0.35 },
  },
  barn: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.45, covers: OLD_TILES },
    walls: STONE,
    // A tall one holds hay behind an open front, a low one animals, shut.
    details: {
      openFront: true,
      canopy: { half: 2, out: 1.6, hex: made(CODE.clay, PALETTE.tileOld) },
    },
  },
  metato: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.3, covers: OLD_TILES, slabs: true },
    walls: stone(PALETTE.stoneSmoked),
    details: { woodpile: true },
  },
  industrial: {
    roof: { forms: ["gable"], ...metal },
    walls: plaster(PALETTE.concrete, PALETTE.concreteLight, PALETTE.plasterGrey),
    door: PALETTE.steelDoor,
    details: { skylights: true, canopy: { half: 2.8, out: 1.8, hex: SHEET[0] } },
  },
  silo: {
    roof: { forms: ["pyramid"], pitch: 0.4, eaves: 0, covers: SHEET },
    walls: [...SHEET, ...plaster(PALETTE.concreteLight)],
    details: { hoops: true },
  },
  substation: {
    roof: { forms: ["gable", "flat"], pitch: 0.35, eaves: 0.2, covers: clay(PALETTE.tileWorn) },
    walls: plaster(PALETTE.concreteLight, PALETTE.plasterSand),
    door: PALETTE.steelDoor,
  },
  greenhouse: {
    // Glass over any depth, never a flat floor.
    roof: {
      forms: ["gable"],
      metal: true,
      pitch: 0.3,
      eaves: 0,
      covers: [PALETTE.greenhouseGlass],
    },
    walls: [PALETTE.greenhouseGlass],
    door: PALETTE.steelDoor,
    details: { bars: true },
  },
  shed: {
    roof: { forms: ["shed", "shed", "gable"], pitch: 0.25, eaves: 0.25, covers: OLD_TILES },
    walls: [
      ...stone(PALETTE.stoneBrown, PALETTE.stoneGrey),
      ...plaster(PALETTE.plasterFaded, PALETTE.concrete),
    ],
  },
  garage: {
    roof: { forms: ["shed", "flat"], pitch: 0.15, eaves: 0.25, covers: NEW_TILES },
    walls: plaster(PALETTE.plasterCream, PALETTE.plasterWhite, PALETTE.concreteLight),
    door: PALETTE.garageDoor,
  },
  ruin: {
    roof: { floors: [made(CODE.gravel, PALETTE.stoneDark)], sunk: 1.5 },
    walls: stone(PALETTE.stoneMid, PALETTE.stoneBrown, PALETTE.stoneGrey),
  },
  construction: {
    roof: { floors: plaster(PALETTE.concrete) },
    walls: [...plaster(PALETTE.concrete), ...stone(PALETTE.tileWorn)],
    // A hole: no glass is in yet.
    door: made(CODE.inset, PALETTE.windowGlass),
  },
} as const satisfies Record<string, Recipe>
