import assert from "node:assert/strict"
import { test } from "node:test"

import { makeDepthEffects } from "../depth-effects.ts"
import {
  applyGraphics,
  GRAPHICS_KEYS,
  GRAPHICS_PRESET_IDS,
  GRAPHICS_PRESETS,
  type GraphicsSwitches,
  presetOf,
  type ShadowLevel,
} from "../graphics.ts"

test("each preset sets the spec's column: Shadows Low off, Medium and High normal, Ultra sharp; ambient occlusion from High; edge highlights from Medium", () => {
  assert.deepEqual(
    Object.fromEntries(
      GRAPHICS_KEYS.map((key) => [
        key,
        GRAPHICS_PRESET_IDS.map((id) => GRAPHICS_PRESETS[id].switches[key]),
      ]),
    ),
    {
      shadows: ["off", "normal", "normal", "sharp"],
      ambientOcclusion: [false, false, true, true],
      edgeHighlights: [false, true, true, true],
    },
  )
})

test("a set of switches names the one preset it matches, and a mix none", () => {
  for (const id of GRAPHICS_PRESET_IDS) assert.equal(presetOf(GRAPHICS_PRESETS[id].switches), id)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.medium.switches, edgeHighlights: false }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.low.switches, ambientOcclusion: true }), undefined)
  assert.equal(
    presetOf({ ...GRAPHICS_PRESETS.high.switches, shadows: "soft" as ShadowLevel }),
    undefined,
  )
})

test("applying the switches hands the Shadows level to the sky host, shows the blob shadows only with it off, and sets the post pass's effects", () => {
  const levels: Array<ShadowLevel> = [],
    blobs = { visible: false },
    sky = { shadowLevel: (level: ShadowLevel) => void levels.push(level) },
    depthEffects = makeDepthEffects()
  const apply = (switches: GraphicsSwitches) => {
    applyGraphics(switches, { sky, blobs, depthEffects })
    return [blobs.visible, depthEffects.uAmbientOcclusion.value, depthEffects.uEdgeHighlights.value]
  }
  assert.deepEqual(
    [
      apply({ shadows: "off", ambientOcclusion: false, edgeHighlights: true }),
      apply({ shadows: "normal", ambientOcclusion: true, edgeHighlights: false }),
      apply({ shadows: "sharp", ambientOcclusion: true, edgeHighlights: true }),
    ],
    [
      [true, false, true],
      [false, true, false],
      [false, true, true],
    ],
  )
  assert.deepEqual(levels, ["off", "normal", "sharp"])
})
