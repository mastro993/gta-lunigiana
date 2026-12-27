/**
 * The recipes of the countryside and of industry: stone farmhouses and barns, chestnut dryers,
 * sheds and garages, concrete works under metal roofs, and what stands unfinished or in ruins.
 *
 * @module render/buildings/rural
 */
import { PALETTE } from "../palette.ts"
import { NEW_TILES, OLD_TILES, type Recipe, SLABS, STONE } from "./materials.ts"

const wood = PALETTE.woodBrown,
  metal = { metal: true, pitch: 0.12, eaves: 0.3, covers: [PALETTE.metalRoof] } as const

/** The recipes of the rural, industrial and minor buildings, the ruins and the building sites. */
export const RURAL = {
  farmhouse: {
    roof: { forms: ["gable", "gable", "hip"], pitch: 0.4, eaves: 0.5, covers: OLD_TILES },
    walls: [...STONE, PALETTE.plasterFaded, PALETTE.plasterOchre],
    shutters: [wood, PALETTE.shutterGreen],
    door: wood,
  },
  barn: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.45, covers: OLD_TILES },
    walls: STONE,
    shutters: [wood],
    door: wood,
  },
  metato: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.3, covers: OLD_TILES, slabs: true },
    walls: [PALETTE.stoneSmoked],
    shutters: [wood],
    door: wood,
  },
  industrial: {
    roof: { forms: ["gable"], ...metal },
    walls: [PALETTE.concrete, PALETTE.concreteLight, PALETTE.plasterGrey],
    shutters: [PALETTE.steelDoor],
    door: PALETTE.steelDoor,
  },
  silo: {
    roof: { forms: ["pyramid"], pitch: 0.4, eaves: 0, covers: [PALETTE.metalRoof] },
    walls: [PALETTE.metalRoof, PALETTE.concreteLight],
    shutters: [PALETTE.steelDoor],
    door: PALETTE.steelDoor,
  },
  substation: {
    roof: { forms: ["gable", "flat"], pitch: 0.35, eaves: 0.2, covers: [PALETTE.tileWorn] },
    walls: [PALETTE.concreteLight, PALETTE.plasterSand],
    shutters: [PALETTE.steelDoor],
    door: PALETTE.steelDoor,
  },
  greenhouse: {
    roof: { forms: ["gable"], pitch: 0.3, eaves: 0, covers: [PALETTE.greenhouseGlass] },
    walls: [PALETTE.greenhouseGlass],
    shutters: [PALETTE.steelDoor],
    door: PALETTE.steelDoor,
  },
  shed: {
    roof: { forms: ["shed", "shed", "gable"], pitch: 0.25, eaves: 0.25, covers: OLD_TILES },
    walls: [PALETTE.stoneBrown, PALETTE.stoneGrey, PALETTE.plasterFaded, PALETTE.concrete],
    shutters: [wood],
    door: wood,
  },
  garage: {
    roof: { forms: ["shed", "flat"], pitch: 0.15, eaves: 0.25, covers: NEW_TILES },
    walls: [PALETTE.plasterCream, PALETTE.plasterWhite, PALETTE.concreteLight],
    shutters: [PALETTE.garageDoor],
    door: PALETTE.garageDoor,
  },
  ruin: {
    roof: {
      forms: ["flat"],
      pitch: 0.4,
      eaves: 0,
      covers: SLABS,
      floors: [PALETTE.stoneDark],
      sunk: 1.5,
    },
    walls: [PALETTE.stoneMid, PALETTE.stoneBrown, PALETTE.stoneGrey],
    shutters: [wood],
    door: wood,
  },
  construction: {
    roof: { forms: ["flat"], pitch: 0.3, eaves: 0, covers: NEW_TILES, floors: [PALETTE.concrete] },
    walls: [PALETTE.concrete, PALETTE.tileWorn],
    shutters: [PALETTE.windowGlass],
    door: PALETTE.windowGlass,
  },
} as const satisfies Record<string, Recipe>
