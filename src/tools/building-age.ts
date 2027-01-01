// Which buildings are old (GLOSSARY: Old): those a dated footprint shows standing in 1954
// (dated-footprints.ts), and where none says, those in a stone core (GLOSSARY: Stone core) or in a
// census section mostly built before 1946 (census.ts), and those of a hamlet or a terrace block
// mostly in one, so that neither splits at a core's radius.
import { staticGrid } from "../sim/collide.ts"
import { type Claim, settled } from "./building-evidence.ts"
import type { BuildingF } from "./features.ts"
import { centroid, grownBox, ringBox } from "./geometry.ts"
import { REGION } from "./region.ts"
import { STONE_CORES } from "./stone-cores.ts"

/** Buildings closer than this (m) form a hamlet: up to HAMLET of them are old or new together. */
const HAMLET_LINK = 25
const HAMLET = 200
/** Closer than this (m), buildings are one terrace block, old or new together in bigger villages too. */
const BLOCK_LINK = 6

/** The claims a hamlet does not age: a church, a tower, a station, a plant or a ruin says nothing of the houses round it, nor they of it. A castle does: the houses at its gate are as old. */
const APART: ReadonlySet<Claim> = new Set<Claim>([
  "worship",
  "bell-tower",
  "tower",
  "station",
  "industrial",
  "greenhouse",
  "silo",
  "substation",
  "ruin",
])

/** Whether (x, y) lies in a stone core. */
export const inStoneCore = (x: number, y: number): boolean =>
  REGION.id === "lunigiana" && STONE_CORES.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r)

/** Whether two rings have vertices closer than `link` m. */
const near = (a: ReadonlyArray<number>, b: ReadonlyArray<number>, link: number): boolean => {
  for (let i = 0; i < a.length; i += 2)
    for (let j = 0; j < b.length; j += 2)
      if (Math.hypot(a[i]! - b[j]!, a[i + 1]! - b[j + 1]!) < link) return true
  return false
}

/**
 * `old` with each cluster of the `rings` within `link` m of each other (single linkage), of `max`
 * rings at most, as most of it is: a tie is new.
 */
const unified = (
  rings: ReadonlyArray<ReadonlyArray<number>>,
  old: ReadonlyArray<boolean>,
  link: number,
  max = Infinity,
): Array<boolean> => {
  const parent = rings.map((_, i) => i)
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!
    return i
  }
  const boxes = rings.map(ringBox),
    grid = staticGrid(rings.length, (k) => grownBox(boxes[k]!, link), 64)
  rings.forEach((ring, i) =>
    grid(...boxes[i]!, (j) => {
      if (j > i && find(i) !== find(j) && near(ring, rings[j]!, link)) parent[find(i)] = find(j)
    }),
  )
  const olds = new Int32Array(rings.length),
    size = new Int32Array(rings.length)
  old.forEach((o, i) => {
    olds[find(i)]! += o ? 1 : 0
    size[find(i)]! += 1
  })
  return old.map((o, i) => (size[find(i)]! <= max ? 2 * olds[find(i)]! > size[find(i)]! : o))
}

/**
 * Whether each of `buildings` is old: as its dated footprint says, else in a stone core or where
 * `oldPlace` says the census finds most homes old, or in a hamlet or a terrace block mostly in one,
 * whose vote adds to them and takes nothing from them.
 */
export const oldBuildings = (
  buildings: ReadonlyArray<Pick<BuildingF, "outer" | "evidence">>,
  oldPlace: (x: number, y: number) => boolean = () => false,
): Array<boolean> => {
  const aged = buildings.flatMap((b, i) => (APART.has(settled(b.evidence.claims)) ? [] : [i])),
    rings = aged.map((i) => buildings[i]!.outer)
  const placed = rings.map((ring) => {
      const [x, y] = centroid(ring)
      return inStoneCore(x, y) || oldPlace(x, y)
    }),
    old = unified(rings, unified(rings, placed, HAMLET_LINK, HAMLET), BLOCK_LINK)
  const out = buildings.map((b) => b.evidence.old ?? false)
  aged.forEach((i, k) => {
    out[i] = buildings[i]!.evidence.old ?? (placed[k]! || old[k]!)
  })
  return out
}
