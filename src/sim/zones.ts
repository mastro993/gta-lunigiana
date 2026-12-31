/**
 * Where a hit lands on a vehicle's body, its zone: the front, a side, the rear or under it. The
 * audio hears a crash by it (what crumples, what breaks) and the render throws a face's glass by it.
 *
 * @module zones
 */
import type { Descriptor } from "@typeonce/ritmo"
import { Ops } from "@typeonce/ritmo-math"

import type { Impact } from "./schema.ts"
import { VEHICLES, type VehicleModel } from "./vehicles.ts"

/** Where a hit lands on a vehicle's body: its front, a side (the roof too), its rear, or under it (bottoming out after a jump). */
export const ZONES = ["front", "side", "rear", "under"] as const
/** One of `ZONES`. */
export type Zone = (typeof ZONES)[number]

/** The face of a body that struck the ground (`Impact.face`). */
export type Face = NonNullable<Descriptor.Descriptor.Value<typeof Impact>["face"]>
/** The zone of the body a ground hit lands on, by the face that struck: the roof is a side (no bumper, no airbag; the glass goes). */
const FACE_ZONE = {
  under: "under",
  roof: "side",
  side: "side",
  front: "front",
  rear: "rear",
} as const satisfies Record<Face, Zone>

/**
 * The zone of a vehicle of `model` at `pose` a hit at (x, y) lands on: by the `face` that struck,
 * for a ground hit; else by the face of its L × W box the point is nearest in proportion, the
 * front, the rear or a side.
 */
export const zoneOf = (
  model: VehicleModel,
  pose: { readonly x: number; readonly y: number; readonly angle: number },
  x: number,
  y: number,
  face?: Face,
): Zone => {
  if (face !== undefined) return FACE_ZONE[face]
  const { length, width } = VEHICLES[model],
    dx = x - pose.x,
    dy = y - pose.y,
    fx = Ops.cos(pose.angle),
    fy = Ops.sin(pose.angle)
  const along = (dx * fx + dy * fy) / length,
    across = Math.abs(dy * fx - dx * fy) / width
  return along > across ? "front" : -along > across ? "rear" : "side"
}
