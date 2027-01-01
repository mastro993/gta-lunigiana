/**
 * The kinds of tree a mapped forest type holds (sim/map/forest-types, Regione Liguria's Tipi
 * Forestali): each type its shares, which a tree in it is drawn by whatever its height and aspect
 * (`siteAt` in render/tree-species).
 *
 * @module render/forest-kinds
 */
import type { ForestType } from "../sim/map/forest-types.ts"
import type { TreeKind } from "./tree-species.ts"

/** The share of each kind among a ground's trees; they sum to 1. */
export type Mix = Readonly<Partial<Record<TreeKind, number>>>

/**
 * The share of the second tree a type's name gives: the middle of the 25 to 50% of the canopy the
 * survey's variants ("var con …") stand for.
 */
const SECOND = 0.375

/**
 * `mix` with `kind` raised to `SECOND`, the others scaled into the rest, but the mix's own tree (its
 * largest share) kept at `SECOND` at least: the survey names it first, the variant's second tree
 * after it, where the category's chart gives it little more than a third (the hop-hornbeam's 36%).
 */
const withSecond = (mix: Mix, kind: TreeKind): Mix => {
  const [main, most] = Object.entries(mix).reduce((a, b) => (b[1] > a[1] ? b : a))
  const scale = (1 - SECOND) / (1 - (mix[kind] ?? 0)),
    own = Math.max(most * scale, SECOND),
    rest = (1 - SECOND - own) / (1 - (mix[kind] ?? 0) - most)
  const others = Object.entries(mix).filter(([k]) => k !== kind)
  return {
    ...Object.fromEntries(others.map(([k, share]) => [k, k === main ? own : share * rest])),
    [kind]: SECOND,
  }
}

/**
 * Each category's shares of the stem volume in Liguria's forest inventory, as the survey's manual
 * charts them (Camerano, Grieco, Mensio, Varese, "I Tipi forestali della Liguria", Regione Liguria,
 * 2008; facts only), the volume standing for the canopy as `SNAGS` takes it. Ash, cherry, maple,
 * rowan, hazel and the charts' "other broadleaves" are the game's broadleaf; downy, sessile and
 * Turkey oak its oak; the holm oak its holm; black and grey alder its alder; maritime, Aleppo and
 * Scots pine its pine. The holm-oak woods' deciduous oaks are the downy oak's 2% of their volume
 * alone, the rest of their oaks evergreen; the pine woods' 2% of oaks are holm and downy oak, which
 * the manual gives together, taken as half each.
 */
const CHESTNUT: Mix = { chestnut: 0.8, broadleaf: 0.11, hornbeam: 0.01, pine: 0.06, oak: 0.02 }
const TURKEY_OAK: Mix = { oak: 0.71, chestnut: 0.15, broadleaf: 0.11, hornbeam: 0.03 }
const DOWNY_OAK: Mix = { oak: 0.68, chestnut: 0.08, broadleaf: 0.1, hornbeam: 0.05, pine: 0.09 }
const HOLM_OAK: Mix = {
  holm: 0.52,
  oak: 0.02,
  chestnut: 0.09,
  broadleaf: 0.11,
  hornbeam: 0.04,
  pine: 0.22,
}
const HORNBEAM: Mix = { hornbeam: 0.36, chestnut: 0.26, broadleaf: 0.22, oak: 0.16 }
const BEECH: Mix = { beech: 0.82, chestnut: 0.06, broadleaf: 0.08, conifer: 0.04 }
const PINE: Mix = { pine: 0.89, chestnut: 0.06, broadleaf: 0.03, oak: 0.01, holm: 0.01 }
/**
 * The robinia woods: robinia over half the canopy, the survey's key says ("a predominante
 * robinia"), taken as three quarters; the rest the trees its sheet lists in the tree layer by their
 * highest Braun-Blanquet class, each at its class's middle (cherry and chestnut up to 2, 5–25%;
 * black alder and white poplar up to 1, under 5%), scaled into the quarter.
 */
const ROBINIA: Mix = { robinia: 0.75, chestnut: 0.105, broadleaf: 0.105, alder: 0.02, poplar: 0.02 }

