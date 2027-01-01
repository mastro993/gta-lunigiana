// What ISTAT's census of 2011 counted of the homes of each census section (GLOSSARY: Census section;
// data/raw/istat/<region>.json.gz, written by fetch-istat.ts): how many were built before 1946, and
// how many have one, two, three, and four or more floors. The classifier reads it where no survey
// dates or measures a home (docs/map/building-types.md, "The census").
import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"

import { inRings, staticGrid } from "../sim/collide.ts"
import { utm32ToLatLon } from "./crs.ts"
import { type P, ringBox, toLocal } from "./geometry.ts"
import type { Rect } from "./region.ts"
import type { ShpRecord } from "./shp.ts"

/** How many homes have one, two, three, and four or more floors. */
export type FloorCounts = readonly [number, number, number, number]

/** What the census counted in a section: its homes (residential buildings), those built before 1946, and their floors. */
export interface Counts {
  readonly homes: number
  readonly pre1946: number
  readonly floors: FloorCounts
}

/** The census file: each section that has homes, its rings flat in `crs` on decimetres, its holes among them. */
export interface CensusFile {
  readonly crs: "EPSG:32632"
  readonly year: 2011
  readonly sections: ReadonlyArray<
    Counts & { readonly id: string; readonly rings: ReadonlyArray<ReadonlyArray<number>> }
  >
}

/** A table's columns of homes by year of building, the oldest first (before 1919, 1919–45, then to 2011), and by floors. */
const BUILT = ["E8", "E9", "E10", "E11", "E12", "E13", "E14", "E15", "E16"]
const FLOORS = ["E17", "E18", "E19", "E20"]

/** The counts of each section with homes, by its id (`SEZ2011`), from a region's table of the census, `;` between its columns. */
export const censusCounts = (csv: string): Map<string, Counts> => {
  const [head, ...rows] = csv.trim().split(/\r?\n/),
    names = head!.split(";")
  const columnOf = (name: string): number => {
    const at = names.indexOf(name)
    if (at < 0) throw new Error(`the census table has no column ${name}`)
    return at
  }
  const id = columnOf("SEZ2011"),
    built = BUILT.map(columnOf),
    floors = FLOORS.map(columnOf)
  return new Map(
    rows.flatMap((row) => {
      const cells = row.split(";"),
        count = (at: number): number => {
          const n = Number(cells[at])
          if (!Number.isSafeInteger(n) || n < 0)
            throw new Error(`section ${cells[id]}: ${names[at]} is ${cells[at]}`)
          return n
        },
        years = built.map(count),
        homes = years.reduce((sum, n) => sum + n, 0)
      if (homes === 0) return []
      const counts: Counts = {
        homes,
        pre1946: years[0]! + years[1]!,
        floors: floors.map(count) as unknown as FloorCounts,
      }
      return [[cells[id]!, counts] as const]
    }),
  )
}

/** The sections of a region's `shapes` whose box meets one of `boxes` (in their CRS) and that `counts` has homes for, by id. */
export const censusFile = (
  shapes: ReadonlyArray<ShpRecord>,
  counts: ReadonlyMap<string, Counts>,
  boxes: ReadonlyArray<Rect>,
): CensusFile => ({
  crs: "EPSG:32632",
  year: 2011,
  sections: shapes
    .flatMap(({ parts, attrs }) => {
      const id = String(Number(attrs.SEZ2011)),
        counted = counts.get(id)
      if (counted === undefined) return []
      const rings = parts.map((ring) => ring.flat().map((v) => Math.round(v * 10) / 10)),
        [x0, y0, x1, y1] = ringBox(rings.flat())
      return boxes.some((b) => x0 <= b[2] && x1 >= b[0] && y0 <= b[3] && y1 >= b[1])
        ? [{ id, ...counted, rings }]
        : []
    })
    .sort((a, b) => Number(a.id) - Number(b.id)),
})

/** A census section as the build reads it, its rings in local metres. */
export interface Section extends Counts {
  readonly rings: ReadonlyArray<ReadonlyArray<number>>
}

/** The sections of the census file at `path` (`fetch-istat`'s). */
export const readCensus = (path: string): Array<Section> => {
  const { sections } = JSON.parse(gunzipSync(readFileSync(path)).toString()) as CensusFile
  return sections.map(({ homes, pre1946, floors, rings }) => ({
    homes,
    pre1946,
    floors,
    rings: rings.map((ring) =>
      Array.from({ length: ring.length / 2 }, (_, k): P =>
        toLocal(...utm32ToLatLon(ring[2 * k]!, ring[2 * k + 1]!)),
      ).flat(),
    ),
  }))
}

/** The section of `sections` that holds a point, in local metres; undefined where none does. */
export const sectionsAt = (
  sections: ReadonlyArray<Section>,
): ((x: number, y: number) => Section | undefined) => {
  const grid = staticGrid(sections.length, (k) => ringBox(sections[k]!.rings.flat()), 256)
  return (x, y) => {
    let held: Section | undefined
    grid(x, y, x, y, (k) => {
      if (held === undefined && inRings(sections[k]!.rings, x, y)) held = sections[k]
    })
    return held
  }
}

/**
 * The share of a section's homes built before 1946 that makes them all old. Checked on Tuscany's
 * sections, by the dated footprints: where the census says 50 to 60% about half the homes stood in
 * 1954, a toss of a coin, and from 60% up two in three.
 */
const OLD_SHARE = 0.6

/** Whether the census says the homes of `section` are old (`OLD_SHARE`). */
export const mostlyOld = (section: Section | undefined): boolean =>
  section !== undefined && section.pre1946 >= OLD_SHARE * section.homes

/** The most floors the census tells apart: it counts four or more as one. */
export const TOP_FLOORS = 4

/** A home whose floors the census gives. */
interface Home {
  readonly id: number
  /** The ground it covers, m². */
  readonly area: number
  readonly section: Section
}

/**
 * The floors of each of `homes`, by its id: a section's homes take its shares of each number of
 * floors, the largest footprints the most, so that a row of equal houses stands mostly level.
 */
export const floorsOf = (homes: ReadonlyArray<Home>): Map<number, number> => {
  const bySection = new Map<Section, Array<Home>>()
  for (const home of homes) {
    const held = bySection.get(home.section)
    if (held === undefined) bySection.set(home.section, [home])
    else held.push(home)
  }
  const out = new Map<number, number>()
  for (const [{ floors }, held] of bySection) {
    held.sort((a, b) => b.area - a.area || a.id - b.id)
    const all = floors.reduce((sum, n) => sum + n, 0)
    let counted = 0,
      given = 0
    for (let f = TOP_FLOORS; f >= 1; f--) {
      counted += floors[f - 1]!
      for (const upTo = Math.round((held.length * counted) / all); given < upTo; given++)
        out.set(held[given]!.id, f)
    }
  }
  return out
}
