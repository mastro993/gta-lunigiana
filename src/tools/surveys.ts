// The surveys of the ground merged into one (`Survey`, ctr.ts) by priority: each source's buildings
// and road surfaces stand where no source before it maps the ground, and its buildings off those an
// earlier source keeps (overlap.ts). The build reads them here.
import { join } from "node:path"

import { staticGrid } from "../sim/collide.ts"
import {
  type RoadArea,
  type Survey,
  type SurveyBuilding,
  type SurveyEnclosure,
  readCtr,
  readOldCtr,
} from "./ctr.ts"
import { readDbt } from "./dbt.ts"
import { centroid, type P, pointInRing, ringBox, TERRAIN_BOX } from "./geometry.ts"
import { readNc5 } from "./nc5.ts"
import { apartFrom } from "./overlap.ts"
import type { SurveyReach } from "./reach.ts"
import { nc5Enclosures, shpEnclosures } from "./survey-enclosures.ts"

/** A region with no survey: Cesena. */
export const NO_SURVEY: Survey = { buildings: [], roadAreas: [], mapped: [] }

/**
 * The surveys in priority order, merged: each source's buildings and road surfaces are kept where
 * no source before it maps the ground (by the centroid of the building's outline or the surface's
 * outer ring), a building only where it shares less than half the smaller one's area with every
 * building a source before it keeps (`apartFrom`: one outside its own mapped area, as at the 2019
 * CTR's edge or the Tuscany-Liguria border), a wall, a fence or a hedge as a road surface is, by its
 * middle vertex, and every source's mapped area is kept.
 */
export const bySourcePriority = (surveys: ReadonlyArray<Survey>): Survey => {
  const buildings: Array<SurveyBuilding> = [],
    roadAreas: Array<RoadArea> = [],
    mapped: Array<ReadonlyArray<number>> = [],
    enclosures: Array<SurveyEnclosure> = []
  for (const survey of surveys) {
    const before = mapped.slice(),
      grid = staticGrid(before.length, (k) => ringBox(before[k]!), 64)
    const freeAt = ([x, y]: P) => {
        let hit = false
        grid(x, y, x, y, (k) => (hit ||= pointInRing(x, y, before[k]!)))
        return !hit
      },
      free = (ring: ReadonlyArray<number>) => freeAt(centroid(ring))
    const kept = apartFrom(
      buildings,
      survey.buildings.filter((b) => free(b.outer)),
    )
    buildings.push(...kept)
    roadAreas.push(...survey.roadAreas.filter((a) => free(a.rings[0]!)))
    mapped.push(...survey.mapped)
    for (const line of survey.enclosures ?? []) {
      const middle = 2 * (line.pts.length >> 2)
      if (freeAt([line.pts[middle]!, line.pts[middle + 1]!])) enclosures.push(line)
    }
  }
  return { buildings, roadAreas, mapped, enclosures }
}

/**
 * Every survey under `rt` (data/raw/rt) and the parts' Liguria folders `lig` (data/raw/lig/<part>),
 * clipped to `box`, merged by `bySourcePriority` in the order of their precision and age: the CTR
 * 1:2000 of 2019, then the DBT 1:2000 (2010), then the CTR 1:2000 of 2009, then Liguria's NC5 1:5000
 * (2018), then the CTR 1:10 000 of 2010. With a `reach`, the 1:10 000 sections and the DBT's comuni
 * (fetched only where a part's manifest lists them) are read only inside it, the ground the
 * listing parts add. Regione Toscana's surveys stop at its
 * border and the NC5 at Liguria's. OSM's buildings stand where none maps the ground (features.ts). `ctr2019` alone is the 2019 CTR, whose sheets also map the rail
 * (`ctr-rail.ts`).
 */
export const readSurveys = (
  rt: string,
  lig: ReadonlyArray<string>,
  box = TERRAIN_BOX,
  reach?: SurveyReach,
): { readonly survey: Survey; readonly ctr2019: Survey } => {
  const ctr2019 = readCtr(join(rt, "ctr"), box),
    nc5 = lig.map((dir) => join(dir, "nc5"))
  return {
    survey: bySourcePriority([
      { ...ctr2019, enclosures: shpEnclosures(join(rt, "ctr"), "ctr2019") },
      {
        ...readDbt(join(rt, "dbt2k"), box, reach?.dbt2k),
        enclosures: shpEnclosures(join(rt, "dbt2k"), "dbt2k"),
      },
      {
        ...readOldCtr(join(rt, "ctr2009"), "ctr2009", box),
        enclosures: shpEnclosures(join(rt, "ctr2009"), "ctr2009"),
      },
      { ...readNc5(nc5, box), enclosures: nc5Enclosures(nc5) },
      readOldCtr(join(rt, "ctr10k"), "ctr10k", box, reach?.ctr10k),
    ]),
    ctr2019,
  }
}
