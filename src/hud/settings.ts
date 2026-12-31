/**
 * The game settings (markup in index.html), in every build: a modal dialog, opened and closed by
 * Esc (`routeOverlayKeys` in hud.ts) or a gamepad's Start (`hud/gamepad.ts`, which also steps
 * through its controls and picks them), opened in mobile mode by the pause button (#hud-pause), and
 * closed by its Resume button. Two sections: Gameplay's vehicle physics preset, chosen through the
 * store the debug menu shares (`hud/handling.ts`), and Graphics' preset, Shadows level, effect
 * checkboxes and Weather detail level, through the graphics store (`hud/graphics.ts`); an effect
 * that cannot draw with the switches set (the sun shafts with Shadows Off, `whyBlocked`) is
 * disabled, and its line says why.
 * While it is open the host pauses the game and leaves the last frame drawn dim behind it
 * (`main.ts`), drawn again on a graphics change.
 *
 * @module hud/settings
 */
import {
  EFFECT_KEYS,
  EFFECT_ROWS,
  GRAPHICS_PRESET_IDS,
  GRAPHICS_PRESETS,
  SHADOW_LEVELS,
  SHADOWS_ROW,
  WEATHER_DETAIL_LEVELS,
  WEATHER_DETAIL_ROW,
  whyBlocked,
} from "../render/graphics.ts"
import { HANDLING_PRESETS, PRESET_IDS } from "../sim/handling.ts"
import type { GraphicsStore } from "./graphics.ts"
import type { HandlingStore } from "./handling.ts"
import { element } from "./title.ts"

/**
 * What a key pressed in the dialog does: Esc cancels its default (the browser closing the dialog itself, which a held-down repeat or
 * Ctrl+Esc would do) and goes on to the window's router, which closes it; any other key stops, so it neither drives nor walks.
 */
export const settingsKey = (event: Pick<KeyboardEvent, "key">): "cancel" | "stop" =>
  event.key === "Escape" ? "cancel" : "stop"

/** Checks the radio of `preset` (none for a mix set by hand: physics knobs or graphics switches) and shows its Custom note only then. */
export const markPreset = (
  radios: ReadonlyArray<{ readonly value: string; checked: boolean }>,
  custom: Pick<HTMLElement, "hidden">,
  preset: string | undefined,
): void => {
  for (const radio of radios) radio.checked = radio.value === preset
  custom.hidden = preset !== undefined
}

/**
 * One row per item in `fieldset` (a radio or a checkbox, its label, and its one-line description), in
 * group `name`; `pick` runs on a change with the input's state (a radio is only ever checked).
 */
const inputRows = <Id extends string>(
  document: Document,
  fieldset: HTMLElement,
  type: "radio" | "checkbox",
  name: string,
  items: ReadonlyArray<{ readonly id: Id; readonly label: string; readonly description: string }>,
  pick: (id: Id, checked: boolean) => void,
): Array<HTMLInputElement> =>
  items.map(({ id, label, description }) => {
    const input = Object.assign(document.createElement("input"), {
      type,
      name,
      id: `${name}-${id}`,
      value: id,
    })
    const line = Object.assign(document.createElement("p"), {
      id: `${input.id}-about`,
      textContent: description,
    })
    input.setAttribute("aria-describedby", line.id)
    input.addEventListener("change", () => pick(id, input.checked))
    const row = Object.assign(document.createElement("div"), { className: "preset" })
    row.append(
      input,
      Object.assign(document.createElement("label"), { htmlFor: input.id, textContent: label }),
      line,
    )
    fieldset.append(row)
    return input
  })

