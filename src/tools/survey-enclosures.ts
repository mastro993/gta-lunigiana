// The walls, fences and hedges the surveys draw as lines (issue #166), a kind each, read from the
// layers `fetch-rt` and `fetch-lig` pin for them: `<sheet>_recinzioni` of the CTR 1:2000 of 2019 (from
// its general lines, `LGE`) and of 2009 (from `ML_l`), `<comune>_recinzioni` of the DBT 1:2000 (from
// `020209_el_div`), and Liguria's NC5 walls and dividers (`L6883`, `L6881`). The codes are those of
// Regione Toscana's "Tavola dei contenuti, segni grafici e codici" and of the national schema of DM
// 10/11/2011. Left out: drystone walls (0504, el_div 20) and retaining walls (0506), the terraces',
// whose steps stop no one; gates (0508), which stand open; the crops', woods' and sidewalks' edges.
// The CTR 1:10 000 draws hardly any garden's enclosure, and is not read for them.
import { join } from "node:path"

import type { EnclosureKind } from "../sim/map/kinds.ts"
import { local, sheetsOf, type SurveyEnclosure } from "./ctr.ts"
import { dbtLocal } from "./dbt.ts"
import { type Clip, toPlay } from "./features.ts"
import { type P, r1 } from "./geometry.ts"
import { simplifyLoop } from "./loops.ts"
import { NC5_LINES, readNc5Lines } from "./nc5-lines.ts"
import { readShp } from "./shp.ts"

/** What each code of a survey's line layer encloses with. */
type Codes = Readonly<Record<string, EnclosureKind>>

/** The CTR's codes, both schemas': 0501 a dividing wall, 0502 a fence, 0503 a hedge, 0510 a divider of no kind. */
export const CTR_CODES: Codes = {
  "0501": "wall",
  "0502": "fence",
  "0503": "hedge",
  "0510": "fence",
}
/** The DBT's `el_div_ty`: 21 a dividing wall; 17 a fence, 02 a railing, 13 a wire mesh, 03 a divider of no kind; 19 a hedge. */
export const DBT_CODES: Codes = {
  "21": "wall",
  "17": "fence",
  "02": "fence",
  "13": "fence",
  "03": "fence",
  "19": "hedge",
}

/** The name the pinned enclosure layers share (`<key>_recinzioni`). */
export const ENCLOSURES = "recinzioni"

/** Which field of each shapefile source holds its code, what each code is, and its coordinates in local metres: the DBT's are in another projection than the rest. */
const SOURCES = {
  ctr2019: { field: "Cod_CTR", codes: CTR_CODES, encoding: "latin1", place: local },
  ctr2009: { field: "Codice", codes: CTR_CODES, encoding: "latin1", place: local },
  dbt2k: { field: "el_div_ty", codes: DBT_CODES, encoding: "utf8", place: dbtLocal },
} as const

/** How far a line may stray from its vertices, m. */
const TOL = 0.15

/**
 * The line `pts`, each point put in local metres by `place`, as the enclosures of `kind` it makes, cut by `clip`: each
 * file's lines are read and cut before the next's, since every sheet's records at once took the build
 * past its 3 GB (docs/standards/map.md, "Build memory").
 */
const lineOf = (
  kind: EnclosureKind,
  pts: ReadonlyArray<P>,
  place: (p: P) => P,
  clip: Clip,
): Array<SurveyEnclosure> =>
  clip(
    pts.map((p) => {
      const [x, y] = place(p)
      return { x, y }
    }),
  ).flatMap((run) => {
    const line = simplifyLoop(
      run.map(({ x, y }): P => [r1(x), r1(y)]),
      TOL,
    ).filter(([x, y], k, all) => k === 0 || x !== all[k - 1]![0] || y !== all[k - 1]![1])
    return line.length < 2 ? [] : [{ kind, pts: line.flat() }]
  })

/** The enclosures of shapefile source `source` in `dir`, a record two comuni's archives hold read once. */
export const shpEnclosures = (
  dir: string,
  source: keyof typeof SOURCES,
  clip = toPlay,
): Array<SurveyEnclosure> => {
  const { field, codes, encoding, place } = SOURCES[source],
    seen = new Set<string>(),
    out: Array<SurveyEnclosure> = []
  for (const sheet of sheetsOf(dir, ENCLOSURES))
    for (const { attrs, parts } of readShp(join(dir, `${sheet}_${ENCLOSURES}`), encoding)) {
      const kind = codes[attrs[field] ?? ""],
        id = attrs.el_div_id ?? ""
      if (kind === undefined || seen.has(id)) continue
      if (id !== "") seen.add(id)
      for (const part of parts) out.push(...lineOf(kind, part, place, clip))
    }
  return out
}

/** The NC5's enclosures in the parts' folders `dirs` (data/raw/lig/<part>/nc5): its walls but a town's (`mu_div_ty` 06), and its fences. */
export const nc5Enclosures = (
  dirs: ReadonlyArray<string>,
  clip = toPlay,
): Array<SurveyEnclosure> => [
  ...readNc5Lines(dirs, NC5_LINES.walls).flatMap(({ properties, line }) =>
    properties.mu_div_ty === "02" ? lineOf("wall", line, local, clip) : [],
  ),
  ...readNc5Lines(dirs, NC5_LINES.dividers).flatMap(({ line }) =>
    lineOf("fence", line, local, clip),
  ),
]
