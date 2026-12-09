// The speed limits of a line along its length: OSM's `maxspeed` stretches as spans of line speed.
import type { RailLine } from "../map/index.ts"

/** Line speed on a stretch OSM gives no limit, m/s: 80 km/h, rank B on a secondary line such as Lucca–Aulla. */
export const DEFAULT_SPEED = 80 / 3.6
/** A stretch of line speed: from s to s (m), at `v` m/s. */
export interface SpeedSpan {
  readonly from: number
  readonly to: number
  readonly v: number
}

/** The line speed over [start, end] from OSM's limits (km/h): a gap takes the lower of its neighbours, a line with none `DEFAULT_SPEED`. */
export const speedSpans = (
  maxspeed: RailLine["maxspeed"],
  start: number,
  end: number,
): Array<SpeedSpan> => {
  if (maxspeed.length === 0) return [{ from: start, to: end, v: DEFAULT_SPEED }]
  const spans: Array<SpeedSpan> = []
  let at = start
  for (const [i, [from, to, kmh]] of maxspeed.entries()) {
    const v = kmh / 3.6
    if (from > at) {
      const before = i === 0 ? v : Math.min(v, spans.at(-1)!.v)
      spans.push({ from: at, to: from, v: before })
    }
    spans.push({ from: Math.max(at, from), to, v })
    at = to
  }
  if (at < end) spans.push({ from: at, to: end, v: spans.at(-1)!.v })
  spans[0] = { ...spans[0]!, from: start }
  return spans
}
