import assert from "node:assert/strict"
import { test } from "node:test"

import { DepthTexture, Matrix4, ShaderChunk } from "three"

import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { fogLayers } from "../../../sim/sky/local.ts"
import type { Regime } from "../../../sim/sky/regimes.ts"
import { initialWeather, setWeather } from "../../../sim/sky/weather.ts"
import { linear } from "../../geometry.ts"
import { yOf } from "../../ground.ts"
import { PALETTE } from "../../palette.ts"
import { luminance } from "../light.ts"
import {
  type Atmosphere,
  atmosphere,
  type GoldenTint,
  goldenTint,
  LIMIT_GLSL,
  makePost,
  POST_GLSL,
  writePost,
} from "../post.ts"

/** A number the GLSL holds, by the pattern around it. */
const read = (pattern: RegExp, group = 1): number => {
  const found = pattern.exec(POST_GLSL)?.[group]
  assert.ok(found !== undefined, `${pattern} in POST_GLSL`)
  return Number(found)
}
/** The shader's `atmosphere` veil on the CPU, its constants read out of the GLSL: at render height `y`, `dist` m from the camera along the view, `fromFocus` m from the focus on the ground. */
const fogVeil = (() => {
  const path = {
    near: read(/clamp\(([\d.]+) \+ beyond/),
    least: read(/\+ beyond, ([\d.]+), ([\d.]+)\)/),
    most: read(/\+ beyond, ([\d.]+), ([\d.]+)\)/, 2),
  }
  const focusDepth = read(/beyond = dist - ([\d.]+);/)
  const far = read(/mix\(uFogMost, ([\d.]+), smoothstep\(0\.0, ([\d.]+), beyond\)\)/),
    over = read(/mix\(uFogMost, ([\d.]+), smoothstep\(0\.0, ([\d.]+), beyond\)\)/, 2)
  const bubble =
    /mix\(([\d.]+), 1\.0, smoothstep\(([\d.]+), ([\d.]+), length\(p\.xz - uFocus\.xz\)\)\)/
  const least = read(bubble),
    from = read(bubble, 2),
    to = read(bubble, 3)
  const post = makePost(),
    hv = post.uValley.value.z,
    hc = post.uCloud.value.z
  const smooth = (a: number, b: number, x: number) => {
    const s = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return s * s * (3 - 2 * s)
  }
  return (a: Atmosphere, y: number, dist: number, fromFocus: number): number => {
    const beyond = dist - focusDepth,
      b = y + 0.5 * Math.max(path.least, Math.min(path.most, path.near + beyond))
    const { top } = a.valley,
      { base } = a.cloud
    const valley =
      Math.max(Math.min(b, top) - y, 0) +
      hv * (Math.exp(-Math.max(y - top, 0) / hv) - Math.exp(-Math.max(b - top, 0) / hv))
    const cloud =
      Math.max(b - Math.max(y, base), 0) +
      hc * (Math.exp(-(base - Math.min(b, base)) / hc) - Math.exp(-(base - Math.min(y, base)) / hc))
    const tau =
      2 * (a.valley.density * valley + a.cloud.density * cloud) +
      a.haze.veil +
      a.haze.perMetre * Math.max(beyond, 0)
    const most = a.most + (far - a.most) * smooth(0, over, beyond)
    return Math.min(1 - Math.exp(-tau), most) * (least + (1 - least) * smooth(from, to, fromFocus))
  }
})()

/**
 * What reaches the canvas from texel colour `c` (linear, after the fog): the post pass's exposure and grades and the
 * present pass's limit, their constants read out of the GLSL, then the canvas's own clamp of each channel to 1.
 */
