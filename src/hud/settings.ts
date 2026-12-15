/**
 * The game settings (markup in index.html), in every build: a modal dialog, opened and closed by
 * Esc (`routeOverlayKeys` in hud.ts), opened in mobile mode by the pause button (#hud-pause), and
 * closed by its Resume button. Two sections: Gameplay's vehicle physics preset, chosen through the
 * store the debug menu shares (`hud/handling.ts`), and Graphics' preset and switches, through the
 * graphics store (`hud/graphics.ts`). While it is open the host pauses the game and leaves the last
 * frame drawn dim behind it (`main.ts`), drawn again on a graphics change.
 *
 * @module hud/settings
 */
import {
  GRAPHICS_PRESET_IDS,
  GRAPHICS_PRESETS,
  SHADOW_LEVELS,
  SHADOWS_ROW,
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

/** One radio row per item in `fieldset` (radio, label, and its one-line description), in group `name`; `pick` runs on a choice. */
const radioRows = <Id extends string>(
  document: Document,
  fieldset: HTMLElement,
  name: string,
  items: ReadonlyArray<{ readonly id: Id; readonly label: string; readonly description: string }>,
  pick: (id: Id) => void,
): Array<HTMLInputElement> =>
  items.map(({ id, label, description }) => {
    const radio = Object.assign(document.createElement("input"), {
      type: "radio",
      name,
      id: `${name}-${id}`,
      value: id,
    })
    const line = Object.assign(document.createElement("p"), {
      id: `${radio.id}-about`,
      textContent: description,
    })
    radio.setAttribute("aria-describedby", line.id)
    radio.addEventListener("change", () => pick(id))
    const row = Object.assign(document.createElement("div"), { className: "preset" })
    row.append(
      radio,
      Object.assign(document.createElement("label"), { htmlFor: radio.id, textContent: label }),
      line,
    )
    // Before the Custom note, which stays last.
    fieldset.insertBefore(row, fieldset.querySelector(":scope > p"))
    return radio
  })

/** Binds the settings to their markup (#settings) and to the stores, closed. A choice applies at once. */
export const makeSettings = (document: Document, store: HandlingStore, graphics: GraphicsStore) => {
  const dialog = element(document, "settings") as HTMLDialogElement
  const radios = radioRows(
    document,
    element(document, "settings-physics"),
    "physics",
    PRESET_IDS.map((id) => ({ id, ...HANDLING_PRESETS[id] })),
    (id) => store.choose(id),
  )
  // A mix of knobs set in the debug menu is no preset: none checked, and the note says so.
  const custom = element(document, "settings-custom")
  const show = () => markPreset(radios, custom, store.preset())
  store.subscribe(show)
  show()
  const quality = radioRows(
    document,
    element(document, "settings-quality"),
    "quality",
    GRAPHICS_PRESET_IDS.map((id) => ({ id, ...GRAPHICS_PRESETS[id] })),
    (id) => graphics.choose(id),
  )
  const shadows = radioRows(
    document,
    element(document, "settings-shadows"),
    "shadows",
    SHADOW_LEVELS.map((id) => ({ id, ...SHADOWS_ROW.levels[id] })),
    (level) => graphics.change("shadows", level),
  )
  const qualityCustom = element(document, "settings-quality-custom")
  const showGraphics = () => {
    markPreset(quality, qualityCustom, graphics.preset())
    for (const radio of shadows) radio.checked = radio.value === graphics.switches().shadows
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
    /** Whether the settings are open (the host pauses the game while they are). */
    open: (): boolean => dialog.open,
    /** Opens the settings, focus on the checked preset (the first when none is), or closes them; the browser puts focus back. */
    toggle: (): void => (dialog.open ? dialog.close() : showDialog()),
  }
}
