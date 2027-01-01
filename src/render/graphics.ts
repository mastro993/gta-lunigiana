/**
 * The graphics settings: the switches the player sets in Settings' Graphics section, the four
 * presets that set them all at once, and the one function that applies a set of switches to the
 * renderer's parts. The player's choice and where it is kept live in `hud/graphics.ts`.
 *
 * A switch never compiles a shader: each one is an input a part already reads every frame (the sky
 * host's shadow decision, which gates the sun shafts' march too, a mesh's `visible`, a uniform a
 * pass or the lit materials branch on, the trails' level, whether the world lays the ground
 * cover, whether the effects host shows and feeds the ambient life). A depth effect's or the
 * bloom's switch also moves the scene target's margin, so `PixelView` resizes its targets on the
 * next frame; the water reflections' and Weather detail's do not.
 *
 * @module render/graphics
 */
import type { Bloom } from "./bloom.ts"
import type { DepthEffects } from "./depth-effects.ts"
import type { Reflections } from "./reflections.ts"
import type { PostUniforms } from "./sky/post.ts"
import type { Splashes } from "./splashes.ts"

/** The Shadows levels, in the order Settings lists them. */
export const SHADOW_LEVELS = ["off", "normal", "sharp"] as const

/** How the sun's shadows are drawn: none (a blob shadow under each actor instead), today's 2048 map, or a 4096 one. */
export type ShadowLevel = (typeof SHADOW_LEVELS)[number]

/** The Weather detail levels, in the order Settings lists them. */
export const WEATHER_DETAIL_LEVELS = ["off", "low", "high"] as const

/** What the weather leaves: nothing; rain splashes on the ground and snow tracks behind wheels; those and spray and dust behind cars. */
export type WeatherDetail = (typeof WEATHER_DETAIL_LEVELS)[number]

/** Every graphics switch, set together by a preset or one by one: Shadows and Weather detail have levels, the effects are on or off. */
export interface GraphicsSwitches {
  readonly shadows: ShadowLevel
  readonly ambientOcclusion: boolean
  readonly edgeHighlights: boolean
  readonly distanceHaze: boolean
  readonly surfaceDetail: boolean
  readonly shine: boolean
  readonly waterReflections: boolean
  readonly weatherDetail: WeatherDetail
  readonly goldenHour: boolean
  readonly bloom: boolean
  readonly sunShafts: boolean
  readonly lampBeams: boolean
  readonly groundCover: boolean
  readonly ambientLife: boolean
}

/** A graphics switch's name. */
export type GraphicsKey = keyof GraphicsSwitches

/** An effect's switch: on or off, a checkbox in Settings. */
export type EffectKey = {
  [K in GraphicsKey]: GraphicsSwitches[K] extends boolean ? K : never
}[GraphicsKey]

const ON_OFF = [false, true] as const

/** Each switch's levels: what a stored choice may hold for it. */
export const GRAPHICS_LEVELS: {
  readonly [K in GraphicsKey]: ReadonlyArray<GraphicsSwitches[K]>
} = {
  shadows: SHADOW_LEVELS,
  ambientOcclusion: ON_OFF,
  edgeHighlights: ON_OFF,
  distanceHaze: ON_OFF,
  surfaceDetail: ON_OFF,
  shine: ON_OFF,
  waterReflections: ON_OFF,
  weatherDetail: WEATHER_DETAIL_LEVELS,
  goldenHour: ON_OFF,
  bloom: ON_OFF,
  sunShafts: ON_OFF,
  lampBeams: ON_OFF,
  groundCover: ON_OFF,
  ambientLife: ON_OFF,
}

/** The switches' names. */
export const GRAPHICS_KEYS = Object.keys(GRAPHICS_LEVELS) as ReadonlyArray<GraphicsKey>

/** The graphics presets' names, in the order Settings lists them, cheapest first. */
export const GRAPHICS_PRESET_IDS = ["low", "medium", "high", "ultra"] as const

/** A graphics preset's name. */
export type GraphicsPresetId = (typeof GRAPHICS_PRESET_IDS)[number]

/** A preset as Settings shows it, and the switches it sets. */
export interface GraphicsPreset {
  readonly label: string
  readonly description: string
  readonly switches: GraphicsSwitches
}

