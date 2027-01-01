/**
 * How each tree kind grows: its variants' forms, young, grown and old, as lobes or tiers and a girth,
 * and how their leaves gather in clumps. `render/tree-models` builds the models from them.
 *
 * @module render/tree-growth
 */
import type { Foliage, Lobe } from "./leaf-clumps.ts"

/** A tree's age class: its model's form and girth show it, never its height (the canopy's). */
export type Age = "young" | "grown" | "old"

/** A tier of a conifer's crown (a six-sided cone), m as grown. */
type Tier = readonly [y: number, top: number, r: number]

/** A round crown: its lobes, and how many clumps their leaves gather in, the most of its model's triangles (10 to 12 each). */
interface Round {
  readonly lobes: ReadonlyArray<Lobe>
  readonly clumps: number
  readonly tiers?: undefined
}
/** A conifer's crown. */
interface Tiered {
  readonly tiers: ReadonlyArray<Tier>
  readonly lobes?: undefined
}
/** How a variant grows; `girth` is its trunk's radius over its crown's reach. */
export type Grown = { readonly age: Age; readonly girth: number } & (Round | Tiered)

/** The chestnut's variants as grown (`GROWN`), which the holm oak's share. */
const CHESTNUT: ReadonlyArray<Grown> = [
  { age: "young", lobes: [[0, 0, 0, 1.8, 2.2, 1.8]], clumps: 18, girth: 0.06 },
  { age: "grown", lobes: [[0, 0, 0, 3, 2.5, 3]], clumps: 18, girth: 0.09 },
  {
    age: "grown",
    lobes: [
      [-0.8, 0, 0.2, 2.3, 2.1, 2.3],
      [1.1, 0.7, -0.3, 2, 1.9, 2],
    ],
    clumps: 20,
    girth: 0.09,
  },
  {
    age: "old",
    lobes: [
      [-1.3, 0, -0.5, 2.2, 1.9, 2.2],
      [1.3, 0.3, -0.4, 2.1, 1.8, 2.1],
      [0, 1.1, 1.1, 2, 1.9, 2],
    ],
    clumps: 24,
    girth: 0.13,
  },
]

/**
 * Each kind's variants as grown, m: young, grown and old, their lobes or tiers and girth. Design
 * values, drawn from photographs of the kinds (facts only): the chestnut's round crown, two or
 * three lobes when grown and old, which the holm oak's dense dome shares; the beech's taller
 * ovoid; the black pine's and fir's cone, in tiers when grown; the maritime and stone pine's
 * umbrella; the olive's low, wide crown on a thick trunk.
 */