/** Binds the settings to their markup (#settings) and to the stores, closed. A choice applies at once. */
export const makeSettings = (document: Document, store: HandlingStore, graphics: GraphicsStore) => {
  const dialog = element(document, "settings") as HTMLDialogElement
  const radios = inputRows(
    document,
    element(document, "settings-physics"),
    "radio",
    "physics",
    PRESET_IDS.map((id) => ({ id, ...HANDLING_PRESETS[id] })),
    (id) => store.choose(id),
  )
  // A mix of knobs set in the debug menu is no preset: none checked, and the note says so.
  const custom = element(document, "settings-custom")
  const show = () => markPreset(radios, custom, store.preset())
  store.subscribe(show)
  show()
  const quality = inputRows(
    document,
    element(document, "settings-quality"),
    "radio",
    "quality",
    GRAPHICS_PRESET_IDS.map((id) => ({ id, ...GRAPHICS_PRESETS[id] })),
    (id) => graphics.choose(id),
  )
  const shadows = inputRows(
    document,
    element(document, "settings-shadows"),
    "radio",
    "shadows",
    SHADOW_LEVELS.map((id) => ({ id, ...SHADOWS_ROW.levels[id] })),
    (level) => graphics.change("shadows", level),
  )
  const effects = inputRows(
    document,
    element(document, "settings-effects"),
    "checkbox",
    "effects",
    EFFECT_KEYS.map((id) => ({ id, ...EFFECT_ROWS[id] })),
    (key, on) => graphics.change(key, on),
  )
  const weather = inputRows(
    document,
    element(document, "settings-weather"),
    "radio",
    "weather",
    WEATHER_DETAIL_LEVELS.map((id) => ({ id, ...WEATHER_DETAIL_ROW.levels[id] })),
    (level) => graphics.change("weatherDetail", level),
  )
  const qualityCustom = element(document, "settings-quality-custom")
  const effectLines = effects.map((input) => element(document, `${input.id}-about`))
  const showGraphics = () => {
    const switches = graphics.switches()
    markPreset(quality, qualityCustom, graphics.preset())
    for (const radio of shadows) radio.checked = radio.value === switches.shadows
    for (const radio of weather) radio.checked = radio.value === switches.weatherDetail
    for (const [i, key] of EFFECT_KEYS.entries()) {
      const why = whyBlocked(key, switches)
      effects[i]!.checked = switches[key]
      effects[i]!.disabled = why !== undefined
      effectLines[i]!.textContent = why ?? EFFECT_ROWS[key].description
    }
  }
  graphics.subscribe(showGraphics)
  showGraphics()
  const showDialog = (): void => {
    dialog.showModal()
    const focus = radios.find((radio) => radio.checked) ?? radios[0]
    focus?.focus()
  }
  element(document, "settings-resume").addEventListener("click", () => dialog.close())
  // Blurred first, so closing the dialog puts focus back on the page: a key typed on the focused
  // button (Space, the handbrake) would click it again.
  const pause = element(document, "hud-pause")
  pause.addEventListener("click", () => {
    pause.blur()
    if (!dialog.open) showDialog()
  })
  // The game's keyboard listens on the window (`settingsKey`). Keyups go on, so a key held as the dialog opened is released.
  dialog.addEventListener("keydown", (event) => {
    if (settingsKey(event) === "cancel") event.preventDefault()
    else event.stopPropagation()
  })
  return {
    /** Whether the settings are open, by the dialog's `open` attribute (the host pauses the game while they are). */
    open: (): boolean => dialog.open,
    /** Opens the settings, focus on the checked preset (the first when none is), or closes them; the browser puts focus back. */
    toggle: (): void => (dialog.open ? dialog.close() : showDialog()),
    /** Moves the focus `by` controls on, from the last to the first and back; a disabled one is passed over. */
    step: (by: 1 | -1): void => {
      const controls = [
        ...dialog.querySelectorAll<HTMLElement>("input:not(:disabled), button:not(:disabled)"),
      ]
      const at = controls.indexOf(document.activeElement as HTMLElement)
      // From nowhere, the first control on or the last back.
      controls.at((at < 0 && by < 0 ? by : at + by) % controls.length)?.focus()
    },
    /** Works the control in focus, as a click on it does. */
    pick: (): void => {
      const focus = document.activeElement
      if (dialog.contains(focus)) (focus as HTMLElement).click()
    },
  }
}
