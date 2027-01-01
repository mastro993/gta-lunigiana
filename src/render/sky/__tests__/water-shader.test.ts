import assert from "node:assert/strict"
import { test } from "node:test"

import { seaShare, WATER_FRAGMENT } from "../water-shader.ts"

test("seaShare: river water the sea holds up takes the sea's look by how far it holds it, none to 0.5 m (the plain's ditches), whole from 1.2 m (the Magra, its bed 1.0–3.2 m under the sea), with no step between", () => {
  for (const hold of [0, 0.07, 0.3, 0.5]) assert.equal(seaShare(hold), 0, `${hold} m`)
  for (const hold of [1.2, 1.3, 3.23]) assert.equal(seaShare(hold), 1, `${hold} m`)
  let last = 0,
    steepest = 0
  for (let mm = 0; mm <= 1500; mm++) {
    const share = seaShare(mm / 1000)
    assert.ok(share >= last, `growing at ${mm} mm`)
    steepest = Math.max(steepest, share - last)
    last = share
  }
  assert.ok(steepest < 0.0025, `at most ${steepest.toFixed(4)} a millimetre`)
})

/** The gate round the current's streaks in `WATER_FRAGMENT`, verbatim: `streaked` copies it. */
const STREAK_GATE = "if (vSea <= 0.0 || vLift > 0.0) {"
/** Whether water of sea share `sea`, lifted `lift` m off its bed (`vSea`, `vLift`), shows the current's streaks, as `STREAK_GATE` has it. */
const streaked = (sea: number, lift: number): boolean => sea <= 0 || lift > 0

/** The block `WATER_FRAGMENT` opens at `at`, braces and all. */
const blockAt = (glsl: string, at: number): string => {
  let depth = 0
  for (let i = glsl.indexOf("{", at); i < glsl.length; i++)
    if (glsl[i] === "{") depth++
    else if (glsl[i] === "}" && --depth === 0) return glsl.slice(at, i + 1)
  throw new Error("the block never closes")
}

test("the sea's own water shows no current streak in any wind, while rivers, lakes and the river water the sea holds up keep theirs", () => {
  const at = WATER_FRAGMENT.indexOf(STREAK_GATE)
  assert.ok(at >= 0, "the streaks are gated")
  const gated = blockAt(WATER_FRAGMENT, at)
  assert.match(
    gated,
    /Streaks carried downstream at the water.s mean speed/,
    "the gate holds the streaks",
  )
  // The sea's own water: its share whole and no river lifting it (its vertices' stage and held are 0), whatever the wind and the rivers' flow.
  assert.equal(streaked(1, 0), false, "the sea")
  // A river, a lake, and the Magra held up by the sea at its mouth (bed 3.2 m under it) keep today's streaks.
  assert.equal(streaked(0, 0.4), true, "a river")
  assert.equal(streaked(0, 0), true, "a still lake")
  assert.equal(streaked(1, 3.2), true, "the held Magra")
  // A river polygon's node takes its sea share from the polygon's own course but its lift from its nearest reach, which where a
  // stream joins the Magra may be held under 0.5 m or not at all: the reach's own stage (over 0 on every reach) still lifts it
  // whenever the rivers carry any water, and they always do (the slow reservoir drains over 49.5 days, never to 0).
  assert.equal(
    streaked(1, 0.02),
    true,
    "a node of the held Magra by a stream joining it, lifted by the stream's stage alone",
  )
})

test("the sea without streaks keeps its mirror share, foam and rain rings: the gate holds only the streaks' own code", () => {
  const at = WATER_FRAGMENT.indexOf(STREAK_GATE)
  const gated = blockAt(WATER_FRAGMENT, at)
  const rest = WATER_FRAGMENT.slice(0, at) + WATER_FRAGMENT.slice(at + gated.length)
  for (const [what, line] of [
    ["the mirror share", "float waterMirror = "],
    ["the foam", "if (vLift <= 0.0) sea = mix("],
    ["the foam's mirror", "if (vLift <= 0.0) waterMirror *= 1.0 - vSea"],
    ["the rain rings", "float ring = float("],
    ["the rings' mirror", "waterMirror *= 1.0 - ring;"],
  ] as const)
    assert.ok(rest.includes(line), `${what} is outside the gate`)
  // Inside it, only the streaks' own variables are written, and what they add to the light and take from the mirror.
  const written = [...gated.matchAll(/^\s*(?:float |vec2 )?([A-Za-z_]\w*)\s*[-+*/]?=(?!=)/gm)].map(
    (m) => m[1]!,
  )
  for (const name of written)
    assert.ok(
      ["down", "across", "speed", "share", "streak", "phase", "q", "c", "on", "life"].includes(
        name,
      ) ||
        name === "totalEmissiveRadiance" ||
        name === "waterMirror",
      `${name} is written inside the gate`,
    )
  assert.ok(gated.includes("totalEmissiveRadiance += uSkyColour * (0.5 * streak);"))
  assert.ok(gated.includes("waterMirror *= 1.0 - streak;"))
})

test("the swell shades the sea's own colour alone: under its foam, and into river water by the sea's share, as the colour goes", () => {
  const order = [
    "if (vSea > 0.0) {",
    "sea *= swellAt(weatherMap);",
    // The foam covers the swell, so its band is the one a still sea has.
    "if (vLift <= 0.0) sea = mix(",
    "diffuseColor.rgb = mix(diffuseColor.rgb, sea, vSea);",
  ].map((line) => WATER_FRAGMENT.indexOf(line))
  assert.ok(order[0]! >= 0)
  assert.deepEqual(
    order,
    order.toSorted((a, b) => a - b),
  )
  assert.equal(WATER_FRAGMENT.split("swellAt(").length, 2, "nowhere else")
})
