/**
 * The kinds of tree a mapped forest type holds (sim/map/forest-types, Regione Liguria's Tipi
 * Forestali): each type its shares, which a tree in it is drawn by whatever its height and aspect
 * (`siteAt` in render/tree-species).
 *
 * @module render/forest-kinds
 */
import type { ForestType } from "../sim/map/forest-types.ts"
import type { TreeKind } from "./tree-species.ts"

/** The share of each kind among a type's trees; they sum to 1. */
type Mix = Readonly<Partial<Record<TreeKind, number>>>

/**
 * The share of the second tree a type's name gives: the middle of the 25 to 50% of the canopy the
 * survey's variants ("var con …") stand for.
 */
const SECOND = 0.375

/** `mix` with `kind` raised to `SECOND`, the others scaled into the rest. */
const withSecond = (mix: Mix, kind: TreeKind): Mix => {
  const rest = (1 - SECOND) / (1 - (mix[kind] ?? 0))
  const others = Object.entries(mix).filter(([k]) => k !== kind)
  return { ...Object.fromEntries(others.map(([k, share]) => [k, share * rest])), [kind]: SECOND }
}

/**
 * Each category's shares of the stem volume in Liguria's forest inventory, as the survey's manual
 * charts them (Camerano, Grieco, Mensio, Varese, "I Tipi forestali della Liguria", Regione Liguria,
 * 2008; facts only), the volume standing for the canopy as `SNAGS` takes it. Chestnut, hornbeam,
 * ash, alder, robinia and hazel are the game's broadleaf; downy, sessile and Turkey oak its oak;
 * the holm oak its holm; maritime, Aleppo and Scots pine its pine. The holm-oak woods' deciduous
 * oaks are the downy oak's 2% of their volume alone, the rest of their oaks evergreen; the pine
 * woods' 2% of oaks are holm and downy oak, which the manual gives together, taken as half each.
 */
const CHESTNUT: Mix = { broadleaf: 0.92, pine: 0.06, oak: 0.02 }
const TURKEY_OAK: Mix = { oak: 0.71, broadleaf: 0.29 }
const DOWNY_OAK: Mix = { oak: 0.68, broadleaf: 0.23, pine: 0.09 }
const HOLM_OAK: Mix = { holm: 0.52, oak: 0.02, broadleaf: 0.24, pine: 0.22 }
/** By the number of stems: the manual charts no volume for it. */
const HORNBEAM: Mix = { broadleaf: 0.85, oak: 0.15 }
const BEECH: Mix = { beech: 0.82, broadleaf: 0.14, conifer: 0.04 }
const PINE: Mix = { pine: 0.89, broadleaf: 0.09, oak: 0.01, holm: 0.01 }

/** Each type's shares. */
export const FOREST_MIXES: Readonly<Record<ForestType, Mix>> = {
  chestnut: CHESTNUT,
  "chestnut-oak": withSecond(CHESTNUT, "oak"),
  "chestnut-beech": withSecond(CHESTNUT, "beech"),
  "chestnut-pine": withSecond(CHESTNUT, "pine"),
  "chestnut-conifer": withSecond(CHESTNUT, "conifer"),
  "turkey-oak": TURKEY_OAK,
  "turkey-oak-chestnut": withSecond(TURKEY_OAK, "broadleaf"),
  "downy-oak": DOWNY_OAK,
  "downy-oak-hornbeam": withSecond(DOWNY_OAK, "broadleaf"),
  "downy-oak-pine": withSecond(DOWNY_OAK, "pine"),
  "holm-oak": HOLM_OAK,
  "holm-oak-broadleaf": withSecond(HOLM_OAK, "broadleaf"),
  "holm-oak-pine": withSecond(HOLM_OAK, "pine"),
  hornbeam: HORNBEAM,
  "hornbeam-oak": withSecond(HORNBEAM, "oak"),
  "hornbeam-beech": withSecond(HORNBEAM, "beech"),
  "hornbeam-pine": withSecond(HORNBEAM, "pine"),
  beech: BEECH,
  "beech-chestnut": withSecond(BEECH, "broadleaf"),
  pine: PINE,
  // Both of the survey's pine woods with a second oak name the holm oak ("var con leccio").
  "pine-oak": withSecond(PINE, "holm"),
  "pine-chestnut": withSecond(PINE, "broadleaf"),
  "mountain-pine": { pine: 0.64, broadleaf: 0.25, conifer: 0.06, oak: 0.05 },
  // The black pine and the firs of the inland plantations, cones as the Tuscan ones are; the
  // manual charts them with the coast's, whose maritime pine is the `pine` type's.
  plantation: { conifer: 0.93, broadleaf: 0.04, oak: 0.03 },
  "mixed-broadleaf": { broadleaf: 0.95, oak: 0.05 },
  // "var a": three quarters of the canopy or more.
  aspen: { poplar: 0.75, broadleaf: 0.25 },
  // The manual charts the riparian woods as one, mostly alder, so the poplar's and the willow's
  // shares are design values within its words: a poplar wood's main tree is the black or the white
  // poplar (half or more), then the white willow, robinia and alder; a willow scrub's the willow.
  poplar: { poplar: 0.6, willow: 0.25, broadleaf: 0.15 },
  willow: { willow: 0.8, poplar: 0.1, broadleaf: 0.1 },
  alder: { broadleaf: 0.92, poplar: 0.04, willow: 0.04 },
}

/** `FOREST_MIXES` as lists, which a draw walks. */
const KINDS_IN: ReadonlyMap<string, ReadonlyArray<readonly [TreeKind, number]>> = new Map(
  Object.entries(FOREST_MIXES).map(([type, mix]) => [
    type,
    Object.entries(mix) as Array<[TreeKind, number]>,
  ]),
)

/** The kind of a tree in a wood mapped as `type`, drawn by `h` in [0, 1) at the type's shares. */
export const kindIn = (type: ForestType, h: number): TreeKind => {
  const kinds = KINDS_IN.get(type)!
  let u = h
  for (const [kind, share] of kinds) {
    if (u < share) return kind
    u -= share
  }
  return kinds[0]![0] // the shares' rounding: h a hair under 1
}
