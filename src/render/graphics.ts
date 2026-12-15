/**
 * The graphics settings: the switches the player sets in Settings' Graphics section, the four
 * presets that set them all at once, and the one function that applies a set of switches to the
 * renderer's parts. The player's choice and where it is kept live in `hud/graphics.ts`.
 *
 * A switch never compiles a shader: each one is an input a part already reads every frame (the sky
 * host's shadow decision, a mesh's `visible`), so changing it behind the dialog or in play costs no
 * hitch.
 *
 * @module render/graphics
 */

/** The Shadows levels, in the order Settings lists them. */
export const SHADOW_LEVELS = ["off", "normal", "sharp"] as const

/** How the sun's shadows are drawn: none (a blob shadow under each actor instead), today's 2048 map, or a 4096 one. */
export type ShadowLevel = (typeof SHADOW_LEVELS)[number]

/** Every graphics switch, set together by a preset or one by one. */
export interface GraphicsSwitches {
  readonly shadows: ShadowLevel
}

/** A graphics switch's name. */
export type GraphicsKey = keyof GraphicsSwitches

/** Each switch's levels: what a stored choice may hold for it. */
export const GRAPHICS_LEVELS: {
  readonly [K in GraphicsKey]: ReadonlyArray<GraphicsSwitches[K]>
} = { shadows: SHADOW_LEVELS }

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
    switches: { shadows: "off" },
  },
  medium: {
    label: "Medium",
    description: "Sun shadows and the cheap effects; a phone or tablet starts here.",
    switches: { shadows: "normal" },
  },
  high: {
    label: "High",
    description: "Every effect; a computer starts here.",
    switches: { shadows: "normal" },
  },
  ultra: {
    label: "Ultra",
    description: "High with sharper sun shadows, for a strong computer.",
    switches: { shadows: "sharp" },
  },
}

/** A switch's row in Settings: its name and what the player sees at each level. */
export interface GraphicsSwitchRow<Level extends string> {
  readonly label: string
  readonly levels: Readonly<Record<Level, { readonly label: string; readonly description: string }>>
}

/** The Shadows row. */
export const SHADOWS_ROW: GraphicsSwitchRow<ShadowLevel> = {
  label: "Shadows",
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

/** Whether `a` and `b` set every switch alike. */
const same = (a: GraphicsSwitches, b: GraphicsSwitches): boolean =>
  GRAPHICS_KEYS.every((key) => a[key] === b[key])

/** The preset `switches` match: `chosen` while they match it (Medium and High may set them alike), else the first, cheapest first; undefined for a mix set by hand. */
export const presetOf = (
  switches: GraphicsSwitches,
  chosen?: GraphicsPresetId,
): GraphicsPresetId | undefined =>
  chosen !== undefined && same(GRAPHICS_PRESETS[chosen].switches, switches)
    ? chosen
    : GRAPHICS_PRESET_IDS.find((id) => same(GRAPHICS_PRESETS[id].switches, switches))

/** The parts a set of switches reaches: the sky host's shadow decision and the blob shadows. */
export interface GraphicsParts {
  readonly sky: { shadowLevel(level: ShadowLevel): void }
  readonly blobs: { visible: boolean }
}

/** Applies `switches` to the parts; the next draw shows them. */
export const applyGraphics = (switches: GraphicsSwitches, { sky, blobs }: GraphicsParts): void => {
  sky.shadowLevel(switches.shadows)
  blobs.visible = switches.shadows === "off"
}
