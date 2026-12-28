/**
 * The recipes of the countryside and of industry: stone farmhouses and barns, chestnut dryers,
 * sheds and garages, concrete works under metal roofs, and what stands unfinished or in ruins.
 *
 * @module render/buildings/rural
 */
import { PALETTE } from "../palette.ts"
import { NEW_TILES, OLD_TILES, type Recipe, STONE } from "./materials.ts"

const metal = { metal: true, pitch: 0.12, eaves: 0.3, covers: [PALETTE.metalRoof] } as const

/** The recipes of the rural, industrial and minor buildings, the ruins and the building sites. */
export const RURAL = {
  farmhouse: {
    roof: { forms: ["gable", "gable", "hip"], pitch: 0.4, eaves: 0.5, covers: OLD_TILES },
    // Three in five show bare stone.
    walls: [
      ...STONE,
      PALETTE.plasterFaded,
      PALETTE.plasterFaded,
      PALETTE.plasterFaded,
      PALETTE.plasterOchre,
      PALETTE.plasterOchre,
      PALETTE.plasterOchre,
    ],
    shutters: [PALETTE.woodBrown, PALETTE.shutterGreen],
  },
  barn: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.45, covers: OLD_TILES },
    walls: STONE,
  },
  metato: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.3, covers: OLD_TILES, slabs: true },
    walls: [PALETTE.stoneSmoked],
    details: { woodpile: true },
  },
  industrial: {
    roof: { forms: ["gable"], ...metal },
    walls: [PALETTE.concrete, PALETTE.concreteLight, PALETTE.plasterGrey],
    door: PALETTE.steelDoor,
  },
  silo: {
    roof: { forms: ["pyramid"], pitch: 0.4, eaves: 0, covers: [PALETTE.metalRoof] },
    walls: [PALETTE.metalRoof, PALETTE.concreteLight],
  },
  substation: {
    roof: { forms: ["gable", "flat"], pitch: 0.35, eaves: 0.2, covers: [PALETTE.tileWorn] },
    walls: [PALETTE.concreteLight, PALETTE.plasterSand],
    door: PALETTE.steelDoor,
  },
  greenhouse: {
    roof: { forms: ["gable"], pitch: 0.3, eaves: 0, covers: [PALETTE.greenhouseGlass] },
    walls: [PALETTE.greenhouseGlass],
    door: PALETTE.steelDoor,
  },
  shed: {
    roof: { forms: ["shed", "shed", "gable"], pitch: 0.25, eaves: 0.25, covers: OLD_TILES },
    walls: [PALETTE.stoneBrown, PALETTE.stoneGrey, PALETTE.plasterFaded, PALETTE.concrete],
  },
  garage: {
    roof: { forms: ["shed", "flat"], pitch: 0.15, eaves: 0.25, covers: NEW_TILES },
    walls: [PALETTE.plasterCream, PALETTE.plasterWhite, PALETTE.concreteLight],
    door: PALETTE.garageDoor,
  },
  ruin: {
    roof: { floors: [PALETTE.stoneDark], sunk: 1.5 },
    walls: [PALETTE.stoneMid, PALETTE.stoneBrown, PALETTE.stoneGrey],
  },
  construction: {
    roof: { floors: [PALETTE.concrete] },
    walls: [PALETTE.concrete, PALETTE.tileWorn],
    door: PALETTE.windowGlass,
  },
} as const satisfies Record<string, Recipe>
