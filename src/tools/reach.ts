// Where a CTR 1:10 000 section and a comune's DBT 1:2000 apply: the ground of the parts whose manifest
// lists it, each part's rectangles less every earlier part's (a survey that also covers a part already
// built must leave that part's buildings as they are). Computed once where the build reads its inputs.
import { readManifest } from "./manifest.ts"
import { minus } from "./rects.ts"
import { PARTS, type Part, type Rect } from "./region.ts"

/** Each listed 1:10 000 section (its 6 digits, `249020`) or DBT comune (its ISTAT code, `045014`) to the disjoint rectangles it applies on. */
export type Reach = ReadonlyMap<string, ReadonlyArray<Rect>>

/**
 * The reach of each archive the parts list (`names`: the archives' names, whose second field, split
 * on `_`, is the key), the parts in order: a part's rectangles less every earlier rectangle,
 * whichever part holds it, joined over the parts that list the archive.
 */
const reachOf = <T extends Pick<Part, "rects">>(
  parts: ReadonlyArray<T>,
  names: (part: T) => ReadonlyArray<string>,
): Reach => {
  const reach = new Map<string, Array<Rect>>()
  const before: Array<Rect> = []
  for (const part of parts) {
    const added = part.rects.flatMap((r) => {
      const pieces = before.reduce<Array<Rect>>((ps, q) => ps.flatMap((p) => minus(p, q)), [r])
      before.push(r)
      return pieces
    })
    for (const name of names(part)) {
      const key = name.split("_")[1]!
      reach.set(key, [...(reach.get(key) ?? []), ...added])
    }
  }
  return reach
}

/** The reach of each section the parts list (`ctr10k`, archive names `S_249020_2010_6707_<md5>`). */
export const sectionReach = (
  parts: ReadonlyArray<Pick<Part, "rects"> & { readonly ctr10k: ReadonlyArray<string> }>,
): Reach => reachOf(parts, (part) => part.ctr10k)

/** The reach of each comune's DBT the parts list (`dbt2k`, archive names `DBT2K_045014_PONTREMOLI_2010_...`). */
export const comuneReach = (
  parts: ReadonlyArray<Pick<Part, "rects"> & { readonly dbt2k: ReadonlyArray<string> }>,
): Reach => reachOf(parts, (part) => part.dbt2k)

/** The reach of every 1:10 000 section and every DBT comune the parts' manifests list. */
export interface SurveyReach {
  readonly ctr10k: Reach
  readonly dbt2k: Reach
}

/** The reach of every 1:10 000 section and every DBT comune the parts' manifests list. */
export const readReach = (): SurveyReach => {
  const parts = PARTS.map((part) => ({ rects: part.rects, ...readManifest(part.key) }))
  return { ctr10k: sectionReach(parts), dbt2k: comuneReach(parts) }
}
