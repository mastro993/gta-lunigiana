/**
 * The recipes of the borghi and the monuments: old houses of stone under faded tiles or slabs,
 * palazzi in lime plaster, churches, towers and castles.
 *
 * @module render/buildings/historic
 */
import { PALETTE } from "../palette.ts"
import { OLD_TILES, type Recipe, SHUTTERS, SLABS, STONE } from "./materials.ts"

const wood = PALETTE.woodBrown

/** The recipes of the historic homes but the villa, and of worship and the monuments. */
export const HISTORIC = {
  borgo: {
    roof: {
      forms: ["gable", "gable", "gable", "hip"],
      pitch: 0.4,
      eaves: 0.35,
      covers: OLD_TILES,
      slabs: true,
    },
    walls: [...STONE, ...STONE, PALETTE.plasterFaded, PALETTE.plasterOchre],
    shutters: [wood, PALETTE.shutterGreen, PALETTE.shutterFaded],
    door: wood,
  },
  "tower-house": {
    roof: { forms: ["hip", "gable"], pitch: 0.35, eaves: 0.3, covers: OLD_TILES, slabs: true },
    walls: STONE,
    shutters: [wood],
    door: wood,
  },
  palazzo: {
    roof: { forms: ["hip", "hip", "gable"], pitch: 0.35, eaves: 0.7, covers: OLD_TILES },
    walls: [
      PALETTE.plasterOchre,
      PALETTE.plasterCream,
      PALETTE.plasterFaded,
      PALETTE.plasterPink,
      PALETTE.stoneLight,
    ],
    shutters: SHUTTERS,
    door: wood,
  },
  church: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.35, covers: OLD_TILES, slabs: true },
    walls: [PALETTE.stoneLight, PALETTE.stoneWarm, PALETTE.plasterCream, PALETTE.stoneLight],
    shutters: [wood],
    door: wood,
  },
  chapel: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.25, covers: OLD_TILES, slabs: true },
    walls: [PALETTE.stoneWarm, PALETTE.plasterCream, PALETTE.plasterWhite],
    shutters: [wood],
    door: wood,
  },
  "bell-tower": {
    roof: { forms: ["pyramid"], pitch: 0.4, eaves: 0.25, covers: [PALETTE.roofTile, ...SLABS] },
    walls: [PALETTE.stoneWarm, PALETTE.stoneLight],
    shutters: [wood],
    door: wood,
  },
  tower: {
    roof: { forms: ["pyramid", "flat"], pitch: 0.35, eaves: 0.25, covers: OLD_TILES, slabs: true },
    walls: [PALETTE.stoneWarm, PALETTE.stoneLight, PALETTE.stoneGrey],
    shutters: [wood],
    door: wood,
  },
  castle: {
    roof: {
      forms: ["flat"],
      pitch: 0.35,
      eaves: 0.3,
      covers: OLD_TILES,
      floors: [PALETTE.stoneMid],
    },
    walls: [PALETTE.stoneLight, PALETTE.stoneWarm],
    shutters: [wood],
    door: wood,
  },
} as const satisfies Record<string, Recipe>

/**
 * The share of the old roofs slabs cover, as grey roofs counted against terracotta ones on Regione
 * Toscana's 2023 flight (rt_ofc.5k23, CC BY 4.0), over the borgo and tower houses of 22 squares of
 * 240 m: 47 of 582 (8%) up to 10 km north of Monzone, none of them at Vinca, 22 of 158 (14%) at
 * 14–16 km, 23 of 117 (20%) up the Magra at 24–30 km, and 61 of 90 (68%) in the Zerasco's hamlets,
 * west of it.
 */
const SHARE = { valley: 0.08, head: 0.2, zerasco: 0.68 } as const
/** Where the share starts to rise up the valley and where it is whole, m north of Monzone: Aulla and Pontremoli. */
const VALLEY = [6000, 24000] as const
/** The Zerasco lies this far west of Monzone, m, and north of the valley's mouth: its share comes on between the two. */
const ZERASCO = [-23000, -27000] as const

/** How far `at` lies from `from` to `to`, 0 to 1. */
const way = ([from, to]: readonly [number, number], at: number): number =>
  Math.min(1, Math.max(0, (at - from) / (to - from)))

/** The share of the old roofs at map point (x, y) that slabs cover. */
export const slabShare = (x: number, y: number): number => {
  const up = SHARE.valley + (SHARE.head - SHARE.valley) * way(VALLEY, y)
  return y < VALLEY[0] ? up : up + (SHARE.zerasco - up) * way(ZERASCO, x)
}
