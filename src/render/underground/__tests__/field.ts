// The earth section's field (src/render/underground/section.ts) as the lit programs read it, for the
// tests of it and of when it opens.
import { DataUtils } from "three"

import { SECTION_UNIFORMS } from "../section.ts"

/** The field's texel nearest map (x, y): terrain over the section, distance outside the walls, the section's render height, and whether its line is in the tunnel there; and the texel's middle. */
export const read = (x: number, y: number) => {
  const { uSection, uSectionAt } = SECTION_UNIFORMS,
    { width, data } = uSection.value.image,
    { x: west, y: top, z: base, w } = uSectionAt.value,
    side = 1 / w / width,
    i = Math.floor((x - west) / side),
    j = Math.floor((-y - top) / side),
    at = (c: number) => DataUtils.fromHalfFloat((data as Uint16Array)[4 * (j * width + i) + c]!)
  return {
    cover: at(0),
    out: at(1),
    level: at(2) + base,
    inside: at(3) === 1,
    x: west + (i + 0.5) * side,
    y: -(top + (j + 0.5) * side),
  }
}
