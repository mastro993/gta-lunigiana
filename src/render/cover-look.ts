/**
 * What the ground of each land cover looks like: its colours, each with what it is made of
 * (`render/material-code`), a broadleaf wood's floor out of leaf, and every combination of them the
 * terrain draws as one small number (`PAINTS`), which a face hands the shader for the ground beside
 * it (`render/sky/border`). Imports no map, so the shader's table is made before the map exists.
 *
 * @module render/cover-look
 */
import type { Cover } from "../sim/map/raster.ts"
import { type Code, CODE, made } from "./material-code.ts"
import { PALETTE } from "./palette.ts"
import { FLOOR, type Floor } from "./sky/season.ts"

/** Base colour, variant colour (each with its material code) and the noise level under which a cell takes the variant (`stripes`: alternate columns; `terraces`: a terrace's bare strip). */
export interface CoverLook {
  readonly base: number
  readonly alt: number
  readonly share: number
  readonly stripes?: boolean
  /**
   * Terraces: their `rise`, m, and the bare `strip` along each edge, m across: a cell whose middle
   * lies within half a strip of a terrace's edge (a multiple of `rise` a.s.l.) takes the variant,
   * so the strips follow the contours, closer as the slope steepens, and flat ground shows none.
   */
  readonly terraces?: { readonly rise: number; readonly strip: number }
  /** A beach's wet sand: a cell whose middle lies under `below` m a.s.l. takes `hex`, whatever its patch. */
  readonly wet?: { readonly below: number; readonly hex: number }
  /** Paving: in the rain it gathers puddles and mirrors as the roads do (`litterOf`). */
  readonly paved?: true
}

/** A colour of ground made of each material. */
const of = (code: Code) => (hex: number) => made(code, hex)
const grass = of(CODE.grass),
  earth = of(CODE.earth),
  gravel = of(CODE.gravel),
  rock = of(CODE.rock),
  asphalt = of(CODE.asphalt),
  paving = of(CODE.paving)

/** How each cover is painted, its colours each with what the ground is made of there (`render/material-code`). */
export const COVER_LOOK = {
  meadow: { base: grass(PALETTE.grass), alt: grass(PALETTE.grassDry), share: 0.3 },
  forest: { base: grass(PALETTE.forestDark), alt: grass(PALETTE.forest), share: 0.35 },
  grassland: { base: grass(PALETTE.grassDry), alt: grass(PALETTE.grass), share: 0.35 },
  // A ski piste is the grass of the cut through the woods: it looks as the grassland does.
  piste: { base: grass(PALETTE.grassDry), alt: grass(PALETTE.grass), share: 0.35 },
  scrub: { base: grass(PALETTE.forestLight), alt: grass(PALETTE.grassDry), share: 0.4 },
  sparse: { base: grass(PALETTE.grassDry), alt: gravel(PALETTE.limestone), share: 0.45 },
  scree: { base: gravel(PALETTE.stoneLight), alt: gravel(PALETTE.limestone), share: 0.45 },
  rock: { base: rock(PALETTE.limestone), alt: rock(PALETTE.stoneLight), share: 0.35 },
  quarry: { base: gravel(PALETTE.marbleWhite), alt: gravel(PALETTE.limestone), share: 0.3 },
  residential: { base: grass(PALETTE.grass), alt: grass(PALETTE.grassDry), share: 0.3 },
  farmland: {
    base: grass(PALETTE.grassDry),
    alt: earth(PALETTE.dirtTrack),
    share: 0.5,
    stripes: true,
  },
  farmyard: { base: earth(PALETTE.dirtTrack), alt: grass(PALETTE.grassDry), share: 0.3 },
  vineyard: {
    base: grass(PALETTE.grass),
    alt: earth(PALETTE.dirtTrack),
    share: 0.5,
    stripes: true,
  },
  park: { base: grass(PALETTE.grass), alt: grass(PALETTE.forestLight), share: 0.25 },
  school: { base: grass(PALETTE.grass), alt: asphalt(PALETTE.asphaltWorn), share: 0.2 },
  cemetery: { base: gravel(PALETTE.plasterGrey), alt: gravel(PALETTE.stoneLight), share: 0.4 },
  pitch: { base: grass(PALETTE.grass), alt: grass(PALETTE.forestLight), share: 0.5, stripes: true },
  parking: {
    base: asphalt(PALETTE.asphaltWorn),
    alt: asphalt(PALETTE.asphalt),
    share: 0.2,
    paved: true,
  },
  industrial: {
    base: asphalt(PALETTE.asphaltWorn),
    alt: asphalt(PALETTE.stoneMid),
    share: 0.3,
    paved: true,
  },
  paved: {
    base: paving(PALETTE.asphaltWorn),
    alt: paving(PALETTE.stoneMid),
    share: 0.15,
    paved: true,
  },
  platform: {
    base: asphalt(PALETTE.asphaltWorn),
    alt: asphalt(PALETTE.asphaltWorn),
    share: 0,
    paved: true,
  },
  ruins: { base: gravel(PALETTE.stoneMid), alt: grass(PALETTE.forest), share: 0.4 },
  pebble: { base: gravel(PALETTE.limestone), alt: gravel(PALETTE.marbleWhite), share: 0.4 },
  river: { base: gravel(PALETTE.limestone), alt: gravel(PALETTE.marbleWhite), share: 0.4 },
  lake: { base: earth(PALETTE.dirtTrack), alt: earth(PALETTE.stoneMid), share: 0.4 },
  conifer: { base: grass(PALETTE.forestDark), alt: grass(PALETTE.conifer), share: 0.35 },
  mixed: { base: grass(PALETTE.forestDark), alt: grass(PALETTE.forest), share: 0.35 },
  // Terraces rise 2.3–3.3 m round Gragnola (their spacing on rt_ofc.5k23 over the map's slope); a
  // strip of 2.5 m bares a quarter of a grove on a 30% slope, its treads 10 m deep.
  olive: {
    base: grass(PALETTE.grassDry),
    alt: earth(PALETTE.dirtTrack),
    share: 0,
    terraces: { rise: 3, strip: 2.5 },
  },
  // The sea's cells are drawn under its water; a shore cell's part above the waterline is wet sand.
  sea: { base: earth(PALETTE.sandWet), alt: earth(PALETTE.sandWet), share: 0 },
  // Wet under 0.2 m a.s.l., the user's choice (2026-11-17), as the 2023 orthophoto shows the sand
  // wet only in a band about 6 m wide along the water: on the first coast build 3.3 % of the beaches' cells,
  // the 0.2 m contour a median 2.4 m from the coastline, where issue #13's 0.8 m wet 57.6 % of
  // them and put it 30 m in.
  sand: {
    base: earth(PALETTE.sand),
    alt: earth(PALETTE.sand),
    share: 0,
    wet: { below: 0.2, hex: earth(PALETTE.sandWet) },
  },
} as const satisfies Record<Cover, CoverLook>

