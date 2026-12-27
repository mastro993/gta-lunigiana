import assert from "node:assert/strict"
import { test } from "node:test"

import { Color } from "three"

import { PALETTE } from "../palette.ts"

/** Asserts that each colour of `measured` is `reference` scaled in linear light by its ratio (r, g, b). */
const assertScaled = (
  reference: "forest" | "roofTile" | "asphaltWorn",
  measured: Partial<Record<keyof typeof PALETTE, readonly [number, number, number]>>,
) => {
  for (const [kind, [r, g, b]] of Object.entries(measured)) {
    const scaled = new Color(PALETTE[reference]).multiply(new Color(r, g, b)).getHex()
    assert.equal(
      PALETTE[kind as keyof typeof PALETTE].toString(16),
      scaled.toString(16),
      `${kind}: ${reference} × (${r}, ${g}, ${b})`,
    )
  }
}

test("the woods' canopies measured on the orthophotos are forest scaled in linear light by their ratios over the chestnut woods", () => {
  // The ratios their comments give (r, g, b): forest is the chestnut woods' own colour, the reference.
  assertScaled("forest", {
    beech: [0.82, 0.79, 0.57],
    pine: [0.59, 0.58, 0.86],
    olive: [1.9, 1.44, 1.81],
    conifer: [0.82, 0.76, 0.83],
    poplar: [1.06, 1.1, 1.11],
    willow: [1.07, 1.14, 1.12],
  })
})

test("the roofs measured on the orthophotos are roofTile scaled by their ratios over Monzone's roofs, and the grey ones asphaltWorn by theirs over the asphalt", () => {
  assertScaled("roofTile", {
    tileOld: [0.68, 0.73, 0.78],
    tileNew: [1.33, 1.21, 1.1],
    tileWorn: [0.79, 0.86, 0.93],
  })
  assertScaled("asphaltWorn", {
    slab: [0.76, 0.7, 0.75],
    slabLight: [1.14, 1.1, 1.17],
    metalRoof: [1.71, 1.7, 1.63],
    roofTar: [0.71, 0.68, 0.68],
    roofGravel: [1.8, 1.75, 1.52],
  })
})