const onScreen = (() => {
  const smooth = (a: number, b: number, x: number) => {
    const s = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return s * s * (3 - 2 * s)
  }
  const grey = /c = mix\(c, vec3\(l\), uGrey \* \(1\.0 - smoothstep\(([\d.]+), ([\d.]+), l\)\)\);/
  const night =
    /c = mix\(c, l \* vec3\(([\d.]+), ([\d.]+), ([\d.]+)\), ([\d.]+) \* uNight \* \(1\.0 - smoothstep\(([\d.]+), ([\d.]+), l\)\)\);/
  const golden =
    /if \(uGoldenHour\) c \*= uGoldenWarm \* mix\(uGoldenBlue, vec3\(1\.0\), smoothstep\(([\d.]+), ([\d.]+), l\)\);/
  const g = [read(grey), read(grey, 2)],
    tint = [read(night), read(night, 2), read(night, 3)],
    n = [read(night, 4), read(night, 5), read(night, 6)],
    spare = [read(golden), read(golden, 2)]
  assert.ok(POST_GLSL.includes("c *= uExposure;"))
  const limited = LIMIT_GLSL.includes("return c / max(1.0, max(c.r, max(c.g, c.b)));")
  return (
    c: readonly number[],
    view: {
      readonly exposure: number
      readonly night: number
      readonly grey: number
      readonly golden?: GoldenTint
    },
  ): Array<number> => {
    let out = c.map((v) => v * view.exposure)
    const l = 0.2126 * out[0]! + 0.7152 * out[1]! + 0.0722 * out[2]!
    const wg = view.grey * (1 - smooth(g[0]!, g[1]!, l)),
      wn = n[0]! * view.night * (1 - smooth(n[1]!, n[2]!, l))
    out = out.map((v) => v + (l - v) * wg).map((v, k) => v + (l * tint[k]! - v) * wn)
    if (view.golden !== undefined) {
      const { warm, blue } = view.golden,
        s = smooth(spare[0]!, spare[1]!, l)
      out = out.map((v, k) => v * warm[k]! * (blue[k]! + (1 - blue[k]!) * s))
    }
    const top = limited ? Math.max(1, ...out) : 1
    return out.map((v) => Math.min(1, v / top))
  }
})()

const lit = {
  key: [2, 1.74, 1.37] as const,
  sky: [1.27, 1.45, 1.64] as const,
  ground: [0.58, 0.45, 0.25] as const,
}
const none = { valleyTop: 250, valleyDensity: 0, cloudBase: 2600, cloudDensity: 0 }
/** The sim's fog layers with the weather settled on `regime`, at noon on 15 January 2027, over the reference site's low ground. */
const settled = (regime: Regime) => {
  const t = utcFromRome(daysFromCivil(2027, 1, 15) * DAY + 12 * 3600)
  return fogLayers(t, setWeather(initialWeather(t, 1), { regime, settle: true }, t)!)
}

test("a clear, dry sky leaves the picture alone: no fog, no haze", () => {
  const a = atmosphere(none, { rain: 0, snow: 0 }, lit)
  assert.equal(a.valley.density, 0)
  assert.equal(a.cloud.density, 0)
  assert.deepEqual([a.haze.veil, a.haze.perMetre], [0, 0])
  for (const y of [-50, 0, 300, 1500]) assert.equal(fogVeil(a, y, 500, 0), 0)
})

test("valley fog: a white sea in the valleys, thick under its top, thin a little above it, gone well over it; capped so the player stays visible", () => {
  const a = atmosphere(
    { valleyTop: 400, valleyDensity: 1, cloudBase: 2600, cloudDensity: 0 },
    { rain: 0, snow: 0 },
    lit,
  )
  assert.equal(a.valley.top, yOf(400), "heights reach the GPU in render y")
  // Seen from a ridge: the valley floor 1 km deeper than the focus plane, the fog's top, 200 m over it.
  const deep = fogVeil(a, yOf(200), 1500, 1000),
    edge = fogVeil(a, yOf(400), 1500, 1000),
    over = fogVeil(a, yOf(600), 1500, 1000)
  assert.ok(deep > 0.85, `deep ${deep}`)
  assert.ok(edge > 0.1 && edge < deep, `at the top ${edge}`)
  assert.ok(over < 0.01, `200 m over it ${over}`)
  // The fog regime: its stratus 405 m deep over the low ground at 0.9, the cloud down into it.
  const thick = atmosphere(settled("fog"), { rain: 0, snow: 0 }, lit)
  assert.ok(
    thick.most <= 0.75 && fogVeil(thick, yOf(200), 500, 200) === thick.most,
    "the veil is capped at the focus plane",
  )
  assert.ok(fogVeil(thick, yOf(200), 500, 0) < 0.75 * thick.most, "thinner around the player")
  assert.ok(
    fogVeil(thick, yOf(200), 450, 200) < fogVeil(thick, yOf(200), 560, 200),
    "nearer the eye (down the screen) less, deeper more",
  )
  const mist = atmosphere(settled("rain"), { rain: 0, snow: 0 }, lit)
  assert.ok(fogVeil(mist, yOf(200), 500, 200) < 0.2, "a rain regime's mist is a light haze")
})

