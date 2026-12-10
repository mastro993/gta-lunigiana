// Where a CTR 1:10 000 section applies: the ground of the parts whose manifest lists it, each part's
// rectangles less every earlier part's (a section that also covers a part already built must leave
// that part's buildings as they are). Computed once where the build reads its inputs.
import { readManifest } from "./manifest.ts"
import { minus } from "./rects.ts"
import { PARTS, type Part, type Rect } from "./region.ts"

/** Each listed 1:10 000 section (its 6 digits, `249020`) to the disjoint rectangles it applies on. */
export type Reach = ReadonlyMap<string, ReadonlyArray<Rect>>

/**
 * The reach of each section the parts list (`ctr10k`, archive names `S_249020_2010_6707_<md5>`), the
 * parts in order: a part's rectangles less every earlier rectangle, whichever part holds it, joined
 * over the parts that list the section.
 */
export const sectionReach = (
  parts: ReadonlyArray<Pick<Part, "rects"> & { readonly ctr10k: ReadonlyArray<string> }>,
): Reach => {
  const reach = new Map<string, Array<Rect>>()
  const before: Array<Rect> = []
  for (const { rects, ctr10k } of parts) {
    const added = rects.flatMap((r) => {
      const pieces = before.reduce<Array<Rect>>((ps, q) => ps.flatMap((p) => minus(p, q)), [r])
      before.push(r)
      return pieces
    })
    for (const name of ctr10k) {
      const section = name.split("_")[1]!
      reach.set(section, [...(reach.get(section) ?? []), ...added])
    }
  }
  return reach
}

/** The reach of every section the parts' manifests list. */
export const readReach = (): Reach =>
  sectionReach(PARTS.map((part) => ({ rects: part.rects, ctr10k: readManifest(part.key).ctr10k })))
