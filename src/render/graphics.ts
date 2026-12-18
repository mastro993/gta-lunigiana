/**
 * The graphics settings: the switches the player sets in Settings' Graphics section, the four
 * presets that set them all at once, and the one function that applies a set of switches to the
 * renderer's parts. The player's choice and where it is kept live in `hud/graphics.ts`.
 *
 * A switch never compiles a shader: each one is an input a part already reads every frame (the sky
 * host's shadow decision, a mesh's `visible`, a uniform a pass or the lit materials branch on). A
 * depth effect's or the bloom's switch also moves the scene target's margin, so `PixelView` resizes
 * its targets on the next frame.
 *
 * @module render/graphics
 */
import type { Bloom } from "./bloom.ts"
import type { DepthEffects } from "./depth-effects.ts"
import type { PostUniforms } from "./sky/post.ts"

/** The Shadows levels, in the order Settings lists them. */
export const SHADOW_LEVELS = ["off", "normal", "sharp"] as const

/** How the sun's shadows are drawn: none (a blob shadow under each actor instead), today's 2048 map, or a 4096 one. */
export type ShadowLevel = (typeof SHADOW_LEVELS)[number]

/** Every graphics switch, set together by a preset or one by one: Shadows has levels, the effects are on or off. */
export interface GraphicsSwitches {
  readonly shadows: ShadowLevel
  readonly ambientOcclusion: boolean
  readonly edgeHighlights: boolean
  readonly distanceHaze: boolean
  readonly shine: boolean
  readonly goldenHour: boolean
  readonly bloom: boolean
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
  shine: ON_OFF,
  goldenHour: ON_OFF,
  bloom: ON_OFF,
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
      shine: false,
      goldenHour: false,
      bloom: false,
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
      shine: true,
      goldenHour: true,
      bloom: true,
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
      shine: true,
      goldenHour: true,
      bloom: true,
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
      shine: true,
      goldenHour: true,
      bloom: true,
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

/** The effects' rows in Settings, in the spec's order: the name and what the player sees when it is on. */
export const EFFECT_ROWS: Readonly<
  Record<EffectKey, { readonly label: string; readonly description: string }>
> = {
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
  shine: {
    label: "Shine",
    description:
      "The sun and moon sparkle on water, lamps streak on wet roads, the sun glints on cars.",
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
}

/** The effects' switches, in their rows' order. */
export const EFFECT_KEYS = Object.keys(EFFECT_ROWS) as ReadonlyArray<EffectKey>

/** The preset `switches` match (no two presets set them alike), or undefined for a mix set by hand. */
export const presetOf = (switches: GraphicsSwitches): GraphicsPresetId | undefined =>
  GRAPHICS_PRESET_IDS.find((id) =>
    GRAPHICS_KEYS.every((key) => GRAPHICS_PRESETS[id].switches[key] === switches[key]),
  )

/**
 * The parts a set of switches reaches: the sky host's shadow decision, the blob shadows, the post
 * pass's effects, the lit materials' shine (`SKY_UNIFORMS.uShine`) and the bloom.
 */
interface GraphicsParts {
  readonly sky: { shadowLevel(level: ShadowLevel): void }
  readonly blobs: { visible: boolean }
  readonly depthEffects: DepthEffects
  readonly post: Pick<PostUniforms, "uDistanceHaze" | "uGoldenHour">
  readonly shine: { value: boolean }
  readonly bloom: Pick<Bloom, "uBloom">
}

/** Applies `switches` to the parts; the next draw shows them. */
export const applyGraphics = (
  switches: GraphicsSwitches,
  { sky, blobs, depthEffects, post, shine, bloom }: GraphicsParts,
): void => {
  sky.shadowLevel(switches.shadows)
  blobs.visible = switches.shadows === "off"
  depthEffects.uAmbientOcclusion.value = switches.ambientOcclusion
  depthEffects.uEdgeHighlights.value = switches.edgeHighlights
  post.uDistanceHaze.value = switches.distanceHaze
  post.uGoldenHour.value = switches.goldenHour
  shine.value = switches.shine
  bloom.uBloom.value = switches.bloom
}
