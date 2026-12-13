// The LiDAR sheets `pick-canopy` keeps for a part's canopy gaps: the cartoteca's sheets in the
// chain's order (`byPriority`), each kept when its footprint holds a gap pixel no earlier sheet's
// holds, as the chain's LiDAR step fills a pixel from the first sheet that measures it
// (`canopy-sources.ts`); and the manifest's list after a pick (`pickedThenListed`).
import { TILE } from "../sim/map/kinds.ts"
import { PIXEL, SIDE } from "./canopy.ts"
import { fillPolygon } from "./geometry.ts"
import type { LidarPair } from "./manifest.ts"

/** One lot's sheet in the cartoteca's LiDAR index, its footprint in local metres. */
export interface LidarSheet {
  readonly sheet: string
  readonly lot: string
  readonly year: number
  /** Surveyed for MATTM (lots 006 and 007, CC BY-SA 3.0 IT), not for Regione Toscana (CC BY 4.0). */
  readonly mattm: boolean
  /** Its polygons, each its outer ring then its holes, flat [x0, y0, x1, y1…]. */
  readonly polygons: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>
}

/** The chain's order: Regione Toscana's lots before MATTM's, newer flights first, then by lot and sheet. */
const byPriority = (a: LidarSheet, b: LidarSheet): number =>
  Number(a.mattm) - Number(b.mattm) ||
  b.year - a.year ||
  a.lot.localeCompare(b.lot) ||
  a.sheet.localeCompare(b.sheet)

/** A tile's gaps: 1 for each pixel the pinned canopy lacks (`lackingPixels`), 0 elsewhere. */
export interface TileGaps {
  readonly i: number
  readonly j: number
  readonly gaps: Uint8Array
}

/**
 * The sheets, in the chain's order, whose footprints hold a pixel of `tiles`' gaps no earlier
 * sheet's holds, each with how many it holds first, and the gap pixels none holds.
 */
export const pickSheets = (
  sheets: ReadonlyArray<LidarSheet>,
  tiles: ReadonlyArray<TileGaps>,
): {
  readonly picks: ReadonlyArray<{ readonly sheet: LidarSheet; readonly pixels: number }>
  readonly left: number
} => {
  const open = tiles.map(({ i, j, gaps }) => ({ i, j, gaps: gaps.slice() }))
  const block = { c0: 0, r0: 0, cols: SIDE, rows: SIDE }
  const picks = sheets.toSorted(byPriority).flatMap((sheet) => {
    let pixels = 0
    for (const rings of sheet.polygons) {
      const outer = rings[0]!,
        xs = outer.filter((_, k) => k % 2 === 0),
        ys = outer.filter((_, k) => k % 2 === 1)
      const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
      for (const { i, j, gaps } of open) {
        if (TILE * (i + 1) < x0 || TILE * i > x1 || TILE * (j + 1) < y0 || TILE * j > y1) continue
        fillPolygon(rings, TILE * i, TILE * j, PIXEL, block, (k) => {
          if (gaps[k] === 0) return
          gaps[k] = 0
          pixels++
        })
      }
    }
    return pixels === 0 ? [] : [{ sheet, pixels }]
  })
  return { picks, left: open.reduce((n, { gaps }) => n + gaps.reduce((m, g) => m + g, 0), 0) }
}

/**
 * The manifest's `canopyLidar` after a pick: the picks, in the chain's order, then each sheet
 * `listed` before that is not among them, which so fills only what no pick measures.
 */
export const pickedThenListed = (
  picks: ReadonlyArray<LidarPair>,
  listed: ReadonlyArray<LidarPair>,
): Array<LidarPair> => [...picks, ...listed.filter(({ dsm }) => !picks.some((p) => p.dsm === dsm))]