/** Each type's shares. */
export const FOREST_MIXES: Readonly<Record<ForestType, Mix>> = {
  chestnut: CHESTNUT,
  "chestnut-oak": withSecond(CHESTNUT, "oak"),
  "chestnut-beech": withSecond(CHESTNUT, "beech"),
  "chestnut-pine": withSecond(CHESTNUT, "pine"),
  "chestnut-conifer": withSecond(CHESTNUT, "conifer"),
  "chestnut-hornbeam": withSecond(CHESTNUT, "hornbeam"),
  "turkey-oak": TURKEY_OAK,
  "turkey-oak-chestnut": withSecond(TURKEY_OAK, "chestnut"),
  "downy-oak": DOWNY_OAK,
  "downy-oak-hornbeam": withSecond(DOWNY_OAK, "hornbeam"),
  "downy-oak-broadleaf": withSecond(DOWNY_OAK, "broadleaf"),
  "downy-oak-pine": withSecond(DOWNY_OAK, "pine"),
  "holm-oak": HOLM_OAK,
  "holm-oak-hornbeam": withSecond(HOLM_OAK, "hornbeam"),
  "holm-oak-chestnut": withSecond(HOLM_OAK, "chestnut"),
  "holm-oak-pine": withSecond(HOLM_OAK, "pine"),
  hornbeam: HORNBEAM,
  "hornbeam-oak": withSecond(HORNBEAM, "oak"),
  "hornbeam-beech": withSecond(HORNBEAM, "beech"),
  "hornbeam-pine": withSecond(HORNBEAM, "pine"),
  beech: BEECH,
  "beech-chestnut": withSecond(BEECH, "chestnut"),
  pine: PINE,
  // Both of the survey's pine woods with a second oak name the holm oak ("var con leccio").
  "pine-oak": withSecond(PINE, "holm"),
  "pine-chestnut": withSecond(PINE, "chestnut"),
  "mountain-pine": {
    pine: 0.64,
    chestnut: 0.18,
    broadleaf: 0.06,
    hornbeam: 0.01,
    conifer: 0.06,
    oak: 0.05,
  },
  // The black pine and the firs of the inland plantations, cones as the Tuscan ones are; the
  // manual charts them with the coast's, whose maritime pine is the `pine` type's.
  plantation: { conifer: 0.93, broadleaf: 0.04, oak: 0.03 },
  // The category's chart less its robinia, the robinia woods' (`robinia`): no other type's sheet
  // lists it in the tree layer.
  "mixed-broadleaf": { broadleaf: 0.68, chestnut: 0.21, oak: 0.06, hornbeam: 0.05 },
  robinia: ROBINIA,
  "robinia-broadleaf": withSecond(ROBINIA, "broadleaf"),
  // "var a": three quarters of the canopy or more.
  aspen: { poplar: 0.75, broadleaf: 0.25 },
  // The manual charts the riparian woods as one, mostly alder, so the poplar's and the willow's
  // shares are design values within its words: a poplar wood's main tree is the black or the white
  // poplar (half or more), then the white willow, and the robinia and the alder, both in the same
  // class of its sheet, taken as equal; a willow scrub's the willow.
  poplar: { poplar: 0.6, willow: 0.25, alder: 0.075, robinia: 0.075 },
  willow: { willow: 0.8, poplar: 0.1, broadleaf: 0.1 },
  alder: {
    alder: 0.52,
    chestnut: 0.17,
    broadleaf: 0.19,
    poplar: 0.04,
    willow: 0.04,
    robinia: 0.04,
  },
}

/** A mix as a list, which a draw walks (`drawnFrom`). */
export type Shares = ReadonlyArray<readonly [TreeKind, number]>
/** `mix` as a list, its kinds in its order. */
export const sharesOf = (mix: Mix): Shares => Object.entries(mix) as Array<[TreeKind, number]>

/** The kind the draw `h` in [0, 1) gives at `shares`, undefined past their sum. */
export const drawnFrom = (shares: Shares, h: number): TreeKind | undefined => {
  let u = h
  for (const [kind, share] of shares) {
    if (u < share) return kind
    u -= share
  }
  return undefined
}

/** `FOREST_MIXES` as lists. */
const KINDS_IN: ReadonlyMap<string, Shares> = new Map(
  Object.entries(FOREST_MIXES).map(([type, mix]) => [type, sharesOf(mix)]),
)

/** The kind of a tree in a wood mapped as `type`, drawn by `h` in [0, 1) at the type's shares. */
export const kindIn = (type: ForestType, h: number): TreeKind => {
  const kinds = KINDS_IN.get(type)!
  return drawnFrom(kinds, h) ?? kinds[0]![0] // the shares' rounding: h a hair under 1
}
