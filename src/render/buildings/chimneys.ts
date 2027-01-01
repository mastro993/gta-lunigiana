/**
 * Where a building's chimneys stand: beside its ridge, at places its id draws. The drawing
 * (`details.ts`) and the smoke (`render/ambient-life/chimney-smoke`) both read `chimneysOf`, so a
 * plume always rises from its cap.
 *
 * @module render/buildings/chimneys
 */
import { hash01 } from "../../sim/hash.ts"
import type { Building } from "../../sim/map/index.ts"
import type { Look } from "./materials.ts"
import type { Roof, Wing } from "./roofs.ts"

/** What a building's id draws of its chimneys, apart from its details' (`details.ts`) and its look's (`recipes.ts`). */
const DRAW = { place: 41, side: 42 } as const

/** A chimney: half its stack's and its cap's width, its height over the ridge, its cap's, and how far off the ridge it stands, m. */
export const CHIMNEY = { stack: 0.35, cap: 0.5, over: 0.7, lid: 0.25, off: 0.8 } as const
/** Ridge kept from a gable to a chimney's middle, m. */
const GABLE = 0.9

/** A chimney of a building: its middle (map x, y), the way its ridge runs, and the render y of its foot, under the roof, and of its cap's underside and top. */
export interface Chimney {
  readonly x: number
  readonly y: number
  readonly ux: number
  readonly uy: number
  readonly foot: number
  readonly cap: number
  readonly top: number
}

/** A ridge chimneys stand beside: from `from` m along (ux, uy) from (cx, cy), `run` m long, between slopes `pitch` m a metre, which stand `w` m in from their walls. */
interface Ridge {
  readonly cx: number
  readonly cy: number
  readonly ux: number
  readonly uy: number
  readonly from: number
  readonly run: number
  readonly pitch: number
  readonly w: number
}

/** The ridge of `wing`, kept from its ends: by its depth from a hip, by GABLE from a gable. */
const wingRidge = ({ cx, cy, ux, uy, l, w, pitch, ends }: Wing): Ridge => {
  const kept = ends.map((end) => (end === "hip" ? w : GABLE)) as [number, number],
    run = 2 * l - kept[0] - kept[1]
  return { cx, cy, ux, uy, from: run > 0 ? -l + kept[0] : (kept[0] - kept[1]) / 2, run, pitch, w }
}

/** The ridge of `roof` its chimneys stand beside: its first wing's, or a hipped outline's highest; none on a roof of another form. */
const ridgeOf = (roof: Roof): Ridge | undefined => {
  if (roof.form === "hip" || roof.form === "gable") return wingRidge(roof.wings[0]!)
  if (roof.form !== "skeleton") return undefined
  const { ax, ay, ux, uy, len } = roof.peak
  return { cx: ax, cy: ay, ux, uy, from: 0, run: len, pitch: roof.pitch, w: roof.rise / roof.pitch }
}

/** The chimneys of `b`, drawn as `look`: as many as its look has, none on an annex or on a roof with no ridge. */
export const chimneysOf = (
  b: Building,
  { eave, roof, chimneys: count }: Look,
): ReadonlyArray<Chimney> => {
  const ridge = b.annexOf === undefined && count > 0 ? ridgeOf(roof) : undefined
  if (ridge === undefined) return []
  const { cx, cy, ux, uy, from, run, pitch, w } = ridge,
    off = Math.min(CHIMNEY.off, w / 3),
    high = eave + pitch * w
  return Array.from({ length: count }, (_, k) => {
    const at = (k + 0.15 + 0.7 * hash01(b.id, k, DRAW.place)) / count,
      u = run > 0 ? from + run * at : from,
      v = hash01(b.id, k, DRAW.side) < 0.5 ? off : -off,
      cap = high + CHIMNEY.over
    return {
      x: cx + ux * u - uy * v,
      y: cy + uy * u + ux * v,
      ux,
      uy,
      // Under the lowest slope round it.
      foot: high - pitch * 2 * (off + CHIMNEY.cap),
      cap,
      top: cap + CHIMNEY.lid,
    }
  })
}
