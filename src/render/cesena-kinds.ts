/**
 * The kinds of the trees on Cesena's map, which no survey maps by species: each tree's drawn at the
 * shares of the ground it stands on (`cesenaKind`), and on a bank (`cesenaBankKind`) those of the
 * river beds' own woods. The shares are the region's forest inventory's (Regione Emilia-Romagna,
 * Inventario forestale regionale, risultati finali, 2006; facts only): each wood type's species by
 * stem volume in its coppices (Tab. 1.3.2, 1.4.2, 1.5.2 and 1.6.2; nine in ten of these woods in the
 * Cesena Apennines are coppice, Tab. 3.16.5), at the type's area in the province of Forlì-Cesena
 * (Tab. 2.7.3).
 *
 * @module render/cesena-kinds
 */
import type { Cover } from "../sim/map/cover.ts"
import { isWood, MIXED } from "../sim/map/kinds.ts"
import { drawnFrom, type Mix, type Shares, sharesOf } from "./forest-kinds.ts"
import type { TreeKind } from "./tree-species.ts"

/**
 * Each ground's shares, the field maple, flowering ash, cherry, hornbeam and the like as broadleaf:
 *
 * - `sunny` and `shady`: the hills' woods on faces turned south and north. The dry downy-oak woods
 *   (8,823 ha) stand on the sunny ones and the hop-hornbeam woods (8,847 ha) on the shady ones, as
 *   on the hills over Cesena (Natura 2000 site IT4080014); the mixed oak woods (17,127 ha) and the
 *   Turkey-oak ones (3,071 ha) on both alike.
 * - `bank`: the riparian woods (Tab. 1.8.1 and 1.8.2, averaged) less their alder, rare on the Savio
 *   below the mountains (Comune di Cesena's report on the protected landscape, 2025).
 * - `floor`: the level low ground (`FLOOR`), whose woods the region's land use of 2023 gives as
 *   44% willow and poplar, 27% oak and hornbeam, 17% timber plantations (walnut and the like), 6%
 *   poplar plantations, 4% lowland oak and ash and 2% robinia, by the map's trees in each.
 * - `coast`: the pinewoods by the sea, by basal area in three of Ravenna's and Ferrara's (Cantiani
 *   et al., Annali CRA-SEL 35, 2008, Tab. 1).
 * - `plantation`: the hills' conifers, mostly black pine (Tab. 1.7.1).
 * - `open`: the trees out of the woods, what the towns plant: the means of the censuses of public
 *   trees of Ravenna (Bilancio arboreo 2021–25: 19.3% pines, 10.4% poplars, 9.4% oaks) and Rimini
 *   (2010: 9.3% pines, 10% poplars), whose limes, planes, maples and ashes are the broadleaf.
 */
export const CESENA_MIXES = {
  sunny: {
    oak: 0.61,
    hornbeam: 0.16,
    broadleaf: 0.15,
    chestnut: 0.05,
    robinia: 0.02,
    poplar: 0.01,
  },
  shady: {
    hornbeam: 0.38,
    oak: 0.35,
    broadleaf: 0.18,
    chestnut: 0.06,
    robinia: 0.02,
    poplar: 0.01,
  },
  bank: { poplar: 0.36, broadleaf: 0.23, willow: 0.18, robinia: 0.14, oak: 0.06, hornbeam: 0.03 },
  floor: { broadleaf: 0.36, poplar: 0.22, oak: 0.18, willow: 0.08, robinia: 0.08, hornbeam: 0.08 },
  coast: { pine: 0.87, holm: 0.07, broadleaf: 0.04, oak: 0.02 },
  plantation: {
    conifer: 0.8,
    pine: 0.06,
    broadleaf: 0.05,
    robinia: 0.04,
    poplar: 0.03,
    oak: 0.02,
  },
  open: { pine: 0.14, poplar: 0.1, oak: 0.09, broadleaf: 0.67 },
} as const satisfies Record<string, Mix>
/** A ground whose trees hold shares of their own. */
type Ground = keyof typeof CESENA_MIXES

/** `CESENA_MIXES` as lists, which a draw walks. */
const SHARES = Object.fromEntries(
  Object.entries(CESENA_MIXES).map(([ground, mix]) => [ground, sharesOf(mix)]),
) as Record<Ground, Shares>

/**
 * The valley floors and the plain: ground below `below` m a.s.l. on a square that rises less than
 * `slope` (rise over run). On the built map it holds 44% of trees the land use puts in willow and
 * poplar woods, the steeper ground as low 3%.
 */
const FLOOR = { below: 200, slope: 0.04 } as const
/** The conifer woods below this height, m, are the coast's pinewoods: the map's stand under 5 m, the hills' plantations over 50. */
const COAST = 50
/**
 * The share of the trees on a bank (`RIPARIAN` in render/tree-species) that are its riparian wood's:
 * those the land use of 2023 puts in a river's bed rather than in a hillside wood or a field that
 * comes down to the stream, over the map's trees on banks.
 */
const BED = 0.58

/** The kind a draw `h` in [0, 1) gives on `ground`. */
const on = (ground: Ground, h: number): TreeKind =>
  drawnFrom(SHARES[ground], h) ?? SHARES[ground][0]![0] // the shares' rounding: h a hair under 1

/**
 * The kind of a tree on land cover `cover` at height `z` (m a.s.l.), on ground that rises `slope`
 * (rise over run) and faces `northness` (−1 south … 1 north), drawn by `h` in [0, 1).
 */
export const cesenaKind = (
  cover: Cover,
  z: number,
  slope: number,
  northness: number,
  h: number,
): TreeKind => {
  if (!isWood(cover)) return on("open", h)
  const needles = cover === "conifer" ? 1 : cover === "mixed" ? MIXED : 0
  if (h < needles) return on(z < COAST ? "coast" : "plantation", h / needles)
  const level = z < FLOOR.below && slope < FLOOR.slope
  return on(level ? "floor" : northness < 0 ? "sunny" : "shady", (h - needles) / (1 - needles))
}

/** The kind of a tree on a bank, drawn by `u` in [0, 1): its riparian wood's at `BED`, else none (the tree keeps its ground's, `cesenaKind`). */
export const cesenaBankKind = (u: number): TreeKind | undefined =>
  u < BED ? on("bank", u / BED) : undefined
