// The sidewalks OSM draws along a road's bridge as ways of their own but does not tag `bridge`
// (issue #300): on the deck's OSM layer, beside it within its walkers' reach, they run on the deck.
// Read as paths at grade they were laid from one end's ground to the other's over whatever the
// bridge crosses, as ground: Cesena's 744630906 and 626755394, along Via Ponte Uso's bridge
// (53601607), one 10 m over the street under it, which lifted whoever walked in under its edge, one
// down into the valley and up again onto the deck.
import { footReach, isDrivable } from "../sim/map/kinds.ts"
import { lifted } from "./chains.ts"
import type { RoadF } from "./features.ts"
import {
  arcLengths,
  boxesMeet,
  grownBox,
  lineBox,
  nearestAlong,
  pointAt,
  r1,
  type V,
} from "./geometry.ts"

/** How far apart a path is read along a deck, m. */
const STEP = 0.25
/** A vertex this near a cut takes it, m, so no piece is a stub. */
const SNAP = 1

/** The first and last arc lengths along `path` between which it runs beside `deck`, abeam of it all the way, where that is half the deck's length or more. */
const besideOf = (path: RoadF, deck: RoadF): readonly [number, number] | undefined => {
  const reach = footReach(deck.cls, deck.w) + path.w / 2
  if (!boxesMeet(lineBox(path.pts), grownBox(lineBox(deck.pts), reach))) return undefined
  const arc = arcLengths(path.pts),
    end = arc.at(-1)!,
    arcDeck = arcLengths(deck.pts),
    long = arcDeck.at(-1)!,
    n = Math.max(1, Math.ceil(end / STEP))
  let from: number | undefined
  for (let q = 0; q <= n + 1; q++) {
    const at = (end * q) / n,
      { x, y } = pointAt(path.pts, arc, at),
      { d, s } = nearestAlong(deck.pts, arcDeck, x, y)
    if (q <= n && d <= reach && s > 0 && s < long) from ??= at
    else if (from !== undefined) {
      const to = (end * (q - 1)) / n
      if (to - from >= long / 2) return [from, to]
      from = undefined
    }
  }
  return undefined
}

/** `path` with its stretch from arc length `from` to `to` a bridge, cut there but at a vertex within SNAP of a cut; each cut is a vertex both pieces share. Whole where both cuts take one vertex. */
const bridged = (path: RoadF, from: number, to: number): Array<RoadF> => {
  const arc = arcLengths(path.pts),
    pts: Array<V> = [...path.pts]
  /** The index in `pts` of the cut at `at`, a vertex put there when none is near. */
  const cut = (at: number): number => {
    const near = arc.findIndex((s) => Math.abs(s - at) <= SNAP)
    if (near >= 0) return near
    const { x, y } = pointAt(path.pts, arcLengths(path.pts), at),
      k = arc.findIndex((s) => s > at)
    pts.splice(k, 0, { x, y, id: `deck:${path.id}:${r1(x)},${r1(y)}` })
    arc.splice(k, 0, at)
    return k
  }
  const a = cut(from),
    b = cut(to)
  if (a === b) return [path]
  return [
    ...(a > 0 ? [{ ...path, pts: pts.slice(0, a + 1) }] : []),
    { ...path, bridge: true as const, pts: pts.slice(a, b + 1) },
    ...(b < pts.length - 1 ? [{ ...path, pts: pts.slice(b) }] : []),
  ]
}

/** `roads`, each path or steps at grade that runs beside a road's bridge on the bridge's own OSM layer over the ground's a bridge there. */
export const deckSidewalks = (roads: ReadonlyArray<RoadF>): Array<RoadF> => {
  const decks = roads.filter((r) => r.bridge === true && isDrivable(r.cls))
  /** `path` cut along `deck` where it runs beside it. */
  const along = (path: RoadF, deck: RoadF): Array<RoadF> => {
    const beside = lifted(path) || deck.layer !== path.layer ? undefined : besideOf(path, deck)
    return beside === undefined ? [path] : bridged(path, ...beside)
  }
  return roads.flatMap((r) =>
    (r.cls !== "path" && r.cls !== "steps") || (r.layer ?? 0) <= 0
      ? [r]
      : decks.reduce((pieces, deck) => pieces.flatMap((p) => along(p, deck)), [r]),
  )
}
