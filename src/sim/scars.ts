/**
 * What the map has lost for a while, as it is saved: the gaps in its fences and hedges, its felled
 * trees and its burnt ground, each until it mends. Their own module for its size; the rest of the
 * sim takes them from `schema.ts`.
 *
 * @module scars
 */
import { Descriptor } from "@typeonce/ritmo"
import * as v from "valibot"

const finite = v.pipe(v.number(), v.finite())
const integer = v.pipe(v.number(), v.safeInteger())

/** The gaps vehicles and blasts left in fences and hedges, and the trees the blasts felled (`breaches.ts`), in the order they were made, until each mends. Saved. */
export const Breaches = Descriptor.ConstructedResource(
  v.array(
    v.object({
      x: finite,
      y: finite,
      r: finite,
      since: integer,
      trees: v.exactOptional(
        v.array(v.object({ x: finite, y: finite, size: finite, id: integer })),
      ),
    }),
  ),
)("Lunigiana/Breaches")
/**
 * The wildfires (`wildfire.ts`), in cells of 4 m by their place on the map: those burning, each alight from step `lit` to step
 * `out` with the way its fire may still spread past it (`left`, m), and those burnt, which burn no more, until each mends. Saved.
 */
export const Wildfire = Descriptor.ConstructedResource(
  v.object({
    burning: v.array(
      v.object({ i: integer, j: integer, lit: integer, out: integer, left: finite }),
    ),
    burnt: v.array(v.object({ i: integer, j: integer })),
  }),
)("Lunigiana/Wildfire")
/** A Wildfire value. */
export type WildfireValue = Descriptor.Descriptor.Value<typeof Wildfire>
