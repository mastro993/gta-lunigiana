// A DTM's cells as its sampler reads them, for the tests of its row spans (dtm.test.ts,
// dtm-tiles.test.ts).
import type { DtmData } from "../dtm.ts"

/** The height, dm, of cell (c, r) of `dtm`, through its `drawn` spans: its row's span's nearest past it. */
export const cellHeight = (
  { dm, drawn: { base, lo, hi } }: DtmData,
  c: number,
  r: number,
): number => dm[base[r]! + Math.min(hi[r]!, Math.max(lo[r]!, c))]!