export const GROWN = {
  chestnut: CHESTNUT,
  holm: CHESTNUT,
  beech: [
    { age: "young", lobes: [[0, 0, 0, 1.5, 2.6, 1.5]], clumps: 32, girth: 0.06 },
    { age: "grown", lobes: [[0, 0, 0, 2.4, 3.6, 2.4]], clumps: 28, girth: 0.08 },
    {
      age: "grown",
      lobes: [
        [0, 0, 0, 2.4, 2.6, 2.4],
        [0.4, 2.4, 0.2, 1.9, 2.2, 1.9],
      ],
      clumps: 20,
      girth: 0.08,
    },
    {
      age: "old",
      lobes: [
        [-1, 0, 0, 2.2, 2.8, 2.2],
        [1.1, 0.4, 0.3, 2, 2.6, 2],
        [0, 2.4, -0.4, 1.8, 2.2, 1.8],
      ],
      clumps: 24,
      girth: 0.12,
    },
  ],
  conifer: [
    { age: "young", tiers: [[0, 5, 1.3]], girth: 0.07 },
    { age: "grown", tiers: [[0, 6.5, 2]], girth: 0.09 },
    {
      age: "grown",
      tiers: [
        [0, 3.6, 2],
        [2, 5.2, 1.6],
        [3.6, 6.6, 1.1],
      ],
      girth: 0.09,
    },
    {
      age: "old",
      tiers: [
        [0, 3.2, 2.3],
        [1.8, 4.8, 1.9],
        [3.4, 6.2, 1.4],
        [4.8, 7.2, 0.9],
      ],
      girth: 0.13,
    },
  ],
  pine: [
    { age: "young", lobes: [[0, 0, 0, 1.8, 1.4, 1.8]], clumps: 18, girth: 0.07 },
    { age: "grown", lobes: [[0, 0, 0, 2.6, 1.1, 2.6]], clumps: 18, girth: 0.09 },
    {
      age: "old",
      lobes: [
        [-1, 0, 0.2, 2.2, 1, 2.2],
        [1.3, 0.3, -0.3, 2, 0.9, 2],
      ],
      clumps: 20,
      girth: 0.12,
    },
  ],
  olive: [
    { age: "young", lobes: [[0, 0, 0, 1.2, 1.2, 1.2]], clumps: 18, girth: 0.09 },
    {
      age: "grown",
      lobes: [
        [-0.4, 0, 0.1, 1.4, 1.2, 1.4],
        [0.6, 0.3, -0.2, 1.2, 1.1, 1.2],
      ],
      clumps: 18,
      girth: 0.12,
    },
    {
      age: "old",
      lobes: [
        [-0.6, 0, -0.3, 1.3, 1.1, 1.3],
        [0.7, 0.1, -0.2, 1.2, 1, 1.2],
        [0, 0.6, 0.6, 1.1, 1, 1.1],
      ],
      clumps: 20,
      girth: 0.18,
    },
  ],
  poplar: [
    { age: "young", lobes: [[0, 0, 0, 1, 2.6, 1]], clumps: 32, girth: 0.08 },
    { age: "grown", lobes: [[0, 0, 0, 1.7, 4.4, 1.7]], clumps: 32, girth: 0.1 },
    {
      age: "old",
      lobes: [
        [-0.5, 0, 0.2, 1.8, 3.6, 1.8],
        [0.7, 2.2, -0.3, 1.5, 3, 1.5],
      ],
      clumps: 32,
      girth: 0.14,
    },
  ],
  willow: [
    { age: "young", lobes: [[0, 0, 0, 1.6, 1.4, 1.6]], clumps: 18, girth: 0.07 },
    {
      age: "grown",
      lobes: [
        [-0.6, 0, 0.3, 2.2, 1.6, 2.2],
        [0.8, 0.3, -0.3, 2, 1.5, 2],
      ],
      clumps: 18,
      girth: 0.1,
    },
    {
      age: "old",
      lobes: [
        [-1, 0, -0.4, 2, 1.5, 2],
        [1.1, 0.2, -0.3, 1.9, 1.4, 1.9],
        [0, 0.6, 1, 1.8, 1.4, 1.8],
      ],
      clumps: 20,
      girth: 0.15,
    },
  ],
} as const satisfies Record<string, ReadonlyArray<Grown>>

/** A kind with models of its own. */
export type GrownKind = keyof typeof GROWN

/**
 * How each round-crowned kind's leaves gather (`render/leaf-clumps`), design values drawn from
 * photographs of the kinds: the chestnut's in heavy clumps, the holm oak's in a tight dome, the
 * beech's in many small ones, the pine's in few broad plates, the olive's loose and open, the
 * poplar's small and close up its spire, the willow's shaggy.
 */
const FOLIAGE: Readonly<Partial<Record<GrownKind, Foliage>>> = {
  chestnut: { clump: [0.36, 0.56], core: 0.82 },
  holm: { clump: [0.44, 0.58], core: 0.86 },
  beech: { clump: [0.36, 0.46], core: 0.72 },
  pine: { clump: [0.42, 0.6], core: 0.7 },
  olive: { clump: [0.42, 0.6], core: 0.68 },
  poplar: { clump: [0.3, 0.38], core: 0.72 },
  willow: { clump: [0.34, 0.56], core: 0.72 },
}
/** A young crown's clumps over a grown one's in size, and its core at most: one tall lobe, whose core's long edges only show between clumps if it stands as far out as an old crown's. */
const YOUNG = { clump: 0.85, core: 0.72 } as const
/** How the leaves of `kind`'s crown gather at `age`, or undefined for a crown in tiers. */
export const foliageOf = (kind: GrownKind, age: Age): Foliage | undefined => {
  const foliage = FOLIAGE[kind]
  if (foliage === undefined || age !== "young") return foliage
  const [least, most] = foliage.clump
  return {
    clump: [YOUNG.clump * least, YOUNG.clump * most],
    core: Math.min(YOUNG.core, foliage.core),
  }
}