test("hill fog: ground in the cloud is veiled, ground under its base is clear", () => {
  const a = atmosphere(
    { valleyTop: 250, valleyDensity: 0, cloudBase: 900, cloudDensity: 1 },
    { rain: 0, snow: 0 },
    lit,
  )
  assert.equal(a.cloud.base, yOf(900))
  assert.ok(fogVeil(a, yOf(1200), 500, 200) === a.most, "veiled to the cap")
  assert.ok(fogVeil(a, yOf(600), 500, 200) < 0.01)
})

test("rain hazes the far ground more than the near, heavier rain more, snow more than rain for the same water", () => {
  const rain = atmosphere(none, { rain: 3, snow: 0 }, lit),
    heavy = atmosphere(none, { rain: 10, snow: 0 }, lit),
    snow = atmosphere(none, { rain: 0, snow: 3 }, lit)
  const far = (a: typeof rain) => fogVeil(a, 0, 1500, 200),
    focus = (a: typeof rain) => fogVeil(a, 0, 500, 200)
  assert.ok(far(rain) > focus(rain) && focus(rain) > 0)
  assert.ok(far(heavy) > far(rain) && far(snow) > far(rain))
  assert.ok(far(heavy) < 0.93, "capped")
})

test("the fog is lit like the scene: darker at night, brighter in a flash", () => {
  const day = atmosphere(none, { rain: 0, snow: 0 }, lit).colour
  const night = atmosphere(
    none,
    { rain: 0, snow: 0 },
    { key: [0, 0, 0], sky: [0.05, 0.07, 0.12], ground: [0.02, 0.02, 0.03] },
  ).colour
  const flash = atmosphere(
    none,
    { rain: 0, snow: 0 },
    { key: [0, 0, 0], sky: [0.65, 0.72, 0.9], ground: [0.32, 0.34, 0.45] },
  ).colour
  assert.ok(night[1] < 0.1 * day[1] && flash[1] > 5 * night[1], `${day} ${night} ${flash}`)
})

test("the post uniforms: one set per view, written in place; the shader reads every one", () => {
  const post = makePost(),
    cells = { ...post }
  writePost(
    post,
    atmosphere(
      { valleyTop: 400, valleyDensity: 0.5, cloudBase: 900, cloudDensity: 0.3 },
      { rain: 2, snow: 0 },
      lit,
    ),
    {
      exposure: 2.5,
      night: 0.7,
      grey: 0.2,
      golden: { warm: [1.05, 1, 0.9], blue: [0.95, 1, 1.1] },
      x: 1,
      y: 2,
      z: 3,
      shafts: undefined,
    },
  )
  for (const key of Object.keys(cells) as Array<keyof typeof cells>)
    assert.equal(post[key], cells[key], `${key}: the same cell`)
  assert.equal(post.uExposure.value, 2.5)
  assert.equal(post.uNight.value, 0.7)
  assert.equal(post.uGrey.value, 0.2)
  assert.deepEqual(post.uFocus.value.toArray(), [1, 2, 3])
  assert.deepEqual(post.uGoldenWarm.value.toArray(), [1.05, 1, 0.9])
  assert.deepEqual(post.uGoldenBlue.value.toArray(), [0.95, 1, 1.1])
  assert.deepEqual(
    post.uSkyColor.value.toArray(),
    lit.sky.map((v) => v / Math.PI),
  )
  assert.equal(post.uValley.value.x, yOf(400))
  for (const key of Object.keys(post))
    assert.match(POST_GLSL, new RegExp(`uniform \\w+ ${key};`), `${key} declared`)
  writePost(post, atmosphere(none, { rain: 0, snow: 0 }, lit), {
    exposure: 1,
    night: 0,
    grey: 0,
    golden: goldenTint(50.4, 1),
    x: 0,
    y: 0,
    z: 0,
    shafts: undefined,
  })
  assert.deepEqual([post.uExposure.value, post.uNight.value, post.uGrey.value], [1, 0, 0])
})

