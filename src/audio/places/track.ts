/**
 * The railway as it sounds: where the rails clack (at the switches, wherever a piece of track the
 * line does not run on, a loop or a siding, meets it: the running track is long welded rail, with
 * no joints between), its tight curves (where the wheels squeal), and how a train in a tunnel
 * reaches the open air (by its portals). Any line of `MAP.railway` the same way; the switches and
 * the curves are found on the first query.
 *
 * @module audio/places/track
 */
import { MAP } from "../../sim/map/index.ts"
import { type Line, LINES, linesNear, pointAt, type TrackPoint } from "../../sim/rail/lines.ts"
import { TRAINS, type TrainModel } from "../../sim/rail/models.ts"
import { bogieOffsets, CURVE } from "../synth/rail.ts"

/** A piece's end this near a line lies on it, m: shared vertices are bit-identical on the map's grid. */
const ON = 0.05

let switches: ReadonlyArray<ReadonlyArray<number>> | undefined

/** Each line's switches by s: where an end of a `MAP.rail` piece the line does not run on lies on the line. */
const switchesOf = (line: number): ReadonlyArray<number> => {
  switches ??= LINES.map((l) => {
    const runs = new Set(l.runs.map((run) => run.key)),
      found: Array<number> = []
    for (const [index, piece] of MAP.rail.entries()) {
      if (runs.has(index)) continue
      for (const k of [0, piece.z.length - 1]) {
        const near = linesNear(piece.pts[2 * k]!, piece.pts[2 * k + 1]!, ON).find(
          (p) => p.line === l.index,
        )
        if (near !== undefined) found.push(near.s)
      }
    }
    return found.sort((a, b) => a - b)
  })
  return switches[line] ?? []
}

/**
 * The s of `line`'s switches from `lo` to `hi`, m: the only gaps in its rails. RFI lays running track as long welded rail (its
 * design manual, RFI DTC SI M AR 01 001, as Italferr's designs for the Pontremolese quote it), and the Lucca–Aulla's renewal from
 * Fornaci di Barga to Aulla was welded in 2015 (Il Tirreno, 10 August 2015), so between its switches a line has no joints; its
 * glued insulated joints, where they are, are left out.
 */
export const switchesBetween = (line: number, lo: number, hi: number): Array<number> =>
  switchesOf(line).filter((s) => s >= lo && s <= hi)

/**
 * A curve's radius is measured over points this far either side, m. The CTR draws a curve with a vertex every 12–21 m turning
 * 2–5.5°: over 40 m either side (the map's own curvature check, `src/sim/map/__tests__/rail.map-test.ts`) a single vertex turning
 * 6.3° between Pontremoli and Filattiera read 272 m, where 80 m either side read about 410.
 */
const CHORD = 60
/**
 * The lines are read every `STEP` m for their tight curves: runs under the squeal's onset, `CURVE.onset` m, with gaps under `GAP`
 * m between them bridged.
 */
const STEP = 2,
  GAP = 20
/**
 * A run this long or longer is a curve, m: longer than any train's bogies stand apart (17 m on the ATR 220), so a train holds its
 * squeal unbroken from one bogie to the next. A shorter run would squeal in one burst for each bogie.
 */
const LEAST =
  STEP +
  Math.max(
    ...(Object.keys(TRAINS) as Array<TrainModel>).flatMap((model) => {
      const at = bogieOffsets(model)
      return at.slice(1).map((o, i) => o - at[i]!)
    }),
  )

/** The radius of the circle through points a, b and c, m (Infinity on a straight). */
const circleRadius = (a: TrackPoint, b: TrackPoint, c: TrackPoint): number => {
  const area2 = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
  return area2 < 1e-9
    ? Infinity
    : (Math.hypot(b.x - a.x, b.y - a.y) *
        Math.hypot(c.x - b.x, c.y - b.y) *
        Math.hypot(c.x - a.x, c.y - a.y)) /
        (2 * area2)
}

/** A tight curve along a line: from and to s, m, and its radius where it is tightest, m (its ends ease toward the onset). */
interface Curve {
  readonly from: number
  readonly to: number
  readonly radius: number
}

/** `track`'s tight curves by s: its points every `STEP` m, each one's radius through those `CHORD` m either side. */
const findCurves = (track: Line): ReadonlyArray<Curve> => {
  const points = Array.from({ length: Math.floor(track.length / STEP) + 1 }, (_, i) =>
      pointAt(track, i * STEP),
    ),
    reach = CHORD / STEP,
    found: Array<Curve> = []
  let run: { from: number; to: number; radius: number } | undefined
  const close = () => {
    if (run !== undefined && run.to - run.from >= LEAST) found.push(run)
    run = undefined
  }
  for (let i = reach; i < points.length - reach; i++) {
    const s = i * STEP,
      r = circleRadius(points[i - reach]!, points[i]!, points[i + reach]!)
    if (r >= CURVE.onset) {
      if (run !== undefined && s - run.to >= GAP) close()
      continue
    }
    run ??= { from: s, to: s, radius: r }
    run.to = s
    run.radius = Math.min(run.radius, r)
  }
  close()
  return found
}

/** Each line's tight curves, found on its first query. */
const curves = new Map<number, ReadonlyArray<Curve>>()

/**
 * The radius of the tight curve `line` is on at s, m: one radius all through it, so a train's wheels squeal through it unbroken;
 * Infinity off one, or off the line.
 */
export const curveAt = (line: number, s: number): number => {
  const track = LINES[line]
  if (track === undefined) return Infinity
  let found = curves.get(line)
  if (found === undefined) curves.set(line, (found = findCurves(track)))
  return found.find((c) => s >= c.from && s <= c.to)?.radius ?? Infinity
}

/** A tunnel's mouth as a source deep inside it reaches it: where (x, y, the rail head's z), and how far in along the track the source is, m. */
export interface Portal {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly depth: number
}

/** The portals of the tunnel s on `line` lies in (none out of one), each with the source's depth from it. */
export const portalsOf = (line: number, s: number): ReadonlyArray<Portal> => {
  const track = LINES[line],
    tunnel = track?.tunnels.find((t) => s >= t.from && s <= t.to)
  if (track === undefined || tunnel === undefined) return []
  return [tunnel.from, tunnel.to].map((at) => {
    const { x, y, z } = pointAt(track, at)
    return { x, y, z, depth: Math.abs(s - at) }
  })
}
