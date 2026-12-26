import assert from "node:assert/strict"
import { test } from "node:test"

import { makeCombatCaptions } from "../combat-captions.ts"

const rig = (storage: Pick<Storage, "getItem" | "setItem">) => {
  const caption = { hidden: true, textContent: "" }
  const toggle = Object.assign(new EventTarget(), { checked: false })
  const document = {
    getElementById: (id: string) => (id === "hud-combat-caption" ? caption : toggle),
  } as unknown as Pick<Document, "getElementById">
  let audioTime = 0
  return {
    caption,
    toggle,
    choose(checked: boolean) {
      toggle.checked = checked
      toggle.dispatchEvent(new Event("change"))
    },
    time: (seconds: number) => (audioTime = seconds),
    ...makeCombatCaptions(document, storage, () => audioTime),
  }
}

test("the subtitle choice survives reloads in both directions", () => {
  const entries = new Map<string, string>()
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  }
  const first = rig(storage)
  assert.equal(first.toggle.checked, false)
  first.choose(true)
  const next = rig(storage)
  assert.equal(next.toggle.checked, true)
  next.choose(false)
  assert.equal(rig(storage).toggle.checked, false)
})

test("blocked storage keeps subtitles usable and captions follow audio time across a pause", () => {
  const blocked = () => {
    throw new Error("storage unavailable")
  }
  const game = rig({ getItem: blocked, setItem: blocked })
  game.choose(true)
  game.show("Fatti sotto!", 0.25, 1)
  game.update()
  assert.equal(game.caption.hidden, true)
  game.time(0.25)
  game.update()
  assert.equal(game.caption.textContent, "Fatti sotto!")
  game.update()
  assert.equal(game.caption.hidden, false, "no audio time passed while paused")
  game.time(1.25)
  game.update()
  assert.equal(game.caption.hidden, true)
})
