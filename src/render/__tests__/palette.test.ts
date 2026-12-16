import assert from "node:assert/strict"
import { test } from "node:test"

import { Color } from "three"

import { PALETTE } from "../palette.ts"

test("the woods' canopies measured on the orthophotos are forest scaled in linear light by their ratios over the chestnut woods", () => {
  // The ratios their comments give (r, g, b): forest is the chestnut woods' own colour, the reference.
  const measured = {
    beech: [0.82, 0.79, 0.57],
    pine: [0.59, 0.58, 0.86],
    olive: [1.9, 1.44, 1.81],
    conifer: [0.82, 0.76, 0.83],
    poplar: [1.06, 1.1, 1.11],
    willow: [1.07, 1.14, 1.12],
  } as const
  for (const [kind, [r, g, b]] of Object.entries(measured)) {
    const scaled = new Color(PALETTE.forest).multiply(new Color(r, g, b)).getHex()
    assert.equal(
      PALETTE[kind as keyof typeof measured].toString(16),
      scaled.toString(16),
      `${kind}: forest × (${r}, ${g}, ${b})`,
    )
  }
})
