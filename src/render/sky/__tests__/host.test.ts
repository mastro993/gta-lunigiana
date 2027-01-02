import assert from "node:assert/strict"
import { test } from "node:test"

import { Color, DepthTexture, Group, Vector2, Vector3, WebGLRenderTarget } from "three"

import { heightAt } from "../../../sim/map/index.ts"
import { moonAt, skyDirection, sunAt } from "../../../sim/sky/astro.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { seasonOn } from "../../../sim/sky/leaves.ts"
import { place, providePlace } from "../../../sim/sky/place.ts"
import type { Regime } from "../../../sim/sky/regimes.ts"
import { initialWeather, setWeather } from "../../../sim/sky/weather.ts"
import { QUARTER } from "../../../sim/view.ts"
import { ladder } from "../../__tests__/shadow-steps.ts"
import { yOf } from "../../ground.ts"
import { shadowBase } from "../../shadow-box.ts"
import { makeSplashes } from "../../splashes.ts"
import { turnToward } from "../../swing.ts"
import { HILL_UNIFORMS } from "../hill-shade.ts"
import { SkyHost } from "../host.ts"
import { SHADOW_FLOOR } from "../light.ts"
import { makePost } from "../post.ts"
import { SEASON_UNIFORMS } from "../season.ts"
import { SKY_UNIFORMS } from "../uniforms.ts"
import { swellAt } from "./swell-glsl.ts"

/** Monzone, the spawn: the view's focus (three space, or at map point (x, y)) and a 1280 × 720 screen's texels. */
const X = -412.9,
  Y = 438.1
const view = (x = X, y = Y, yaw = 0) => {
  const focus = new Vector3(x, yOf(heightAt(x, y)), -y),
    size = new Vector2(427, 240)
  return { focus, yaw, texelsPerMetre: 8, view: size, post: makePost(), splashes: makeSplashes() }
}
const renderer = () => ({
  shadowMap: { autoUpdate: true, needsUpdate: false },
  clear: new Color(),
  setClearColor(c: Color) {
    this.clear.copy(c)
  },
})
/** UTC second of Rome's `hour` on 22 October 2026. */
const at = (hour: number) => utcFromRome(daysFromCivil(2026, 10, 22) * DAY + hour * 3600)
/** The weather settled on `regime` at `t`. */
const weather = (regime: Regime, t: number) =>
  setWeather(initialWeather(t, 1), { regime, settle: true }, t)!

/** One drawn frame of a fresh host: game time `t`, the weather settled on `regime`, the view at map point `at` (the spawn). */
const drawn = (t: number, regime: Regime, at: readonly [number, number] = [X, Y]) => {
  const host = new SkyHost(new Group(), { reduced: () => false }),
    r = renderer(),
    v = view(...at)
  host.sky(t, 1, weather(regime, t), 10, 0.04, 0)
  host.draw(v, r)
  return { host, r, post: v.post }
}

// Regression: the moon was worked out over `MAP.origin` and the sun over the sky's place, so on another map the two would part.
test("the sun and the moon stand over the loaded map's place, wherever it lies", () => {
  // Cesena's origin (PR #37), 2.1° east of the shipped map's: the moon there differs by about a degree.
  const home = place(),
    cesena = { ...home, lat: 44.1391, lon: 12.2429 },
    t = at(21)
  const there = moonAt(t, cesena.lat, cesena.lon),
    sun = sunAt(t, cesena.lat, cesena.lon)
  assert.ok(
    Math.abs(moonAt(t, home.lat, home.lon).azimuth - there.azimuth) > 0.5,
    "the two places' moons differ",
  )
  providePlace(cesena)
  try {
    const look = drawn(t, "clear").host.look!
    assert.ok(
      Math.abs(look.moon.azimuth - there.azimuth) < 1e-9 &&
        Math.abs(look.moon.elevation - there.elevation) < 1e-9,
      `moon ${look.moon.azimuth}° vs ${there.azimuth}°`,
    )
    assert.ok(
      Math.abs(look.sun.azimuth - sun.azimuth) < 1e-9 &&
        Math.abs(look.sun.elevation - sun.elevation) < 1e-9,
      "the sun too",
    )
  } finally {
    providePlace(home)
  }
})

