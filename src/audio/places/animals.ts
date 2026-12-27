/**
 * The animals the valley holds for the ear: farm dogs in their yards, owls in their woods, and the
 * trees songbirds sing from. Dogs and owls are found where they are first asked for, each once the
 * tiles it reads (a dog's building's and its yard's) are in memory (`../ground.ts`), and kept: they
 * stand where they always did, whichever tiles came first.
 *
 * @module audio/places/animals
 */
import { type BuildingType, isHome } from "../../sim/map/building-types.ts"
import { type Cover, coverAt } from "../../sim/map/cover.ts"
import { type Building, heightAt, isWood, MAP, TILE, treesIn } from "../../sim/map/index.ts"
import { anchorOf } from "../../sim/map/kinds.ts"
import { isListed } from "../../sim/map/tiles.ts"
import { type Box, buildingsInMemory } from "../../sim/map/vectors.ts"
import { hash01 } from "../../tools/geometry.ts"
import { exactAt } from "../ground.ts"

/** A farm dog in a yard. */
export interface Dog {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly z: number
  readonly big: boolean
}

/** Buildings with a dog: about one in `DOG_SHARE` of the homes, barns and sheds, out of the village cores, with open ground `YARD` m out. */
const isKennel = (type: BuildingType): boolean => isHome(type) || type === "barn" || type === "shed"
const DOG_SHARE = 8,
  YARD = 5
const YARD_COVERS: ReadonlySet<Cover> = new Set([
  "meadow",
  "grassland",
  "farmland",
  "farmyard",
  "vineyard",
  "olive",
])

/** Each kennel building's dog (null: none), by its index in the whole map's buildings, once worked out. */
const dogs = new Map<number, Dog | null>()

/** A building a dog search found: its index in the whole map's buildings, and its outer ring's box. */
interface Found {
  readonly i: number
  readonly building: Building
  readonly box: Box
}

/**
 * Building i's dog, if it has one: a hashed pick among the kennel buildings, in the first open yard
 * probed around it. None while a probe's tile is not in memory: it is worked out when asked again.
 */
const dogOf = ({ i, building: { id, type }, box }: Found): Dog | undefined => {
  if (!isKennel(type) || hash01(id, 1) * DOG_SHARE >= 1) return undefined
  const known = dogs.get(i)
  if (known !== undefined) return known ?? undefined
  const [bx0, by0, bx1, by1] = box,
    cx = (bx0 + bx1) / 2,
    cy = (by0 + by1) / 2
  const probes = [
    [bx0 - YARD, cy],
    [cx, by0 - YARD],
    [bx1 + YARD, cy],
    [cx, by1 + YARD],
  ] as const
  if (!probes.every(([px, py]) => exactAt(px, py))) return undefined
  const covers = probes.map(([px, py]) => coverAt(px, py))
  const yard = covers.findIndex((c) => YARD_COVERS.has(c))
  let dog: Dog | null = null
  if (!covers.includes("paved") && yard >= 0) {
    const [x, y] = probes[yard]!
    dog = { key: `dog:${id}`, x, y, z: heightAt(x, y) + 0.5, big: hash01(id, 2) < 0.5 }
  }
  dogs.set(i, dog)
  return dog ?? undefined
}

/**
 * The dogs within `radius` m of (x, y), in the buildings' order: those of the buildings on the
 * tiles in memory (every one round the player), so no tile is read that is not there.
 */
export const dogsNear = (x: number, y: number, radius: number): ReadonlyArray<Dog> => {
  const near: Array<Found> = []
  // A dog stands within `YARD` m of its building's box; sorted by index, the buildings come in the whole map's order.
  const reach = radius + YARD
  buildingsInMemory(x - reach, y - reach, x + reach, y + reach, (i, building, box) => {
    near.push({ i, building, box })
  })
  return near
    .sort((a, b) => a.i - b.i)
    .flatMap((found) => {
      const dog = dogOf(found)
      return dog !== undefined && (dog.x - x) ** 2 + (dog.y - y) ** 2 <= radius * radius
        ? [dog]
        : []
    })
}

/** A tawny owl in its wood: the tree it calls from. */
export interface Owl {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly z: number
}

/**
 * One owl territory in `OWL_SHARE` of the map's `OWL_CELL` m squares with woods in them (a tawny owl holds 20–30 ha), perched
 * `OWL_PERCH` m up a tree at the first of `OWL_TRIES` hashed points of the square that falls in a wood on a listed tile (an
 * L's notch has no woods of its own: its ground and cover extend its edge's).
 */
