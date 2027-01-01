/** The fixtures the birds' quick and long tests fly them with. */
import { Matrix4, Vector3 } from "three"

import { terrainZ } from "../../../sim/map/ground.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { topOf } from "../../buildings/recipes.ts"
import { zOf } from "../../ground.ts"
import { residentAround } from "../../testing.ts"
import type { Birds } from "../birds.ts"
import type { Flock } from "../flight.ts"

/** UTC second of `hour` (Rome time) on `month`/`day` 2026. */
export const at = (month: number, day: number, hour: number): number =>
  utcFromRome(daysFromCivil(2026, month, day) * DAY + hour * 3600)
/** 10 June, within the hour before sunset (21:02). */
export const EVENING = at(6, 10, 20.25)
/** Sarzana's and Pontremoli's old centres, Marinella's beach and the Magra's mouth. */
export const SARZANA = { x: -13453, y: -5452 },
  PONTREMOLI = { x: -19795, y: 24090 },
  MARINELLA = { x: -9071, y: -12860 },
  MOUTH = { x: -11290, y: -12680 }
/** Villages on steep hillsides: Marciaso, Monzone Alto and the one at (-2205, 1540). */
export const STEEP = [
  { x: -4185, y: -1635 },
  { x: -20, y: -300 },
  { x: -2205, y: 1540 },
]
// The birds come from up to 290 m off, and their leader sees the roofs ahead.
residentAround([SARZANA, PONTREMOLI, MARINELLA, MOUTH, ...STEEP], 380)

/** A repeatable stream of draws. */
export const draws = (seed = 7): (() => number) => {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/** What a flight is flown in, each unset the fair evening's. */
export interface Setting {
  readonly t?: number
  readonly from?: number
  readonly rain?: number
  readonly wind?: number
  readonly still?: boolean
}

/** Flies `birds` round the player standing at `spot` for `seconds` at 60 frames a second, calling `seen` after each; returns the last frame's sim time. */
export const fly = (
  birds: Birds,
  spot: { readonly x: number; readonly y: number },
  seconds: number,
  { t = EVENING, from = 0, rain = 0, wind = 1, still = false }: Setting = {},
  seen: (now: number) => void = () => {},
): number => {
  birds.gather(spot.x, spot.y)
  const z = terrainZ(spot.x, spot.y)
  for (let f = 0; f <= seconds * 60; f++) {
    const now = from + f / 60
    birds.frame(spot, t, { precip: rain }, { x: wind, y: 0 }, z, still)
    birds.update(now)
    seen(now)
  }
  return from + seconds
}

/** Each bird of `flock` as drawn: its matrix, and where it is, map x, y and m a.s.l. */
export const drawn = ({ mesh }: Flock) =>
  Array.from({ length: mesh.count }, (_, k) => {
    const matrix = new Matrix4()
    mesh.getMatrixAt(k, matrix)
    const p = new Vector3().setFromMatrixPosition(matrix)
    return { matrix, x: p.x, y: -p.z, z: zOf(p.y) }
  })

/** The top of the ground and of every roof whose box lies within `r` m of (x, y), m a.s.l. */
export const roofAt = (x: number, y: number, r: number): number => {
  let top = terrainZ(x, y)
  buildingsIn(x - r, y - r, x + r, y + r, (_, b, [x0, y0, x1, y1]) => {
    if (x0 <= x + r && x1 >= x - r && y0 <= y + r && y1 >= y - r) top = Math.max(top, zOf(topOf(b)))
  })
  return top
}