// Regression: the key light turned with the view's yaw, so a quarter turn or the driving view swung the shadows round with the camera.
test("the sun lights the map from where it really stands, whichever way the view looks", () => {
  // 22 October 2026, 12:00 in Rome: the sun about 34° up in the south.
  const t = at(12),
    { lat, lon } = place(),
    sun = sunAt(t, lat, lon),
    d = skyDirection(sun.azimuth, sun.elevation),
    real = new Vector3(d.x, d.z, -d.y)
  assert.ok(sun.elevation > SHADOW_FLOOR, "high enough that the shadow floor does not lift it")
  for (const yaw of [0, Math.PI / 2, -Math.PI, 1]) {
    const host = new SkyHost(new Group(), { reduced: () => false })
    host.sky(t, 1, weather("clear", t), 10, 0.04, 0)
    host.draw(view(X, Y, yaw), renderer())
    assert.ok(host.toKey.distanceTo(real) < 1e-9, `yaw ${yaw}: ${host.toKey.toArray()}`)
  }
})

// Regression: puddles and rain rings mirrored the hemisphere's sky colour itself, π times the sky's radiance, so wet roads showed white blots.
test("puddles and rain rings mirror the sky's radiance: the hemisphere's sky light over π", () => {
  const { host } = drawn(at(12), "rain")
  const sky = host.hemisphere.color,
    mirror = SKY_UNIFORMS.uSkyColour.value
  for (const c of ["r", "g", "b"] as const)
    assert.ok(
      Math.abs(mirror[c] - sky[c] / Math.PI) < 1e-9,
      `${c}: ${mirror[c]} vs ${sky[c] / Math.PI}`,
    )
})

test("the shadow pass runs under a clear or cloudy sun and is skipped on a moonless night and under a full overcast", () => {
  assert.equal(drawn(at(12), "clear").r.shadowMap.autoUpdate, true)
  assert.equal(drawn(at(12), "cloudy").r.shadowMap.autoUpdate, true, "a cloudy sky has sunny gaps")
  // 22 October 2026, 05:30: the moon is down too.
  const night = drawn(at(5.5), "clear")
  assert.equal(
    night.host.look?.moon.elevation !== undefined && night.host.look.moon.elevation < 0,
    true,
  )
  assert.equal(night.r.shadowMap.autoUpdate, false)
  const overcast = weather("rain", at(12))
  assert.equal(overcast.cloud, 1, "the rain regime settles on a full cover")
  assert.equal(drawn(at(12), "rain").r.shadowMap.autoUpdate, false)
})

test("the hills shade the sun's light with Shadows on, to the end of dusk, and never the moon's", () => {
  const shades = (hour: number, level: "off" | "normal" | "sharp" = "normal") => {
    const host = new SkyHost(new Group(), { reduced: () => false }),
      t = at(hour)
    host.shadowLevel(level)
    host.sky(t, 1, weather("clear", t), 10, 0.04, 0)
    host.draw(view(), renderer())
    return { shade: HILL_UNIFORMS.uHillShade.value, look: host.look! }
  }
  assert.equal(shades(12).shade, true)
  assert.equal(shades(12, "sharp").shade, true)
  assert.equal(shades(12, "off").shade, false, "none at Off")
  // The sun is on the horizon at 18:20: its last light goes out 1° under the horizon, in the hills' shade all the way.
  const dusk = shades(18.35)
  assert.ok(dusk.look.sun.elevation < 0 && dusk.look.light.key.intensity > 0, "the last light")
  assert.equal(dusk.shade, true)
  const night = shades(22)
  assert.equal(night.look.light.key.body, "moon")
  assert.equal(night.shade, false, "none by the moon")
})

test("the Shadows switch: Off skips the pass under a clear sun, zeroes the map's darkening and keeps a 2048 map, Normal is the 2048 map, Sharp a 4096 one, and a change of level redraws the map", () => {
  const { host, r } = drawn(at(12), "clear"),
    v = view(),
    shadow = host.key.shadow
  const level = (next: "off" | "normal" | "sharp") => {
    host.shadowLevel(next)
    r.shadowMap.needsUpdate = false
    host.draw(v, r)
    // No compile at any level: a casting light is part of every lit program's key.
    assert.equal(host.key.castShadow, true, `${next}: the key light still casts`)
    return [r.shadowMap.autoUpdate, r.shadowMap.needsUpdate, shadow.intensity, shadow.mapSize.x]
  }
  assert.deepEqual([shadow.intensity, shadow.mapSize.x], [1, 2048], "Normal by default")
  assert.deepEqual(level("off"), [false, true, 0, 2048])
  assert.equal(host.look?.shadows, false)
  assert.deepEqual(level("sharp"), [true, true, 1, 4096])
  assert.deepEqual(
    level("off"),
    [false, true, 0, 2048],
    "Sharp to Off: the forced pass frees the 4096 map",
  )
  level("sharp")
  assert.deepEqual(
    level("normal"),
    [true, true, 1, 2048],
    "Sharp to Normal: the map shrinks on the next pass",
  )
  host.draw(v, r)
  r.shadowMap.needsUpdate = false
  host.draw(v, r)
  assert.equal(r.shadowMap.needsUpdate, false, "no change, no forced redraw")
})

