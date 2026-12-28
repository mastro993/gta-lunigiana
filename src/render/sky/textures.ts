/**
 * Float textures as tables: the lit programs read the lamps and the bodies that shade them texel by
 * texel (`texelFetch`).
 *
 * @module render/sky/textures
 */
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from "three"

/** A `width` × `height` table of four floats a texel, every one `fill`. */
export const dataTexture = (width: number, height: number, fill = 0): DataTexture => {
  const data = new Float32Array(4 * width * height).fill(fill),
    t = new DataTexture(data, width, height, RGBAFormat, FloatType)
  t.minFilter = t.magFilter = NearestFilter
  t.needsUpdate = true
  return t
}

/** `texture`'s floats, to write; set its `needsUpdate` after. */
export const floatsOf = (texture: DataTexture): Float32Array => texture.image.data as Float32Array
