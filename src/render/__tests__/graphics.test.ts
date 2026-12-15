import assert from "node:assert/strict"
import { test } from "node:test"

import {
  applyGraphics,
  GRAPHICS_PRESET_IDS,
  GRAPHICS_PRESETS,
  type GraphicsSwitches,
  presetOf,
  type ShadowLevel,
} from "../graphics.ts"

test("each preset's Shadows follows the spec's column: Low off, Medium and High normal, Ultra sharp", () => {
  assert.deepEqual(
    GRAPHICS_PRESET_IDS.map((id) => GRAPHICS_PRESETS[id].switches.shadows),
    ["off", "normal", "normal", "sharp"],
  )
})

test("a set of switches names the first preset it matches, and a mix names none", () => {
  assert.equal(presetOf({ shadows: "off" }), "low")
  assert.equal(presetOf({ shadows: "normal" }), "medium")
  assert.equal(presetOf({ shadows: "sharp" }), "ultra")
  assert.equal(presetOf({ shadows: "soft" as ShadowLevel }), undefined)
})

test("applying the switches hands the Shadows level to the sky host and shows the blob shadows only with it off", () => {
  const levels: Array<ShadowLevel> = [],
    blobs = { visible: false },
    sky = { shadowLevel: (level: ShadowLevel) => void levels.push(level) }
  const apply = (switches: GraphicsSwitches) => {
    applyGraphics(switches, { sky, blobs })
    return blobs.visible
  }
  assert.deepEqual(
    [apply({ shadows: "off" }), apply({ shadows: "normal" }), apply({ shadows: "sharp" })],
    [true, false, false],
  )
  assert.deepEqual(levels, ["off", "normal", "sharp"])
})