test("the sun shafts march only with their switch on and the shadow pass drawn from the map three made: not with Shadows Off, on a moonless night, under a full overcast or before the first shadow pass", () => {
  /** One frame at Rome's `hour` with the weather settled on `regime`, the shafts' switch on; `set` changes the host first. */
  const march = (hour: number, regime: Regime, set: (host: SkyHost) => void = () => {}) => {
    const host = new SkyHost(new Group(), { reduced: () => false }),
      v = view()
    host.sunShafts = true
    // The first shadow pass makes the map, in three's render: stand in for it.
    host.key.shadow.map = new WebGLRenderTarget(2048, 2048, {
      depthTexture: new DepthTexture(2048, 2048),
    })
    set(host)
    host.sky(at(hour), 1, weather(regime, at(hour)), 10, 0.04, 0)
    host.draw(v, renderer())
    return { host, post: v.post }
  }
  const { host, post } = march(12, "clear")
  assert.equal(post.uSunShafts.value, true, "a clear noon")
  assert.equal(post.tShadow.value, host.key.shadow.map!.depthTexture)
  assert.equal(post.uShadowMatrix.value, host.key.shadow.matrix, "the key light's own, in place")
  assert.equal(post.uShadowBias.value, host.key.shadow.bias)
  const marches = (hour: number, regime: Regime, set: (host: SkyHost) => void) =>
    march(hour, regime, set).post.uSunShafts.value
  assert.equal(
    marches(12, "clear", (h) => (h.sunShafts = false)),
    false,
    "the switch off",
  )
  assert.equal(
    marches(12, "clear", (h) => h.shadowLevel("off")),
    false,
    "Shadows Off",
  )
  assert.equal(
    marches(12, "clear", (h) => (h.key.shadow.map = null)),
    false,
    "no map before the first shadow pass",
  )
  assert.equal(
    marches(5.5, "clear", () => {}),
    false,
    "a moonless night skips the shadow pass",
  )
  assert.equal(
    marches(12, "rain", () => {}),
    false,
    "a full overcast skips it too",
  )
})

test("the lamp beams' mesh is in the scene from the host's construction, so it compiles at warm-up, and shows only with its switch on, the lamps on and rain, snow or fog in the air", () => {
  const scene = new Group(),
    host = new SkyHost(scene, { reduced: () => false })
  assert.ok(scene.children.includes(host.beams.mesh))
  const shows = (hour: number, regime: Regime, on: boolean) => {
    host.lampBeams = on
    host.sky(at(hour), 1, weather(regime, at(hour)), 10, 0.04, 0)
    host.draw(view(), renderer())
    return host.beams.mesh.visible
  }
  assert.equal(shows(23, "rain", true), true, "a rainy night")
  assert.equal(shows(23, "rain", false), false, "the switch off")
  assert.equal(shows(23, "clear", true), false, "clear dry air")
  assert.equal(shows(12, "rain", true), false, "a rainy noon: the lamps are off")
  assert.equal(host.frame!.lamps, 0)
})

test("the lamps and the exposure land at once on the first frame and after a clock jump, and ease otherwise", () => {
  const host = new SkyHost(new Group(), { reduced: () => false }),
    v = view(),
    r = renderer()
  host.sky(at(12), 1, weather("clear", at(12)), 10, 0.04, 0)
  host.draw(v, r)
  assert.equal(host.frame?.lamps, 0)
  // A frame later, the clock running at its rate, a storm settles: the lamps' target is on, and they only start to fade in.
  host.sky(at(12) + 1, 1, weather("storm", at(12)), 10 + 1 / 60, 0.04, 0)
  host.draw(v, r)
  assert.ok(
    host.look!.light.lamps > 0.9 && host.frame.lamps > 0 && host.frame.lamps < 0.05,
    `eased: ${host.frame.lamps}`,
  )
  assert.ok(host.look!.exposure < host.look!.light.exposure, "the eye opens slowly")
  // Ten hours on in one frame: a dev-menu jump to the night.
  host.sky(at(22), 1, weather("clear", at(22)), 10 + 2 / 60, 0.04, 0)
  host.draw(v, r)
  assert.ok(
    host.frame.lamps > 0.99 && host.look!.exposure === host.look!.light.exposure,
    "landed at once",
  )
})

