/**
 * The player's graphics choice, the store Settings' Graphics section sets: it applies the switches
 * at once, keeps the choice in localStorage for the next load, and tells the section when it
 * changes. A first launch, or a choice it cannot read, starts at the device's preset.
 *
 * @module hud/graphics
 */
import {
  GRAPHICS_KEYS,
  GRAPHICS_LEVELS,
  GRAPHICS_PRESET_IDS,
  GRAPHICS_PRESETS,
  type GraphicsKey,
  type GraphicsPresetId,
  type GraphicsSwitches,
  presetOf,
} from "../render/graphics.ts"

/** The localStorage entry, as JSON: a preset's name while the switches match it, else the switches. */
const STORED = "gta-lunigiana/graphics"

/** Whether `name` names a preset (not merely a property every object has, like "toString"). */
const isPresetId = (name: string): name is GraphicsPresetId =>
  (GRAPHICS_PRESET_IDS as ReadonlyArray<string>).includes(name)

/** What the store holds: the switches and the preset the player chose, while they still match it. */
interface Choice {
  readonly preset: GraphicsPresetId | undefined
  readonly switches: GraphicsSwitches
}

/** `switches` with the preset they match, the first of `preferred` first (`presetOf`). */
const named = (
  switches: GraphicsSwitches,
  ...preferred: ReadonlyArray<GraphicsPresetId | undefined>
): Choice => ({ preset: presetOf(switches, ...preferred), switches })

/** The choice in stored `text`, which is untrusted: a known preset's name is that preset; an object's switches each fall back to `device`'s when unknown or of the wrong kind; anything else is `device`. */
const parse = (text: string | null, device: GraphicsPresetId): Choice => {
  const fallback = { preset: device, switches: GRAPHICS_PRESETS[device].switches }
  let data: unknown
  try {
    data = JSON.parse(text ?? "null")
  } catch {
    return fallback
  }
  if (typeof data === "string")
    return isPresetId(data) ? { preset: data, switches: GRAPHICS_PRESETS[data].switches } : fallback
  if (typeof data !== "object" || data === null || Array.isArray(data)) return fallback
  const switches: Record<GraphicsKey, unknown> = { ...fallback.switches }
  for (const key of GRAPHICS_KEYS) {
    const value: unknown = (data as Record<string, unknown>)[key]
    if ((GRAPHICS_LEVELS[key] as ReadonlyArray<unknown>).includes(value)) switches[key] = value
  }
  return named(switches as GraphicsSwitches, device)
}

/** What the store needs: the device's preset for a first launch, where to keep the choice, and how to apply the switches. */
export interface GraphicsHost {
  readonly device: GraphicsPresetId
  readonly storage: Pick<Storage, "getItem" | "setItem">
  readonly apply: (switches: GraphicsSwitches) => void
}

/** The store: the stored choice (else the device's preset), applied at once. */
export const makeGraphicsStore = ({ device, storage, apply }: GraphicsHost) => {
  // Storage throws where the browser blocks it, or when it is full: then the choice lasts until a reload.
  const load = () => {
    try {
      return storage.getItem(STORED)
    } catch {
      return null
    }
  }
  const keep = (text: string) => {
    try {
      storage.setItem(STORED, text)
    } catch {}
  }
  const listeners: Array<() => void> = []
  let choice = parse(load(), device)
  apply(choice.switches)
  /** Sets `next`, applies and stores it, and tells the listeners. */
  const put = (next: Choice) => {
    choice = next
    apply(choice.switches)
    keep(JSON.stringify(choice.preset ?? choice.switches))
    for (const listener of listeners) listener()
  }
  return {
    switches: (): GraphicsSwitches => choice.switches,
    /** The preset the switches match, or undefined for a mix set by hand (Custom). */
    preset: (): GraphicsPresetId | undefined => choice.preset,
    /** Sets every switch to `preset`'s. */
    choose: (preset: GraphicsPresetId): void =>
      put({ preset, switches: GRAPHICS_PRESETS[preset].switches }),
    /** Sets switch `key` to `level`, named by the preset still chosen, else the device's, else the cheapest that matches. */
    change: <K extends GraphicsKey>(key: K, level: GraphicsSwitches[K]): void =>
      put(named({ ...choice.switches, [key]: level }, choice.preset, device)),
    /** Calls `listener` after every change, so an open Settings shows it. */
    subscribe: (listener: () => void): void => void listeners.push(listener),
  }
}

/** The player's graphics: the switches, their preset, and the ways to change them. */
export type GraphicsStore = ReturnType<typeof makeGraphicsStore>
