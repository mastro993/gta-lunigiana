/**
 * The birds' shapes: a swift and a gull, a few flat faces each, nose along +x and right wing along
 * +z, the wings raised so that scaling the shape's height swings them (`flight.ts`).
 *
 * @module render/ambient-life/bird-shapes
 */
import { BufferGeometry, Color, Float32BufferAttribute } from "three"

/** The birds' colours (TUNED on the previews), sRGB. Not in the palette, which the map build reads. */
const HEX = { swift: 0x2b2522, white: 0xf4f3ee, grey: 0xb4bcc4, tip: 0x26272a } as const

/** A corner: along the body, up and to the right, m. */
type Corner = readonly [number, number, number]
/** A face of the right half: three corners and its colour (sRGB hex); the left half mirrors it. */
type Face = readonly [Corner, Corner, Corner, number]

/** A bird of `faces`, each mirrored to the left and drawn on both sides. */
const birdShape = (faces: ReadonlyArray<Face>): BufferGeometry => {
  const position: Array<number> = [],
    color: Array<number> = [],
    tint = new Color()
  for (const [a, b, c, hex] of faces) {
    tint.setHex(hex)
    for (const side of [1, -1])
      for (const corners of [
        [a, b, c],
        [a, c, b],
      ])
        for (const [x, y, z] of corners) {
          position.push(x, y, side * z)
          color.push(tint.r, tint.g, tint.b)
        }
  }
  const shape = new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(position, 3))
    .setAttribute("color", new Float32BufferAttribute(color, 3))
  shape.computeVertexNormals()
  return shape
}

/**
 * A swift, sooty all over: a 0.5 m span (a real one's 0.38) on a body and wings over twice a
 * real one's breadth, so they still draw 4 texels or more across, the wings a sickle swept back from the wrist.
 */
export const swiftShape = (): BufferGeometry => {
  const dark = HEX.swift
  return birdShape([
    [[0.17, 0, 0], [0, 0.15, 0], [0.02, 0, 0.06], dark],
    [[0, 0.15, 0], [-0.2, 0, 0.05], [0.02, 0, 0.06], dark],
    [[0, 0.15, 0], [-0.13, 0, 0], [-0.2, 0, 0.05], dark],
    [[0.15, 0, 0.02], [0.14, 0.07, 0.13], [-0.13, 0, 0.02], dark],
    [[0.14, 0.07, 0.13], [-0.12, 0.08, 0.15], [-0.13, 0, 0.02], dark],
    [[0.14, 0.07, 0.13], [-0.2, 0.15, 0.25], [-0.12, 0.08, 0.15], dark],
  ])
}

/** A gull's span, m: a yellow-legged gull's own. At the 4–8 texels a swift draws at it read as litter on the sand. */
const GULL_SPAN = 1.3

/** A gull: white, its back and wings pale grey, black at the tips, the wings bent at the wrist; its corners are shares of its span. */
export const gullShape = (): BufferGeometry => {
  const { white, grey, tip } = HEX
  return birdShape([
    [[0.23, 0, 0], [0.04, 0.08, 0], [0.04, 0, 0.07], white],
    [[0.04, 0.08, 0], [-0.23, 0, 0.05], [0.04, 0, 0.07], white],
    [[0.04, 0.08, 0], [-0.23, 0, 0], [-0.23, 0, 0.05], white],
    [[0.12, 0.04, 0.03], [0.15, 0.15, 0.23], [-0.1, 0.04, 0.03], grey],
    [[0.15, 0.15, 0.23], [-0.05, 0.15, 0.25], [-0.1, 0.04, 0.03], grey],
    [[0.15, 0.15, 0.23], [0.05, 0.155, 0.38], [-0.05, 0.15, 0.25], grey],
    [[0.05, 0.155, 0.38], [-0.09, 0.13, 0.5], [-0.05, 0.15, 0.25], tip],
  ]).scale(GULL_SPAN, GULL_SPAN, GULL_SPAN)
}