test("fog the key light cannot reach loses three times the key light's share of its colour, at most half of it", () => {
  const layers = { valleyTop: 400, valleyDensity: 0.9, cloudBase: 900, cloudDensity: 0.3 },
    lowSun = { ...lit, key: [0.2, 0.15, 0.08] as const },
    a = atmosphere(layers, { rain: 0, snow: 0 }, lowSun),
    unlit = atmosphere(layers, { rain: 0, snow: 0 }, { ...lit, key: [0, 0, 0] })
  for (const k of [0, 1, 2] as const) {
    const share = a.colour[k] - unlit.colour[k]
    assert.ok(share > 0, `a low sun lights the fog a little: channel ${k}`)
    assert.ok(Math.abs(a.shade[k] - 3 * share) < 1e-12, `three times its share: channel ${k}`)
  }
  const noon = atmosphere(layers, { rain: 0, snow: 0 }, lit)
  for (const k of [0, 1, 2] as const)
    assert.ok(
      Math.abs(noon.shade[k] - noon.colour[k] / 2) < 1e-12,
      `a clear noon's sun: half of channel ${k}`,
    )
  assert.deepEqual(unlit.shade, [0, 0, 0], "a dark key light leaves no shade")
})

test("the march reads the shadow map as three's basic shadow test does: the bias added to the depth, lit where the point lies no deeper than the map's depth, and lit outside the map", () => {
  const chunk = ShaderChunk.shadowmap_pars_fragment,
    compare = "shadow = step( shadowCoord.z, depth );",
    end = chunk.indexOf(compare) + compare.length,
    start = chunk.lastIndexOf("float getShadow(", end)
  for (const part of [
    "shadowCoord.z += shadowBias;",
    "shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0",
    "inFrustum && shadowCoord.z <= 1.0",
    compare,
  ])
    assert.ok(chunk.slice(start, end).includes(part), `three's test: ${part}`)
  for (const part of [
    "s.z += uShadowBias;",
    "all(greaterThanEqual(s.xy, vec2(0.0))) && all(lessThanEqual(s.xy, vec2(1.0))) && s.z <= 1.0",
    "inside ? step(s.z, textureLod(tShadow, s.xy, 0.0).r) : 1.0",
  ])
    assert.ok(POST_GLSL.includes(part), `the march: ${part}`)
})

