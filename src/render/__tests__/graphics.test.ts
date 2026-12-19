import assert from "node:assert/strict"
import { test } from "node:test"

import { makeBloom } from "../bloom.ts"
import { makeDepthEffects } from "../depth-effects.ts"
import {
  applyGraphics,
  EFFECT_KEYS,
  GRAPHICS_KEYS,
  GRAPHICS_PRESET_IDS,
  GRAPHICS_PRESETS,
  type GraphicsSwitches,
  presetOf,
  type ShadowLevel,
  whyBlocked,
} from "../graphics.ts"
import { makeReflections } from "../reflections.ts"
import { makePost } from "../sky/post.ts"

test("each preset sets the spec's column: Shadows Low off, Medium and High normal, Ultra sharp; ambient occlusion, sun shafts, lamp beams and water reflections from High; edge highlights, distance haze, shine, golden hour and bloom from Medium", () => {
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
      waterReflections: [false, false, true, true],
      goldenHour: [false, true, true, true],
      bloom: [false, true, true, true],
      sunShafts: [false, false, true, true],
      lampBeams: [false, false, true, true],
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
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.medium.switches, sunShafts: true }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.high.switches, lampBeams: false }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.high.switches, waterReflections: false }), undefined)
  assert.equal(
    presetOf({ ...GRAPHICS_PRESETS.high.switches, shadows: "soft" as ShadowLevel }),
    undefined,
  )
})

test("applying the switches hands the Shadows level, the sun shafts and the lamp beams to the sky host, shows the blob shadows only with Shadows off, and sets the post pass's effects, its water reflections, the materials' shine and the bloom", () => {
  const levels: Array<ShadowLevel> = [],
    blobs = { visible: false },
    sky = {
      shadowLevel: (level: ShadowLevel) => void levels.push(level),
      sunShafts: false,
      lampBeams: false,
    },
    depthEffects = makeDepthEffects(),
    reflections = makeReflections(),
    post = makePost(),
    shine = { value: false },
    bloom = makeBloom()
  const apply = (switches: GraphicsSwitches) => {
    applyGraphics(switches, { sky, blobs, depthEffects, reflections, post, shine, bloom })
    return [
      blobs.visible,
      depthEffects.uAmbientOcclusion.value,
      depthEffects.uEdgeHighlights.value,
      post.uDistanceHaze.value,
      post.uGoldenHour.value,
      shine.value,
      bloom.uBloom.value,
      sky.sunShafts,
      sky.lampBeams,
      reflections.uWaterReflections.value,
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
        waterReflections: true,
        goldenHour: false,
        bloom: true,
        sunShafts: true,
        lampBeams: false,
      }),
      apply({
        shadows: "normal",
        ...effects,
        ambientOcclusion: false,
        distanceHaze: false,
        shine: true,
        waterReflections: false,
        goldenHour: true,
        bloom: false,
        sunShafts: false,
        lampBeams: true,
      }),
      apply({
        shadows: "sharp",
        ...effects,
        distanceHaze: true,
        shine: false,
        waterReflections: true,
        goldenHour: true,
        bloom: true,
        sunShafts: true,
        lampBeams: true,
      }),
    ],
    [
      [true, true, false, true, false, true, true, true, false, true],
      [false, false, true, false, true, true, false, false, true, false],
      [false, true, true, true, true, false, true, true, true, true],
    ],
  )
  assert.deepEqual(levels, ["off", "normal", "sharp"])
})

test("with Shadows Off the Sun shafts switch is blocked, so Settings disables it and says it needs Shadows, and no other effect is; with Normal or Sharp none is", () => {
  const blocked = (switches: GraphicsSwitches) =>
    EFFECT_KEYS.filter((key) => whyBlocked(key, switches) !== undefined)
  const off = { ...GRAPHICS_PRESETS.high.switches, shadows: "off" } as const
  assert.deepEqual(blocked(off), ["sunShafts"])
  assert.match(whyBlocked("sunShafts", off)!, /^Needs Shadows/)
  assert.deepEqual(blocked(GRAPHICS_PRESETS.low.switches), ["sunShafts"], "Low has Shadows Off")
  assert.deepEqual(blocked(GRAPHICS_PRESETS.high.switches), [])
  assert.deepEqual(blocked(GRAPHICS_PRESETS.ultra.switches), [])
})