/** The presets, by the switches table in docs/specs/graphics-quality.md. */
export const GRAPHICS_PRESETS: Readonly<Record<GraphicsPresetId, GraphicsPreset>> = {
  low: {
    label: "Low",
    description: "No sun shadows and no extra effects, for a weak computer.",
    switches: {
      shadows: "off",
      ambientOcclusion: false,
      edgeHighlights: false,
      distanceHaze: false,
      surfaceDetail: false,
      shine: false,
      waterReflections: false,
      weatherDetail: "off",
      goldenHour: false,
      bloom: false,
      sunShafts: false,
      lampBeams: false,
      groundCover: false,
      ambientLife: false,
    },
  },
  medium: {
    label: "Medium",
    description: "Sun shadows and the cheap effects; a phone or tablet starts here.",
    switches: {
      shadows: "normal",
      ambientOcclusion: false,
      edgeHighlights: true,
      distanceHaze: true,
      surfaceDetail: true,
      shine: true,
      waterReflections: false,
      weatherDetail: "low",
      goldenHour: true,
      bloom: true,
      sunShafts: false,
      lampBeams: false,
      groundCover: false,
      ambientLife: true,
    },
  },
  high: {
    label: "High",
    description: "Every effect; a computer starts here.",
    switches: {
      shadows: "normal",
      ambientOcclusion: true,
      edgeHighlights: true,
      distanceHaze: true,
      surfaceDetail: true,
      shine: true,
      waterReflections: true,
      weatherDetail: "high",
      goldenHour: true,
      bloom: true,
      sunShafts: true,
      lampBeams: true,
      groundCover: true,
      ambientLife: true,
    },
  },
  ultra: {
    label: "Ultra",
    description: "High with sharper sun shadows, for a strong computer.",
    switches: {
      shadows: "sharp",
      ambientOcclusion: true,
      edgeHighlights: true,
      distanceHaze: true,
      surfaceDetail: true,
      shine: true,
      waterReflections: true,
      weatherDetail: "high",
      goldenHour: true,
      bloom: true,
      sunShafts: true,
      lampBeams: true,
      groundCover: true,
      ambientLife: true,
    },
  },
}

/** A switch's row in Settings: what the player sees at each level (its legend is in index.html). */
interface GraphicsSwitchRow<Level extends string> {
  readonly levels: Readonly<Record<Level, { readonly label: string; readonly description: string }>>
}

/** The Shadows row. */
export const SHADOWS_ROW: GraphicsSwitchRow<ShadowLevel> = {
  levels: {
    off: {
      label: "Off",
      description: "No sun shadows; a soft round shadow under each person, animal and vehicle.",
    },
    normal: {
      label: "Normal",
      description: "Hard sun shadows, 0.3 m a shadow texel at the widest zoom.",
    },
    sharp: {
      label: "Sharp",
      description: "Hard sun shadows, 0.15 m a texel; takes more GPU memory.",
    },
  },
}

/** The Weather detail row. */
export const WEATHER_DETAIL_ROW: GraphicsSwitchRow<WeatherDetail> = {
  levels: {
    off: {
      label: "Off",
      description: "Rain, snow and the roads' dust leave no mark of their own.",
    },
    low: {
      label: "Low",
      description:
        "Rain splashes on the ground, and wheels leave tracks and people footprints in the snow.",
    },
    high: {
      label: "High",
      description:
        "Also spray behind cars on wet roads, dust behind them on unpaved ones, and exhaust and breath in cold air.",
    },
  },
}

/** An effect's row in Settings: its name, what the player sees when it is on, and, for an effect that reads the sun's shadow map, what the row says while Shadows is Off. */
interface EffectRow {
  readonly label: string
  readonly description: string
  readonly withoutShadows?: string
}

