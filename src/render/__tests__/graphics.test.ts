import assert from "node:assert/strict"
import { test } from "node:test"

import { makeDepthEffects } from "../depth-effects.ts"
import { makeDither } from "../dither.ts"
import {
  applyGraphics,
  GRAPHICS_KEYS,
  GRAPHICS_PRESET_IDS,
  GRAPHICS_PRESETS,
  type GraphicsSwitches,
  presetOf,
  type ShadowLevel,
} from "../graphics.ts"
import { makeSkyEffects } from "../sky/sky-effects.ts"

test("each preset sets the spec's column: Shadows Low off, Medium and High normal, Ultra sharp; ambient occlusion from High; edge highlights, distance haze, golden hour and smooth gradients from Medium", () => {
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
      distanceHaze: [false, true, true, true],
      goldenHour: [false, true, true, true],
      smoothGradients: [false, true, true, true],
    },
  )
})

test("a set of switches names the one preset it matches, and a mix none", () => {
  for (const id of GRAPHICS_PRESET_IDS) assert.equal(presetOf(GRAPHICS_PRESETS[id].switches), id)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.medium.switches, edgeHighlights: false }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.low.switches, ambientOcclusion: true }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.high.switches, goldenHour: false }), undefined)
  assert.equal(
    presetOf({ ...GRAPHICS_PRESETS.high.switches, shadows: "soft" as ShadowLevel }),
    undefined,
  )
})

test("applying the switches hands the Shadows level to the sky host, shows the blob shadows only with it off, and sets the post pass's effects", () => {
  const levels: Array<ShadowLevel> = [],
    blobs = { visible: false },
    sky = { shadowLevel: (level: ShadowLevel) => void levels.push(level) },
    depthEffects = makeDepthEffects(),
    skyEffects = makeSkyEffects(),
    dither = makeDither()
  const apply = (switches: GraphicsSwitches) => {
    applyGraphics(switches, { sky, blobs, depthEffects, skyEffects, dither })
    return [
      blobs.visible,
      depthEffects.uAmbientOcclusion.value,
      depthEffects.uEdgeHighlights.value,
      skyEffects.uDistanceHaze.value,
      skyEffects.uGoldenHour.value,
      dither.uSmoothGradients.value,
    ]
  }
  const off = {
    ambientOcclusion: false,
    edgeHighlights: false,
    distanceHaze: false,
    goldenHour: false,
    smoothGradients: false,
  }
  assert.deepEqual(
    [
      apply({ ...off, shadows: "off", edgeHighlights: true, goldenHour: true }),
      apply({
        ...off,
        shadows: "normal",
        ambientOcclusion: true,
        distanceHaze: true,
        smoothGradients: true,
      }),
      apply({
        shadows: "sharp",
        ambientOcclusion: true,
        edgeHighlights: true,
        distanceHaze: true,
        goldenHour: true,
        smoothGradients: true,
      }),
    ],
    [
      [true, false, true, false, true, false],
      [false, true, false, true, false, true],
      [false, true, true, true, true, true],
    ],
  )
  assert.deepEqual(levels, ["off", "normal", "sharp"])
})