/** A broadleaf wood's floor out of leaf (render/sky/season): its leaf litter, the evergreen undergrowth showing through; a mixed wood's half its conifers' shade. */
export const OUT_OF_LEAF = {
  forest: { base: FLOOR.litter, alt: FLOOR.undergrowth, share: 0.35 },
  mixed: { base: FLOOR.undergrowth, alt: FLOOR.litter, share: 0.5 },
} as const satisfies Partial<Record<Cover, CoverLook>>

/** One way a cell's ground is drawn: its colour with its material code, and its floor out of leaf or whether it is paved (`litterOf`). */
export interface Paint {
  readonly hex: number
  readonly floor: Floor
}

/** The floor each colour of a cell of `cover` has: a wood's each of its floor's two, a paved cover's paving, any other's its own. */
const floorsOf = (cover: Cover): ReadonlyArray<Floor> =>
  cover in OUT_OF_LEAF
    ? ["litter", "undergrowth"]
    : (COVER_LOOK[cover] as CoverLook).paved === true
      ? ["paved"]
      : ["stays"]

/** The floors in the order a paint's key and the shader's table number them (`render/sky/border`). */
export const FLOORS = [
  "stays",
  "paved",
  "litter",
  "undergrowth",
] as const satisfies ReadonlyArray<Floor>

const PAINT_AT = new Map<number, number>()
/** A paint as one key: its colour and code (32 bits at most) and its floor. */
const keyOf = (hex: number, floor: Floor): number => hex * FLOORS.length + FLOORS.indexOf(floor)

/** Every paint a cover can have, each once; a cell's is named by its place here plus 1, as 0 is no paint. */
export const PAINTS: ReadonlyArray<Paint> = (Object.keys(COVER_LOOK) as Array<Cover>).flatMap(
  (cover) => {
    const { base, alt, wet }: CoverLook = COVER_LOOK[cover]
    return [base, alt, ...(wet === undefined ? [] : [wet.hex])].flatMap((hex) =>
      floorsOf(cover).flatMap((floor) => {
        const key = keyOf(hex, floor)
        if (PAINT_AT.has(key)) return []
        PAINT_AT.set(key, PAINT_AT.size + 1)
        return [{ hex, floor }]
      }),
    )
  },
)

/** The number of the paint of colour `hex` and `floor`: its place in `PAINTS` plus 1. */
export const paintOf = (hex: number, floor: Floor): number => PAINT_AT.get(keyOf(hex, floor))!