const OWL_CELL = 500,
  OWL_SHARE = 0.7,
  OWL_TRIES = 8,
  OWL_PERCH = 8

const { minX, minY, maxX, maxY } = MAP.bounds
/**
 * The squares count from the region's anchor (`anchorOf`), never the box's corner, as the trees' lattice does: a part that grows
 * the box west or south moves no owl of the parts before it. Square (i, j) spans x from `AX + i * OWL_CELL`, y likewise.
 */
const { x: AX, y: AY } = anchorOf(MAP.heightmap)
/** The squares that meet the box along x and along y: the first's index (negative west or south of the anchor) and the last's. */
const owlCols = {
    first: Math.floor((minX - AX) / OWL_CELL),
    last: Math.ceil((maxX - AX) / OWL_CELL) - 1,
  },
  owlRows = {
    first: Math.floor((minY - AY) / OWL_CELL),
    last: Math.ceil((maxY - AY) / OWL_CELL) - 1,
  }
/** Each owl square's owl (null: none), by its `slot`, once worked out. */
const owls = new Map<number, Owl | null>()
/** Square (i, j)'s place in `owls`. */
const slot = (i: number, j: number) =>
  (i - owlCols.first) * (owlRows.last - owlRows.first + 1) + j - owlRows.first

/** Square (i, j)'s owl, if it has one. None while a point it tries is not in memory: it is worked out when asked again. */
const owlOf = (i: number, j: number): Owl | undefined => {
  if (hash01(i, j, 11) >= OWL_SHARE) return undefined
  const known = owls.get(slot(i, j))
  if (known !== undefined) return known ?? undefined
  let owl: Owl | null = null
  for (let k = 0; k < OWL_TRIES; k++) {
    // A point past the box's edge (a square it cuts) tries the edge.
    const x = Math.min(maxX, Math.max(minX, AX + (i + hash01(i, j, k, 12)) * OWL_CELL)),
      y = Math.min(maxY, Math.max(minY, AY + (j + hash01(i, j, k, 13)) * OWL_CELL))
    if (!isListed(Math.floor(x / TILE), Math.floor(y / TILE))) continue
    if (!exactAt(x, y)) return undefined
    if (!isWood(coverAt(x, y))) continue
    owl = { key: `owl:${i},${j}`, x, y, z: heightAt(x, y) + OWL_PERCH }
    break
  }
  owls.set(slot(i, j), owl)
  return owl ?? undefined
}

/** The owls within `radius` m of (x, y), in the squares' order (south to north, the westmost column first). */
export const owlsNear = (x: number, y: number, radius: number): ReadonlyArray<Owl> => {
  const out: Array<Owl> = []
  // The squares the disc's box reaches.
  const first = (v: number, a: number, n: typeof owlCols) =>
      Math.max(n.first, Math.floor((v - radius - a) / OWL_CELL)),
    last = (v: number, a: number, n: typeof owlCols) =>
      Math.min(n.last, Math.floor((v + radius - a) / OWL_CELL))
  for (let i = first(x, AX, owlCols), i1 = last(x, AX, owlCols); i <= i1; i++)
    for (let j = first(y, AY, owlRows), j1 = last(y, AY, owlRows); j <= j1; j++) {
      const owl = owlOf(i, j)
      if (owl !== undefined && (owl.x - x) ** 2 + (owl.y - y) ** 2 <= radius * radius) out.push(owl)
    }
  return out
}

/** Birds sing from trees `BIRD_NEAR` to `BIRD_FAR` m from the listener. */
const BIRD_NEAR = 15,
  BIRD_FAR = 70

/** A random tree 15–70 m from (x, y) for a bird to sing from, 6–12 m up; undefined where no tree is that near. */
export const birdSpot = (
  x: number,
  y: number,
  random: () => number,
): { readonly x: number; readonly y: number; readonly z: number } | undefined => {
  let tx = 0,
    ty = 0,
    seen = 0
  treesIn(x - BIRD_FAR, y - BIRD_FAR, x + BIRD_FAR, y + BIRD_FAR, (px, py) => {
    const d2 = (px - x) ** 2 + (py - y) ** 2
    // Reservoir sampling: every tree in the ring is equally likely, with no list.
    if (d2 >= BIRD_NEAR ** 2 && d2 <= BIRD_FAR ** 2 && random() * ++seen < 1) [tx, ty] = [px, py]
  })
  if (seen === 0) return undefined
  return { x: tx, y: ty, z: heightAt(tx, ty) + 6 + 6 * random() }
}
