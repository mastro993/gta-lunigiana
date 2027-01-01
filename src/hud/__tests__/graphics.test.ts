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

test("a switch set by hand names the preset its switches now match, else none (Custom): then the switches are stored and a reload keeps them", () => {
  const { store, applied, stored } = fakes()
  store.change("ambientOcclusion", false)
  store.change("sunShafts", false)
  store.change("waterReflections", false)
  store.change("weatherDetail", "low")
  store.change("groundCover", false)
  assert.equal(
    store.preset(),
    undefined,
    "High less four of its effects and its spray is no preset",
  )
  store.change("lampBeams", false)
  assert.deepEqual(applied.at(-1), GRAPHICS_PRESETS.medium.switches)
  assert.deepEqual([store.preset(), stored()], ["medium", JSON.stringify("medium")])
  store.change("edgeHighlights", false)
  const mix = {
    shadows: "normal",
    ambientOcclusion: false,
    edgeHighlights: false,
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
  }
  assert.deepEqual([store.preset(), store.switches()], [undefined, mix])
  assert.deepEqual(JSON.parse(stored() ?? "null"), mix)
  const reloaded = fakes(stored()).store
  assert.deepEqual([reloaded.preset(), reloaded.switches()], [undefined, mix])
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
    loaded(JSON.stringify({ shadows: "soft", weatherDetail: "max", bloom: true })),
    ["high", GRAPHICS_PRESETS.high.switches],
    "unknown value, unknown switch",
  )
  assert.deepEqual(
    loaded("{}", "medium"),
    ["medium", GRAPHICS_PRESETS.medium.switches],
    "missing switch",
  )
  assert.deepEqual(
    loaded(
      JSON.stringify({
        shadows: 1,
        ambientOcclusion: "yes",
        edgeHighlights: 0,
        weatherDetail: true,
      }),
    ),
    ["high", GRAPHICS_PRESETS.high.switches],
    "values of the wrong kind",
  )
  assert.deepEqual(
    loaded(JSON.stringify({ shadows: "sharp" })),
    ["ultra", GRAPHICS_PRESETS.ultra.switches],
    "the switches a choice stored before them fall back to the device's",
  )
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