test("the sky host holds the game day's season from DrawSky on, before its first draw, so the see-through cut's first frame has the woods' leaves", () => {
  const host = new SkyHost(new Group(), { reduced: () => false })
  for (const t of [at(12), utcFromRome(daysFromCivil(2027, 1, 15) * DAY + 8 * 3600)]) {
    host.sky(t, 1, weather("clear", t), 10, 0.04, 0)
    assert.deepEqual(host.season, seasonOn(t))
  }
})

test("the sky host hands the woods' dryness from DrawSky to the trees' season cells on its draw", () => {
  const host = new SkyHost(new Group(), { reduced: () => false }),
    r = renderer()
  for (const dryness of [0.4, 0]) {
    host.sky(at(12), 1, weather("clear", at(12)), 10, 0.04, dryness)
    host.draw(view(X, Y, 0), r)
    assert.equal(SEASON_UNIFORMS.uDryness.value, dryness)
  }
})

// Regression: the fog took 0.8 of the key light at any sun height, so the low sun of an 08:00 valley fog dyed it beige (blue/red 0.64).
test("the fog is lit mostly by the sky: the sun falls on it as on level ground, so a low sun warms it only faintly", () => {
  // From the Viano slope (above the valley fog, in the full sun) on a clear 27 October.
  const viano = [-2120, 20] as const,
    morning = drawn(utcFromRome(daysFromCivil(2026, 10, 27) * DAY + 8 * 3600), "clear", viano)
  const noon = drawn(at(12), "clear", viano),
    sun = morning.host.look!.sun.elevation,
    warmth = (c: Color) => c.b / c.r
  assert.ok(
    sun > 5 && sun < 15 && morning.host.look!.here.fog === 0,
    `a low sun: ${sun}°, unveiled`,
  )
  for (const [when, { host, post }, least] of [
    ["08:00", morning, 0.85],
    ["12:00", noon, 0.9],
  ] as const) {
    const fog = post.uFogColor.value,
      shown = fog.clone().multiplyScalar(host.look!.exposure)
    assert.ok(
      warmth(fog) > least && warmth(fog) < 1.1,
      `${when}: white-grey, faintly warm at most (blue/red ${warmth(fog).toFixed(2)})`,
    )
    assert.ok(
      0.2126 * shown.r + 0.7152 * shown.g + 0.0722 * shown.b > 0.4,
      `${when}: a light grey on screen`,
    )
  }
})

// Sampled (shadow-box.long-test.ts and shadow-box.map-test.ts turn the view at more spots). Regression (#89): the host
// sized the key light's shadow box for each frame's yaw, so a turn changed its size on most frames, each change
// redrawing every shadow edge.
test("through an E turn the sky host holds the shadow box on its steps, changing its size a few times", () => {
  const host = new SkyHost(new Group(), { reduced: () => false }),
    r = renderer(),
    t = at(8),
    w = weather("clear", t)
  const steps = ladder(shadowBase(view().view, 8))
  let yaw = 0
  const halves = Array.from({ length: 45 }, (_, k) => {
    if (k > 10) yaw = turnToward(yaw, -QUARTER, 1 / 60)
    host.sky(t + k / 60, 1, w, 10 + k / 60, 0.04, 0)
    host.draw(view(X, Y, yaw), r)
    return host.key.shadow.camera.right
  })
  assert.equal(yaw, -QUARTER, "the turn ended")
  for (const [k, half] of halves.entries())
    assert.ok(
      steps.includes(half),
      `frame ${k}: ${half} m is none of the steps ${steps.join(", ")}`,
    )
  const changes = halves.filter((half, k) => k > 0 && half !== halves[k - 1]).length
  assert.ok(changes > 0 && changes <= 4, `${changes} changes: ${halves.join(", ")}`)
})

test("the sky host runs the water's sparkle phase with sim time, 3 ticks a second, and holds it still where the player asks for less motion", () => {
  const phases = (reduced: boolean) => {
    const host = new SkyHost(new Group(), { reduced: () => reduced }),
      v = view(),
      r = renderer(),
      w = weather("clear", at(12))
    return [10, 10.1, 10.2, 10.45].map((now) => {
      host.sky(at(12), 1, w, now, 0.04, 0)
      host.draw(v, r)
      return SKY_UNIFORMS.uSparkle.value
    })
  }
  assert.deepEqual(phases(true), [0, 0, 0, 0])
  const running = phases(false)
  for (const [i, expected] of [0, 0.3, 0.6, 1.35].entries())
    assert.ok(Math.abs(running[i]! - expected) < 1e-9, `${running[i]} at frame ${i}`)
})