test("the sun shafts march only when the sky host hands them the key light's shadow, reading its matrix in place, in 8 to 16 steps and only through fog", () => {
  const post = makePost(),
    a = atmosphere(
      { valleyTop: 400, valleyDensity: 0.9, cloudBase: 900, cloudDensity: 0 },
      { rain: 0, snow: 0 },
      lit,
    )
  const map = new DepthTexture(2048, 2048),
    matrix = new Matrix4().makeScale(2, 3, 4)
  const view = {
    exposure: 1,
    night: 0,
    grey: 0,
    golden: goldenTint(30, 1),
    x: 0,
    y: 0,
    z: 0,
  }
  writePost(post, a, { ...view, shafts: { map, matrix, bias: -0.0005 } })
  assert.equal(post.uSunShafts.value, true)
  assert.equal(post.tShadow.value, map)
  assert.equal(
    post.uShadowMatrix.value,
    matrix,
    "the key light's own matrix, which three works out in the shadow pass after the host's draw",
  )
  assert.equal(post.uShadowBias.value, -0.0005)
  assert.deepEqual(post.uFogShade.value.toArray(), [...a.shade])
  writePost(post, a, { ...view, shafts: undefined })
  assert.equal(post.uSunShafts.value, false, "no shadow pass, no march")
  assert.deepEqual(post.uFogShade.value.toArray(), [...a.shade], "written on or off")
  const steps = /clamp\(ceil\(len \/ ([\d.]+)\), ([\d.]+), ([\d.]+)\)/
  assert.deepEqual([read(steps, 2), read(steps, 3)], [8, 16], "the spec's 8 to 16 steps")
  assert.ok(read(steps) > 0)
  const gate = /if \(uSunShafts && fog > ([\d.]+)\)/
  assert.ok(read(gate) > 0 && read(gate) < 1 / 255, "a texel with no fog skips the march")
})

test("distance haze fades ground deeper than the focus plane toward the sky's colour, more the deeper, and leaves the focus plane, the ground before it and the clear colour alone", () => {
  const haze =
    /if \(uDistanceHaze && d < uDepthRange - 1\.0\) c = mix\(c, uSkyColor, 1\.0 - exp\(-([\d.]+) \* max\(beyond, 0\.0\)\)\);/
  const perMetre = read(haze)
  const fade = (beyond: number) => 1 - Math.exp(-perMetre * Math.max(beyond, 0))
  assert.equal(fade(0), 0, "the focus plane")
  assert.equal(fade(-200), 0, "nearer the eye")
  // A wood 500 m behind a crest and ground 1 km behind it stand apart; 2 km behind keeps some colour; a town's frame barely changes.
  assert.ok(fade(500) > 0.3 && fade(1000) > fade(500) + 0.15, `${fade(500)} ${fade(1000)}`)
  assert.ok(fade(2000) < 0.9, `${fade(2000)}`)
  assert.ok(fade(50) < 0.05, `${fade(50)}`)
  assert.ok(
    POST_GLSL.indexOf("if (uDistanceHaze") < POST_GLSL.indexOf("c *= uExposure;"),
    "before the exposure, as the fog",
  )
  assert.deepEqual(
    atmosphere(none, { rain: 0, snow: 0 }, lit).sky,
    lit.sky.map((v) => v / Math.PI),
    "the sky's colour: the hemisphere's sky as a white face takes it",
  )
})

test("golden hour: warmer with the sun low, bluer in the twilight, exactly white at noon, at night and under a full overcast, and never brighter or darker", () => {
  const white = { warm: [1, 1, 1], blue: [1, 1, 1] }
  for (const elevation of [50.4, 30, 20, -12, -30])
    assert.deepEqual(goldenTint(elevation, 1), white, `the sun ${elevation}° up`)
  assert.deepEqual(goldenTint(3, 0), white, "a full overcast")
  const sunset = goldenTint(3, 1),
    dusk = goldenTint(-4.5, 1)
  assert.ok(sunset.warm[0] > 1.03 && sunset.warm[2] < 0.9, `sunset warmer: ${sunset.warm}`)
  assert.deepEqual(sunset.blue, [1, 1, 1], "no twilight with the sun up")
  assert.ok(dusk.blue[2] > 1.1 && dusk.blue[0] < 0.95, `dusk bluer: ${dusk.blue}`)
  assert.deepEqual(dusk.warm, [1, 1, 1], "no warmth with the sun gone")
  for (const tint of [sunset.warm, dusk.blue, goldenTint(10, 1).warm, goldenTint(-8, 0.6).blue])
    assert.ok(Math.abs(luminance(tint) - 1) < 0.01, `the same brightness: ${tint}`)
  const broken = goldenTint(3, 0.5).warm
  assert.ok(broken[0] > 1 && broken[0] < sunset.warm[0], `a broken sky, half as warm: ${broken}`)
  assert.ok(
    POST_GLSL.indexOf("if (uGoldenHour)") > POST_GLSL.indexOf("uNight * (1.0 - smoothstep("),
    "after the night grade",
  )
})

