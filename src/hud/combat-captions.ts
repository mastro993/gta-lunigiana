import { element } from "./title.ts"

/** Shows the exact Italian line for the duration of its audible playback. */
export const makeCombatCaptions = (document: Document) => {
  const caption = element(document, "hud-combat-caption")
  const toggle = element(document, "settings-combat-captions") as HTMLInputElement
  let start: ReturnType<typeof setTimeout> | undefined
  let end: ReturnType<typeof setTimeout> | undefined
  const hide = () => {
    clearTimeout(start)
    clearTimeout(end)
    caption.hidden = true
    caption.textContent = ""
  }
  toggle.addEventListener("change", hide)
  return (line: string, delay: number, seconds: number) => {
    hide()
    if (!toggle.checked) return
    start = setTimeout(() => {
      caption.hidden = false
      caption.textContent = line
      end = setTimeout(hide, seconds * 1000)
    }, delay * 1000)
  }
}
