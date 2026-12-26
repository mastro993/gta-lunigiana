import { element, set } from "./title.ts"

const STORED = "gta-lunigiana/combat-captions"

/** Shows the exact Italian line for the duration of its audible playback. */
export const makeCombatCaptions = (
  document: Pick<Document, "getElementById">,
  storage: Pick<Storage, "getItem" | "setItem">,
  now: () => number,
) => {
  const caption = element(document, "hud-combat-caption")
  const toggle = element(document, "settings-combat-captions") as HTMLInputElement
  let active: { line: string; start: number; end: number } | undefined
  try {
    toggle.checked = storage.getItem(STORED) === "true"
  } catch {
    toggle.checked = false
  }
  const update = () => {
    const time = now()
    if (active !== undefined && time >= active.end) active = undefined
    const text = toggle.checked && active !== undefined && time >= active.start ? active.line : ""
    if (caption.hidden !== (text === "")) caption.hidden = text === ""
    set(caption, text)
  }
  toggle.addEventListener("change", () => {
    update()
    try {
      storage.setItem(STORED, String(toggle.checked))
    } catch {
      // Unavailable or full storage leaves the choice in effect until reload.
    }
  })
  return {
    show: (line: string, delay: number, seconds: number) => {
      const start = now() + delay
      active = { line, start, end: start + seconds }
    },
    update,
  }
}