test("golden hour on screen: the low sun warms a sunlit wall, the twilight blues the dark ground, and a lamp's pool at dusk keeps the lamp's colour", () => {
  const day = { exposure: 1, night: 0, grey: 0 },
    wall = [0.8, 0.75, 0.7],
    warm = onScreen(wall, { ...day, golden: goldenTint(3, 1) })
  assert.ok(warm[0]! / warm[2]! > (wall[0]! / wall[2]!) * 1.2, `the wall warmer: ${warm}`)
  const dusk = { exposure: 2, night: 0.3, grey: 0, golden: goldenTint(-4.5, 1) },
    ground = [0.05, 0.05, 0.05],
    blue = onScreen(ground, dusk),
    plain = onScreen(ground, { ...dusk, golden: goldenTint(50.4, 1) })
  assert.ok(blue[2]! > plain[2]! * 1.1, `the dark ground bluer: ${blue} against ${plain}`)
  const lamp = linear(PALETTE.lampLight),
    pool = lamp.map((v) => (1.5 * v) / dusk.exposure)
  assert.deepEqual(
    onScreen(pool, dusk).map((v) => v.toFixed(6)),
    onScreen(pool, { ...dusk, golden: goldenTint(50.4, 1) }).map((v) => v.toFixed(6)),
    "the lamp's colour, not blued",
  )
})

// Regression: at the night exposure (4) a street lamp's pool clipped per channel, its amber turned pale lemon and the wall
// beside the lantern outshone it; a headlight's beam on the grass turned lemon green.
test("past full brightness a texel dims whole instead of clipping per channel: a lamp's pool keeps the lamp's colour", () => {
  const night = { exposure: 4, night: 1, grey: 0 },
    lamp = linear(PALETTE.lampLight)
  // The pool's core on a pale wall: the lamp's own amber, 2.7 times past full brightness once exposed.
  assert.deepEqual(
    onScreen(
      lamp.map((v) => (2.7 * v) / 4),
      night,
    ).map((v) => v.toFixed(6)),
    lamp.map((v) => v.toFixed(6)),
    "the lamp's colour, not lemon",
  )
  // A headlight's beam on the grass, 3 times past full brightness once exposed.
  const grass = [0.4, 0.75, 0.25],
    beam = onScreen(grass, night)
  assert.ok(
    Math.abs(beam[0]! / beam[1]! - 0.4 / 0.75) < 1e-9 &&
      Math.abs(beam[2]! / beam[1]! - 0.25 / 0.75) < 1e-9,
    `grass green, not lemon: ${beam}`,
  )
  // Within full brightness nothing changes: a clear dry day, and the pool's rim at night.
  assert.deepEqual(onScreen([0.8, 0.6, 0.3], { exposure: 1, night: 0, grey: 0 }), [0.8, 0.6, 0.3])
  const rim = lamp.map((v) => (0.8 * v) / 4)
  assert.deepEqual(
    onScreen(rim, night),
    rim.map((v) => v * 4),
  )
})

// Regression: the night's blue took every texel under 0.35 of full brightness, so a wall under a street lamp turned lilac.
test("the night grade blues what is dark and leaves a lamplit wall the lamp's colour", () => {
  const grade = /([\d.]+) \* uNight \* \(1\.0 - smoothstep\(([\d.]+), ([\d.]+), l\)\)/,
    weight = read(grade),
    from = read(grade, 2),
    to = read(grade, 3)
  const share = (l: number) => {
    const t = Math.max(0, Math.min(1, (l - from) / (to - from)))
    return weight * (1 - t * t * (3 - 2 * t))
  }
  assert.ok(share(0.02) > 0.75, "a moonlit roof")
  // A plaster wall in a lamp's light some metres off the lantern, on screen.
  assert.equal(share(0.25), 0)
})
