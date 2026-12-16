import assert from "node:assert/strict"
import { test } from "node:test"

import {
  GRAPHICS_PRESETS,
  type GraphicsPresetId,
  type GraphicsSwitches,
} from "../../render/graphics.ts"
import { makeGraphicsStore } from "../graphics.ts"

const STORED = "gta-lunigiana/graphics"

/** A store on a device that starts at `device`, over a fake localStorage holding `stored`; what it applies is collected in `applied`. */
const fakes = (stored: string | null = null, device: GraphicsPresetId = "high") => {
  const applied: Array<GraphicsSwitches> = [],
    items = new Map<string, string>()
  if (stored !== null) items.set(STORED, stored)
  const store = makeGraphicsStore({
    device,
    storage: {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, value),
    },
    apply: (switches) => void applied.push(switches),
  })
  return { store, applied, stored: () => items.get(STORED) }
}

test("a first launch starts at the device's preset (Medium on a coarse pointer, High on a fine one), applies it and stores nothing", () => {
  for (const device of ["medium", "high"] as const) {
    const { store, applied, stored } = fakes(null, device)
    assert.deepEqual(
      [store.preset(), store.switches(), applied, stored()],
      [device, GRAPHICS_PRESETS[device].switches, [GRAPHICS_PRESETS[device].switches], undefined],
    )
  }
})

test("choosing a preset applies its switches, stores its name, tells every listener, and a reload keeps it", () => {
  const { store, applied, stored } = fakes()
  let told = 0
  store.subscribe(() => told++)
  store.choose("low")
  assert.deepEqual(
    [store.preset(), applied.at(-1), stored(), told],
    ["low", GRAPHICS_PRESETS.low.switches, JSON.stringify("low"), 1],
  )
  assert.equal(fakes(stored()).store.preset(), "low")
})

test("Medium and High share their switches today, and each keeps its own name across a reload", () => {
  const { store, stored } = fakes(null, "medium")
  store.choose("high")
  assert.deepEqual([store.preset(), stored()], ["high", JSON.stringify("high")])
  assert.equal(fakes(stored(), "medium").store.preset(), "high")
})

// Every Shadows level is some preset's, so Custom (no preset checked, the switches stored) waits for a second switch (slice 3).
test("a switch set by hand names the preset still chosen while its switches match, else the device's, else the cheapest that matches, and stores that name", () => {
  // Ultra lowered to Normal shadows: High on a computer, Medium on a phone.
  for (const device of ["high", "medium"] as const) {
    const { store, applied, stored } = fakes(null, device)
    store.choose("ultra")
    store.change("shadows", "normal")
    assert.deepEqual(applied.at(-1), { shadows: "normal" })
    assert.deepEqual([store.preset(), stored()], [device, JSON.stringify(device)])
  }
  const { store } = fakes(null, "ultra")
  store.change("shadows", "normal")
  assert.equal(store.preset(), "medium", "no preferred preset matches: the cheapest")
  store.change("shadows", "off")
  assert.equal(store.preset(), "low")
  store.choose("medium")
  store.change("shadows", "normal")
  assert.equal(store.preset(), "medium", "a change that keeps the switches keeps the preset")
})

test("a stored choice is untrusted: what the store cannot read falls back to the device's preset, switch by switch", () => {
  const loaded = (text: string, device: GraphicsPresetId = "high") => {
    const { store } = fakes(text, device)
    return [store.preset(), store.switches()]
  }
  for (const text of [
    "",
    "{",
    "null",
    "7",
    '"turbo"',
    '"toString"',
    '"shadows"',
    '["low"]',
    "true",
  ])
    assert.deepEqual(loaded(text, "medium"), ["medium", GRAPHICS_PRESETS.medium.switches], text)
  assert.deepEqual(
    loaded(JSON.stringify({ shadows: "soft", bloom: true })),
    ["high", GRAPHICS_PRESETS.high.switches],
    "unknown value, unknown switch",
  )
  assert.deepEqual(
    loaded("{}", "medium"),
    ["medium", GRAPHICS_PRESETS.medium.switches],
    "missing switch",
  )
  assert.deepEqual(
    loaded(JSON.stringify({ shadows: 1 })),
    ["high", GRAPHICS_PRESETS.high.switches],
    "a value of the wrong kind",
  )
  assert.deepEqual(loaded(JSON.stringify({ shadows: "sharp" })), ["ultra", { shadows: "sharp" }])
})

test("storage the browser blocks or that is full: the game starts at the device's preset and keeps the choice for the session", () => {
  const broken = () => {
    throw new Error("SecurityError")
  }
  const store = makeGraphicsStore({
    device: "medium",
    storage: { getItem: broken, setItem: broken },
    apply: () => {},
  })
  assert.equal(store.preset(), "medium")
  store.choose("low")
  assert.deepEqual([store.preset(), store.switches()], ["low", GRAPHICS_PRESETS.low.switches])
})
