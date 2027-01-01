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
  type WeatherDetail,
  whyBlocked,
} from "../graphics.ts"
import { makeReflections } from "../reflections.ts"
import { makePost } from "../sky/post.ts"
import { makeSplashes } from "../splashes.ts"

test("each preset sets the spec's column: Shadows Low off, Medium and High normal, Ultra sharp; Weather detail Low off, Medium low, High and Ultra high; ambient occlusion, sun shafts, lamp beams, water reflections and ground cover from High; edge highlights, distance haze, surface detail, shine, golden hour, bloom and ambient life from Medium", () => {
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
      surfaceDetail: [false, true, true, true],
      shine: [false, true, true, true],
      waterReflections: [false, false, true, true],
      weatherDetail: ["off", "low", "high", "high"],
      goldenHour: [false, true, true, true],
      bloom: [false, true, true, true],
      sunShafts: [false, false, true, true],
      lampBeams: [false, false, true, true],
      groundCover: [false, false, true, true],
      ambientLife: [false, true, true, true],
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
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.high.switches, weatherDetail: "low" }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.medium.switches, weatherDetail: "off" }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.high.switches, groundCover: false }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.medium.switches, groundCover: true }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.medium.switches, ambientLife: false }), undefined)
  assert.equal(presetOf({ ...GRAPHICS_PRESETS.low.switches, ambientLife: true }), undefined)
  assert.equal(
    presetOf({ ...GRAPHICS_PRESETS.high.switches, shadows: "soft" as ShadowLevel }),
    undefined,
  )
})

test("applying the switches hands the Shadows level, the sun shafts and the lamp beams to the sky host, shows the blob shadows only with Shadows off, sets the post pass's effects, its water reflections, the materials' surface detail and shine and the bloom, turns the rain splashes on from Weather detail Low, hands its level to the trails and the cold, tells the world whether to lay the ground cover, and shows the ambient life or hides it", () => {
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
    surfaceDetail = { value: false },
    shine = { value: false },
    bloom = makeBloom(),
    splashes = makeSplashes(),
    details: Array<WeatherDetail> = [],
    chills: Array<WeatherDetail> = [],
    trails = { detail: (level: WeatherDetail) => void details.push(level) },
    cold = { detail: (level: WeatherDetail) => void chills.push(level) },
    world = { groundCover: false },
    life = { on: false, show: (on: boolean) => void (life.on = on) }
  const apply = (switches: GraphicsSwitches) => {
    applyGraphics(switches, {
      sky,
      blobs,
      depthEffects,
      reflections,
      splashes,
      post,
      surfaceDetail,
      shine,
      bloom,
      trails,
      cold,
      world,
      life,
    })
    return [
      blobs.visible,
      depthEffects.uAmbientOcclusion.value,
      depthEffects.uEdgeHighlights.value,
      post.uDistanceHaze.value,
      post.uGoldenHour.value,
      surfaceDetail.value,
      shine.value,
      bloom.uBloom.value,
      sky.sunShafts,
      sky.lampBeams,
      reflections.uWaterReflections.value,
      splashes.uSplashes.value,
      world.groundCover,
      life.on,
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
        surfaceDetail: true,
        shine: true,
        waterReflections: true,
        weatherDetail: "off",
        goldenHour: false,
        bloom: true,
        sunShafts: true,
        lampBeams: false,
        groundCover: true,
        ambientLife: true,
      }),
      apply({
        shadows: "normal",
        ...effects,
        ambientOcclusion: false,
        distanceHaze: false,
        surfaceDetail: false,
        shine: true,
        waterReflections: false,
        weatherDetail: "low",
        goldenHour: true,
        bloom: false,
        sunShafts: false,
        lampBeams: true,
        groundCover: false,
        ambientLife: false,
      }),
      apply({
        shadows: "sharp",
        ...effects,
        distanceHaze: true,
        surfaceDetail: true,
        shine: false,
        waterReflections: true,
        weatherDetail: "high",
        goldenHour: true,
        bloom: true,
        sunShafts: true,
        lampBeams: true,
        groundCover: true,
        ambientLife: true,
      }),
    ],
    [
      [true, true, false, true, false, true, true, true, true, false, true, false, true, true],
      [false, false, true, false, true, false, true, false, false, true, false, true, false, false],
      [false, true, true, true, true, true, false, true, true, true, true, true, true, true],
    ],
  )
  assert.deepEqual(levels, ["off", "normal", "sharp"])
  assert.deepEqual(details, ["off", "low", "high"])
  assert.deepEqual(chills, ["off", "low", "high"])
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
