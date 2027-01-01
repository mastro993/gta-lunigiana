// Downloads what ISTAT's census of 2011 counted of each census section's homes and writes the sections
// the region's parts meet to data/raw/istat/<region>.json.gz (`censusPath`), for the
// homes no survey dates or measures. Run: node src/tools/fetch-istat.ts --region <region>  (pnpm
// fetch-istat --region lunigiana | cesena). Both archives are CC BY 4.0
// (https://www.istat.it/note-legali/), the same for everyone with no account, and never change: the
// counts of every section of Italy, a table a region, and a region's sections' boundaries in UTM 32N
// on WGS84. Lunigiana's takes Liguria's alone: Regione Toscana's dated footprints and eaves say more
// of Tuscany's homes, one by one. Needs `unzip` on the PATH.
import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { MapId } from "../maps.ts"
import { censusCounts, censusFile } from "./census.ts"
import { utm32Box } from "./geometry.ts"
import { fetchedToday, writeRaw } from "./raw-lock.ts"
import { censusPath, REGION } from "./region.ts"
import { fetchZip, mustFind } from "./rt-cache.ts"
import { parseShp } from "./shp.ts"

const ISTAT = "https://www.istat.it/storage/cartografia"
const COUNTS = `${ISTAT}/variabili-censuarie/dati-cpa_2011.zip`
/** ISTAT's code of the region whose sections each map reads: Liguria and Emilia-Romagna. */
const CODE = { lunigiana: "07", cesena: "08" } as const satisfies Record<MapId, string>

// A test region shares its region's file, which its smaller box would cut short.
if (REGION.test) throw new Error(`fetch-istat fetches for lunigiana or cesena, not ${REGION.key}`)
const code = CODE[REGION.id],
  bounds = `${ISTAT}/basi_territoriali/WGS_84_UTM/2011/R${code}_11_WGS84.zip`
const counts = censusCounts(
  readFileSync(mustFind(await fetchZip(COUNTS), `R${code}_indicatori_2011_sezioni.csv`), "latin1"),
)
const dir = await fetchZip(bounds),
  file = censusFile(
    parseShp(
      readFileSync(mustFind(dir, `R${code}_11_WGS84.shp`)),
      readFileSync(mustFind(dir, `R${code}_11_WGS84.dbf`)),
    ),
    counts,
    REGION.parts.map((part) => utm32Box(part.rects)),
  )
writeRaw(
  join(import.meta.dirname, "../..", censusPath(REGION)),
  Buffer.from(JSON.stringify(file)),
  fetchedToday(`${COUNTS} and ${bounds}`),
)
console.log({ sections: file.sections.length })