/** The effects' rows in Settings, in the spec's order. */
export const EFFECT_ROWS: Readonly<Record<EffectKey, EffectRow>> = {
  ambientOcclusion: {
    label: "Ambient occlusion",
    description:
      "Dark contact under cars and people, at eaves and wall feet, in the gaps between houses.",
  },
  edgeHighlights: {
    label: "Edge highlights",
    description:
      "A light line along roof ridges, wall corners, kerbs and car bodies, beside the dark outlines.",
  },
  distanceHaze: {
    label: "Distance haze",
    description:
      "Ground far behind the focus fades toward the sky's colour, so ridges stand in layers.",
  },
  surfaceDetail: {
    label: "Surface detail",
    description:
      "Tile rows on roofs, courses in stone, worn plaster, the grain of roads and ground, leaf clumps in the crowns.",
  },
  shine: {
    label: "Shine",
    description:
      "The sun and moon sparkle on water, lamps streak on wet roads and squares, the sun glints on cars and in windows.",
  },
  waterReflections: {
    label: "Reflections",
    description:
      "Banks, bridges and houses mirrored in the water, people, cars and lights in wet roads and squares.",
  },
  goldenHour: {
    label: "Golden hour",
    description: "Warmer light at sunrise and sunset, bluer at dusk; noon untouched.",
  },
  bloom: {
    label: "Bloom",
    description:
      "Lamps, lit windows, headlights, signal lamps, fire and lightning spill light round them.",
  },
  sunShafts: {
    label: "Sun shafts",
    description: "The sun through valley fog or hill cloud draws lit and shadowed beams.",
    withoutShadows: "Needs Shadows: the beams are the sun's shadows in the fog.",
  },
  lampBeams: {
    label: "Lamp beams",
    description:
      "At night in rain, snow or fog, headlight cones and street lamps' light show in the air.",
  },
  groundCover: {
    label: "Ground cover",
    description:
      "Grass tufts in meadows and gardens, flowers among them in spring, stones on scree and river gravel.",
  },
  ambientLife: {
    label: "Ambient life",
    description:
      "Leaves falling from the trees in autumn, smoke from the chimneys on cold days, fireflies over the meadows on early-summer nights, and swifts and gulls by day.",
  },
}

/** The effects' switches, in their rows' order. */
export const EFFECT_KEYS = Object.keys(EFFECT_ROWS) as ReadonlyArray<EffectKey>

/**
 * Why effect `key` cannot draw with `switches` (what its row says instead), or undefined when it
 * can: one that reads the sun's shadow map draws nothing with Shadows Off, so Settings disables its
 * switch, which keeps its value for when Shadows is back.
 */
export const whyBlocked = (key: EffectKey, switches: GraphicsSwitches): string | undefined =>
  switches.shadows === "off" ? EFFECT_ROWS[key].withoutShadows : undefined

/** The preset `switches` match (no two presets set them alike), or undefined for a mix set by hand. */
export const presetOf = (switches: GraphicsSwitches): GraphicsPresetId | undefined =>
  GRAPHICS_PRESET_IDS.find((id) =>
    GRAPHICS_KEYS.every((key) => GRAPHICS_PRESETS[id].switches[key] === switches[key]),
  )

/**
 * The parts a set of switches reaches: the sky host (its shadow decision, the sun shafts' march and
 * the lamp beams), the blob shadows, the post pass's effects, its water reflections and its rain
 * splashes, the lit materials' surface detail (`DETAIL_UNIFORMS`) and shine (`SKY_UNIFORMS`), the
 * bloom, the effects host's weather detail (the snow tracks, the spray and dust, and the cold's
 * footprints, exhaust and breath) and ambient life (the falling leaves, the fireflies, the
 * chimneys' smoke and the birds), and the world's ground cover.
 */
interface GraphicsParts {
  readonly sky: { shadowLevel(level: ShadowLevel): void; sunShafts: boolean; lampBeams: boolean }
  readonly blobs: { visible: boolean }
  readonly depthEffects: DepthEffects
  readonly reflections: Reflections
  readonly splashes: Pick<Splashes, "uSplashes">
  readonly post: Pick<PostUniforms, "uDistanceHaze" | "uGoldenHour">
  readonly surfaceDetail: { value: boolean }
  readonly shine: { value: boolean }
  readonly bloom: Pick<Bloom, "uBloom">
  readonly trails: { detail(level: WeatherDetail): void }
  readonly cold: { detail(level: WeatherDetail): void }
  readonly world: { groundCover: boolean }
  readonly life: { show(on: boolean): void }
}

/** Applies `switches` to the parts; the next draw shows them. */
export const applyGraphics = (
  switches: GraphicsSwitches,
  {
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
  }: GraphicsParts,
): void => {
  sky.shadowLevel(switches.shadows)
  sky.sunShafts = switches.sunShafts
  sky.lampBeams = switches.lampBeams
  blobs.visible = switches.shadows === "off"
  depthEffects.uAmbientOcclusion.value = switches.ambientOcclusion
  depthEffects.uEdgeHighlights.value = switches.edgeHighlights
  reflections.uWaterReflections.value = switches.waterReflections
  splashes.uSplashes.value = switches.weatherDetail !== "off"
  trails.detail(switches.weatherDetail)
  cold.detail(switches.weatherDetail)
  post.uDistanceHaze.value = switches.distanceHaze
  post.uGoldenHour.value = switches.goldenHour
  surfaceDetail.value = switches.surfaceDetail
  shine.value = switches.shine
  bloom.uBloom.value = switches.bloom
  world.groundCover = switches.groundCover
  life.show(switches.ambientLife)
}
