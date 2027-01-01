/**
 * The recipes of the borghi and the monuments: old houses of stone under faded tiles or slabs,
 * palazzi in lime plaster, churches, towers and castles, each with its details; and Romagna's old
 * houses, plastered under tiles.
 *
 * @module render/buildings/historic
 */
import { MAP } from "../../sim/map/index.ts"
import { CODE, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { OLD_TILES, plaster, type Recipe, SHUTTERS, STONE, stone } from "./materials.ts"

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
    // Three houses in four show bare stone.
    walls: [...STONE, ...plaster(PALETTE.plasterFaded, PALETTE.plasterOchre, PALETTE.plasterFaded)],
    shutters: [PALETTE.woodBrown, PALETTE.shutterGreen, PALETTE.shutterFaded],
    details: { chimneys: [1, 1, 1, 0], arched: 0.4, stairs: 0.3 },
  },
  "tower-house": {
    roof: { forms: ["hip", "gable"], pitch: 0.35, eaves: 0.3, covers: OLD_TILES, slabs: true },
    walls: STONE,
    details: { chimneys: [1], arched: 1, corbels: true },
  },
  palazzo: {
    roof: { forms: ["hip", "hip", "gable"], pitch: 0.35, eaves: 0.7, covers: OLD_TILES },
    walls: [
      ...plaster(
        PALETTE.plasterOchre,
        PALETTE.plasterCream,
        PALETTE.plasterFaded,
        PALETTE.plasterPink,
      ),
      ...stone(PALETTE.stoneLight),
    ],
    shutters: SHUTTERS,
    details: { chimneys: [2, 2, 1], arched: 1, cornice: true, portico: 0.2 },
  },
  church: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.35, covers: OLD_TILES, slabs: true },
    walls: [
      ...stone(PALETTE.stoneLight, PALETTE.stoneWarm),
      ...plaster(PALETTE.plasterCream),
      ...stone(PALETTE.stoneLight),
    ],
    details: { arched: 1, rose: 1.8 },
  },
  chapel: {
    roof: { forms: ["gable"], pitch: 0.4, eaves: 0.25, covers: OLD_TILES, slabs: true },
    walls: [...stone(PALETTE.stoneWarm), ...plaster(PALETTE.plasterCream, PALETTE.plasterWhite)],
    details: { arched: 1, rose: 0.6 },
  },
  "bell-tower": {
    roof: { forms: ["pyramid"], pitch: 0.4, eaves: 0.25, covers: OLD_TILES, slabs: true },
    walls: stone(PALETTE.stoneWarm, PALETTE.stoneLight),
    details: { arched: 1, belfry: true },
  },
  tower: {
    roof: { forms: ["pyramid", "flat"], pitch: 0.35, eaves: 0.25, covers: OLD_TILES, slabs: true },
    walls: stone(PALETTE.stoneWarm, PALETTE.stoneLight, PALETTE.stoneGrey),
    // A tiled tower holds bells, a flat one was built to defend.
    details: { arched: 1, belfry: true, battlements: true },
  },
  castle: {
    roof: { floors: [made(CODE.paving, PALETTE.stoneMid)] },
    walls: stone(PALETTE.stoneLight, PALETTE.stoneWarm),
    details: { arched: 1, battlements: true },
  },
} as const satisfies Record<string, Recipe>

/** Romagna's old plasters: ochres and yellows, reds faded to pink. */
const ROMAGNA_WALLS = plaster(
  PALETTE.plasterOchre,
  PALETTE.plasterFaded,
  PALETTE.plasterCream,
  PALETTE.plasterApricot,
  PALETTE.plasterPink,
  PALETTE.plasterSalmon,
)

/** Whether the map is Romagna's, whose clay plain gives its old houses brick and plaster, no stone and no slabs. */
const IN_ROMAGNA = MAP.name === "cesena"

/** The recipes of the old types that change their look on the map played: Romagna's, on Cesena's. */
export const LOCAL: Partial<Record<"borgo" | "tower-house", Recipe>> = IN_ROMAGNA
  ? {
      borgo: { ...HISTORIC.borgo, walls: ROMAGNA_WALLS },
      "tower-house": { ...HISTORIC["tower-house"], walls: ROMAGNA_WALLS },
    }
  : {}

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

/** The share of the old roofs at map point (x, y) that slabs cover: none in Romagna. */
export const slabShare = (x: number, y: number): number => {
  if (IN_ROMAGNA) return 0
  const up = SHARE.valley + (SHARE.head - SHARE.valley) * way(VALLEY, y)
  return y < VALLEY[0] ? up : up + (SHARE.zerasco - up) * way(ZERASCO, x)
}
