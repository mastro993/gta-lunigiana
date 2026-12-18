import assert from "node:assert/strict"
import { test } from "node:test"

import { makeBloom } from "../bloom.ts"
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
import { makePost } from "../sky/post.ts"

test("each preset sets the spec's column: Shadows Low off, Medium and High normal, Ultra sharp; ambient occlusion from High; edge highlights, distance haze, shine, golden hour and bloom from Medium", () => {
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
      shine: [false, true, true, true],
      goldenHour: [false, true, true, true],
      bloom: [false, true, true, true],
    },
  )
})

test("a set of switches names the one preset it matches, and a mix none", () => {
  for (const id of GRAPHICS_PRESET_IDS) assert.equal(presetOf(GRAPHICS_PRESETS[id].switches), id)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.medium.switches, edgeHighlights: false }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.low.switches, ambientOcclusion: true }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.high.switches, goldenHour: false }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.medium.switches, shine: false }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.medium.switches, bloom: false }), undefined)
  assert.equal(
    presetOf({ ...GRAPHICS_PRESETS.high.switches, shadows: "soft" as ShadowLevel }),
    undefined,
  )
})

test("applying the switches hands the Shadows level to the sky host, shows the blob shadows only with it off, and sets the post pass's effects, the materials' shine and the bloom", () => {
  const levels: Array<ShadowLevel> = [],
    blobs = { visible: false },
    sky = { shadowLevel: (level: ShadowLevel) => void levels.push(level) },
    depthEffects = makeDepthEffects(),
    post = makePost(),
    shine = { value: false },
    bloom = makeBloom()
  const apply = (switches: GraphicsSwitches) => {
    applyGraphics(switches, { sky, blobs, depthEffects, post, shine, bloom })
    return [
      blobs.visible,
      depthEffects.uAmbientOcclusion.value,
      depthEffects.uEdgeHighlights.value,
      post.uDistanceHaze.value,
      post.uGoldenHour.value,
      shine.value,
      bloom.uBloom.value,
    ]
  }
  const effects = { ambientOcclusion: true, edgeHighlights: true }
  assert.deepEqual(
    [
      apply({
        shadows: "off",
        ...effects,
        edgeHighlights: false,
        distanceHaze: true,
        shine: true,
        goldenHour: false,
        bloom: true,
      }),
      apply({
        shadows: "normal",
        ...effects,
        ambientOcclusion: false,
        distanceHaze: false,
        shine: true,
        goldenHour: true,
        bloom: false,
      }),
      apply({
        shadows: "sharp",
        ...effects,
        distanceHaze: true,
        shine: false,
        goldenHour: true,
        bloom: true,
      }),
    ],
    [
      [true, true, false, true, false, true, true],
      [false, false, true, false, true, true, false],
      [false, true, true, true, true, false, true],
    ],
  )
  assert.deepEqual(levels, ["off", "normal", "sharp"])
})