test("the rain splashes tick on the water sparkle's phase, so they hold still where the player asks for less motion, and splash a share of the ground only while it rains", () => {
  const frames = (reduced: boolean, regime: Regime) => {
    const host = new SkyHost(new Group(), { reduced: () => reduced }),
      v = view(),
      r = renderer(),
      w = weather(regime, at(12))
    return [10, 10.1, 10.2, 10.45].map((now) => {
      host.sky(at(12), 1, w, now, 0.04, 0)
      host.draw(v, r)
      return [
        v.splashes.uSplashPhase.value,
        SKY_UNIFORMS.uSparkle.value,
        v.splashes.uSplashShare.value,
      ]
    })
  }
  const held = frames(true, "storm")
  assert.deepEqual(
    held.map(([phase]) => phase),
    [0, 0, 0, 0],
    "held under reduced motion",
  )
  assert.ok(
    held.every(([, , share]) => share! > 0),
    "a storm splashes",
  )
  const running = frames(false, "storm")
  for (const [phase, sparkle] of running) assert.equal(phase, sparkle)
  assert.ok(running[3]![0]! > running[0]![0]!, "the phase runs")
  assert.ok(
    frames(false, "clear").every(([, , share]) => share === 0),
    "no rain, no splash",
  )
})

test("the street lamps' field is filled only while the lamps are on: by day the first frame waits for none", () => {
  assert.equal(drawn(at(12), "clear").host.lit().lamps.length, 0)
  assert.ok(drawn(at(23), "clear").host.lit().lamps.length > 8)
})

test("the sea's swell rolls on with the sim's time and holds still where the player asks for less motion, at the wind's strength either way", () => {
  const swell = (reduced: boolean) => {
    const host = new SkyHost(new Group(), { reduced: () => reduced }),
      t = at(12),
      gale = weather("windy", t)
    return [10, 10.1].map((now) => {
      host.sky(t, 1, gale, now, 0.04, 0)
      host.draw(view(), renderer())
      const at = [...SKY_UNIFORMS.uSwellAt.value.toArray(), SKY_UNIFORMS.uSwell.value]
      // To the micron: the offsets' own rounding is no motion.
      return at.map((v) => Number(v.toFixed(6)))
    })
  }
  const [from, to] = swell(false),
    [still, later] = swell(true)
  assert.notDeepEqual(to, from, "it rolls")
  assert.deepEqual(later, still, "it holds still")
  assert.ok(still![3]! > 0.9 && still![3] === from![3], `a gale's swell either way: ${still![3]}`)
})

test("the sea's swell rolls the way the wind blows at the sea from the first frame, turns after it round the view's focus, and lands on it when the clock jumps", () => {
  const sea = { x: -9330, y: -12925 },
    gale = weather("windy", at(12)),
    turned = { ...gale, windAngle: gale.windAngle + 0.5 }
  const draw = (host: SkyHost, t: number, blows: typeof gale, now: number) => {
    host.sky(t, 1, blows, now, 0.04, 0)
    host.draw(view(sea.x, sea.y), renderer())
  }
  const way = () => {
    const { x, y } = SKY_UNIFORMS.uSwellWay.value
    return Math.atan2(y, x)
  }
  const off = (angle: number) =>
    Math.abs(Math.atan2(Math.sin(way() - angle), Math.cos(way() - angle)))
  const steady = new SkyHost(new Group(), { reduced: () => false }),
    turning = new SkyHost(new Group(), { reduced: () => false })
  draw(steady, at(12), gale, 10)
  draw(turning, at(12), gale, 10)
  assert.ok(off(gale.windAngle) < 1e-6, "the way the wind blows on the first frame")
  let bands = 0
  for (let k = 1; k <= 300; k++) {
    draw(steady, at(12), gale, 10 + k / 10)
    const step = swellAt(sea.x, sea.y).toFixed(9)
    draw(turning, at(12), turned, 10 + k / 10)
    if (Number(step) !== 1) bands++
    assert.equal(
      swellAt(sea.x, sea.y).toFixed(9),
      step,
      `the sea under the focus after ${k / 10} s`,
    )
  }
  assert.ok(bands > 10, `${bands} steps of the sea in a band`)
  const left = off(turned.windAngle)
  assert.ok(left > 0.1 && left < 0.25, `turning after the wind, ${left.toFixed(2)} rad to go`)
  draw(turning, at(15), turned, 40.1)
  assert.ok(off(turned.windAngle) < 1e-6, "on the wind once the clock jumps")
})
