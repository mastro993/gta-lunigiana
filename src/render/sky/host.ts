/**
 * The sky host: the page's one sky. The render schedule's DrawSky hands it the game clock, the
 * weather, the sim time, the steps' lightning and the cars with lamps on; once the camera has moved,
 * `draw` works out this frame's light (`light.ts`) and the sky frame every effect reads, then drives
 * the key light (the sun, or the moon at night) and its shadow box, the hemisphere, the clear colour,
 * the shared uniforms, the post pass's fog, sun shafts, exposure and rain splashes, the rain and snow, the bolts,
 * the headlights, the street lamps' light and their lamp beams, and hands the surface weather (snow, wet ground, cloud
 * shadows, the trees' bend) and the sea's swell their uniforms. Every light and weather mesh is made here at
 * construction, before the first frame compiles the shaders, and is driven only by colour and
 * intensity after. Host state for the page's life: it is recomputed from the saved clock and
 * weather each frame, and the shadow box's held size starts afresh on the view's own step, so a
 * loaded save needs nothing.
 *
 * @module render/sky/host
 */
import { Color, DirectionalLight, HemisphereLight, type Object3D, Vector2, Vector3 } from "three"

import { type LightningValue, STEP, type WeatherValue } from "../../sim/index.ts"
import { moonAt, moonPhase } from "../../sim/sky/astro.ts"
import { airAt, snowAspect } from "../../sim/sky/climate.ts"
import { sunOver } from "../../sim/sky/day.ts"
import { type Season, seasonOn } from "../../sim/sky/leaves.ts"
import { conditionsAt, type FogLayers, fogLayers, windAt } from "../../sim/sky/local.ts"
import { place } from "../../sim/sky/place.ts"
import type { Lights } from "../actor-shadows.ts"
import { linear } from "../geometry.ts"
import type { ShadowLevel } from "../graphics.ts"
import { applyFlowers } from "../ground-cover/material.ts"
import { farTerrainY, yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { type PixelView, viewAxes, WIDEST_VIEW } from "../pipeline.ts"
import { followSun, type HeldBox, holdBox, shadowBase, shadowFit } from "../shadow-box.ts"
import { writeSplashes } from "../splashes.ts"
import { terrainAgainst } from "../terrain-ceiling.ts"
import { SHADE_UNIFORMS } from "./actor-shade.ts"
import { airFor, LampBeams } from "./beams.ts"
import { type SkyFrame } from "./frame.ts"
import { HILL_UNIFORMS, HillShade } from "./hill-shade.ts"
import { LampField } from "./lamp-field.ts"
import {
  aimToward,
  type Aim,
  ease,
  easeLog,
  keyDirection,
  type Lighting,
  luminance,
  noonLight,
  type Rgb,
  skyLight,
} from "./light.ts"
import { Bolts } from "./lightning.ts"
import { type LitCar, NightLights } from "./night-lights.ts"
import { atmosphere, goldenTint, writePost } from "./post.ts"
import { Precipitation } from "./precipitation.ts"
import { applySeason } from "./season.ts"
import { advanceSparkle } from "./shine.ts"
import { applySurface, driftClouds } from "./surface.ts"
import { type GustFront, rollGusts } from "./sway.ts"
import { applySwell, rollSwell, stillSwell } from "./swell.ts"
import { applyFrame } from "./uniforms.ts"

/** The key light's shadow map, texels a side at each Shadows level that draws it (graphics settings), and normal bias, m (depth bias and range: followSun). */
const SHADOW = { size: { normal: 2048, sharp: 4096 }, normalBias: 0.05 } as const
/** Under this key-light intensity the shadow pass is skipped (night without a moon): the biggest GPU item, saved without a recompile. */
const KEY_DARK = 0.002
/** The eye adapts with this time constant, s of sim time; the lamps fade on and off with this one. */
const ADAPT_TAU = 1.5
const LAMPS_TAU = 1.2
/** A clock jump (the dev menu) of more than this many game seconds beyond the clock's run lands the exposure and the lamps at once. */
const JUMP = 1800
/** Longest frame step eased, s. */
const MAX_DT = 0.25
/** A full lightning flash adds this much up-face light on screen (× the flash colour, over the exposure): about a clear noon's, briefly. */
const FLASH_LIGHT = 2.4
const FLASH = linear(PALETTE.flash)
const FOREST = linear(PALETTE.forestDark),
  STONE = linear(PALETTE.stoneDark),
  /** From the forest to the stone: what the see-through cut's rock adds to the clear colour. */
  ROCK: Rgb = [STONE[0] - FOREST[0], STONE[1] - FOREST[1], STONE[2] - FOREST[2]]

/** The sim's sky this frame, as DrawSky reads it. */
interface SkyRead {
  /** Game time (Unix UTC s, fractional: seconds + alpha · rate), the clock's rate, the weather, and sim time (s). */
  readonly seconds: number
  readonly rate: number
  readonly weather: WeatherValue
  readonly now: number
  /** What the rivers carry, m³/s per km² (`SkyViewModel.flow`). */
  readonly flow: number
  /** How dry the woods are, 0 to 1 (`drynessOf` in sim/water/flow). */
  readonly dryness: number
}

/** What the sky host reads of the view (a `PixelView`): where it looks, its turn and zoom, its size, its post uniforms and its rain splashes'. */
type HostView = Pick<PixelView, "focus" | "yaw" | "texelsPerMetre" | "view" | "post" | "splashes">
/** What the sky host sets on the renderer (a `WebGLRenderer`): the shadow pass's switch and the clear colour. */
interface HostRenderer {
  readonly shadowMap: { autoUpdate: boolean; needsUpdate: boolean }
  setClearColor(color: Color): unknown
}

/** What the sky host drew last frame, for the dev handle `gta.skyLook`. */
export interface SkyLook {
  readonly frame: SkyFrame
  readonly sun: { readonly elevation: number; readonly azimuth: number }
  readonly moon: { readonly elevation: number; readonly azimuth: number; readonly lit: number }
  readonly light: Lighting
  readonly aim: Aim
  readonly exposure: number
  readonly shadows: boolean
  readonly fog: FogLayers
  readonly here: ReturnType<typeof conditionsAt>
}

const setRgb = (c: Color, rgb: Rgb, k = 1): Color => c.setRGB(rgb[0] * k, rgb[1] * k, rgb[2] * k)

/** The page's sky: make it once, before the first frame, and add nothing to the scene's lights after. */
export class SkyHost {
  /** The key light: the sun by day, the moon by night (one light, one shadow map: no recompiles). */
  readonly key = new DirectionalLight(PALETTE.sun, 2)
  /** Sky from above, bounce from the ground: shaded walls stay readable. */
  readonly hemisphere = new HemisphereLight(PALETTE.skyNoon, PALETTE.groundNoon, 1.8)
  /** Rain and snow around the focus. */
  readonly precipitation = new Precipitation()
  /** Lightning bolts and the scene flash. */
  readonly bolts: Bolts
  /** Headlight beams. */
  readonly lights: NightLights
  /** The street lamps round the view, which light every lit material. */
  readonly lampField = new LampField()
  /** The night lights' beams in rain, snow or fog. */
  readonly beams = new LampBeams()
  /** The Sun shafts switch (graphics settings): the fog is marched through the shadow map only while the shadow pass runs too. */
  sunShafts = false
  /** The Lamp beams switch (graphics settings): the beams show only while the lamps are on in rain, snow or fog too. */
  lampBeams = false
  /** Toward the key light this frame, three space, where it really stands (cast from at least SHADOW_FLOOR up). */
  readonly toKey = new Vector3()
  /** The sky frame drawn last. */
  frame: SkyFrame | undefined
  /** What was drawn last (dev handle). */
  look: SkyLook | undefined
  /** This frame's season, from DrawSky on (the see-through cut lets the sight line through the crowns out of leaf). */
  season: Season | undefined
  private read: SkyRead | undefined
  private readonly strikes: Array<LightningValue> = []
  private readonly cars: Array<LitCar> = []
  /** Whether the player asks for less motion, asked each frame (a traffic car's indicators glow steadily, DrawSky). */
  readonly reduced: () => boolean
  /** Where the hills hide the sun from the ground round the view. */
  private readonly hills = new HillShade()
  private aim: Aim | undefined
  private exposure = 1
  private lamps = 0
  private last: SkyRead | undefined
  private shadows = true
  private level: ShadowLevel = "normal"
  private levelMoved = false
  private axes = viewAxes(0)
  private axesYaw = 0
  /** A texel along the screen's right and up, three space: where the bolts draw their lines again. */
  private readonly across = { right: new Vector3(), up: new Vector3() }
  /** The key light's shadow box, its size held in steps (`holdBox`), and the zoom it was held at, texels per metre. */
  private box: HeldBox | undefined
  private boxZoom = 0
  private readonly clear = new Color()
  private readonly skyRadiance = new Color()
  /** How far the cloud shadows have drifted with the wind, map metres. */
  private readonly clouds = new Vector2()
  /** The trees' gust front, carried on by the wind and turned with it round the player. */
  private readonly gusts: GustFront = { downwind: new Vector3(), shift: 0 }
  /** The sea's swell, carried on by the wind and turned with it round the player. */
  private readonly swell = stillSwell()
  /** The water's sparkle phase, ticks (`advanceSparkle`), which the rain splashes tick on too. */
  private sparkle = 0

  /** Makes every light and weather mesh and adds them to `scene`; `reduced` says, each frame, whether the player asks for less motion (bolts stop flickering, the water's sparkle, the sea's swell and the rain splashes hold still). */
  constructor(scene: Object3D, options: { readonly reduced: () => boolean }) {
    this.reduced = options.reduced
    this.key.castShadow = true
    this.key.shadow.mapSize.setScalar(SHADOW.size.normal)
    this.key.shadow.normalBias = SHADOW.normalBias
    this.bolts = new Bolts() // `reduced` is read each frame
    scene.add(
      this.key,
      this.key.target,
      this.hemisphere,
      this.precipitation.object,
      this.bolts.object,
      this.beams.mesh,
    )
    this.lights = new NightLights(scene)
  }

  /**
   * DrawSky: the game time `seconds` (fractional), the clock's `rate`, the `weather`, sim time `now` (s), the rivers'
   * `flow` (m³/s per km²) and the woods' `dryness` (0 to 1) this frame; the cars' list starts empty.
   */
  sky(
    seconds: number,
    rate: number,
    weather: WeatherValue,
    now: number,
    flow: number,
    dryness: number,
  ): void {
    this.read = { seconds, rate, weather, now, flow, dryness }
    this.season = seasonOn(seconds)
    this.cars.length = 0
  }

  /** DrawSky: a `Lightning` event from the steps since the last frame. */
  strike(lightning: LightningValue): void {
    this.strikes.push(lightning)
  }

  /** DrawSky: a car with its lamps on this frame (traffic, and the player's). */
  car(car: LitCar): void {
    this.cars.push(car)
  }

  /**
   * The Shadows switch (graphics settings), from the next draw: Off skips the shadow pass and sets
   * the map's darkening to 0, as the lit programs still sample the stale map; Normal and Sharp draw
   * the 2048 and 4096 maps (three resizes the map on its next pass, the one a change of level
   * forces). The hills' shade goes with it. Off keeps a map of Normal's size, so leaving Sharp for Off frees the bigger one. No
   * light changes, so nothing compiles.
   */
  shadowLevel(level: ShadowLevel): void {
    if (level === this.level) return
    this.level = level
    this.levelMoved = true
    this.key.shadow.intensity = level === "off" ? 0 : 1
    SHADE_UNIFORMS.uActorShadows.value = level !== "off"
    this.key.shadow.mapSize.setScalar(SHADOW.size[level === "off" ? "normal" : level])
  }

  /** What shines on the night's streets, as `draw` left it: how far the lamps are on, the lamps round the view and the headlights. */
  lit(): Lights {
    return { on: this.frame?.lamps ?? 0, lamps: this.lampField.lamps, beams: this.lights.spots }
  }

  /** After the camera has moved: this frame's light, shadows, fog, rain, bolts and night lights for `view`. */
  draw(view: HostView, renderer: HostRenderer): void {
    const read = this.read
    if (read === undefined) return
    const { seconds, weather, now } = read,
      focus = view.focus
    const x = focus.x,
      y = -focus.z,
      z = focus.y - yOf(0)
    const last = this.last,
      dt = last === undefined ? 0 : Math.min(MAX_DT, Math.max(0, now - last.now))
    const jumped =
      last === undefined ||
      Math.abs(seconds - last.seconds) > JUMP + (Math.abs(read.rate) * dt) / STEP.dt
    this.last = read

    // The sun and the moon over the loaded map's origin (`sunOver` reads the same place).
    const { lat, lon } = place(),
      sun = sunOver(seconds),
      moon = moonAt(seconds, lat, lon),
      lit = moonPhase(sun, moon).illuminated
    const here = conditionsAt(seconds, weather, x, y, z),
      fog = fogLayers(seconds, weather)
    const light = skyLight({
      sun,
      moon,
      moonLit: lit,
      cloud: weather.cloud,
      precip: here.rain + here.snow,
      storm: weather.storm,
      fog: here.fog,
      snowCover: here.snowCover,
    })
    this.exposure = jumped ? light.exposure : easeLog(this.exposure, light.exposure, dt, ADAPT_TAU)
    this.lamps = jumped ? light.lamps : ease(this.lamps, light.lamps, dt, LAMPS_TAU)
    const exposure = this.exposure

    this.bolts.reduced = this.reduced()
    for (const l of this.strikes)
      this.bolts.strike(l, farTerrainY(l.x, l.y), l.step * STEP.dt, focus)
    this.strikes.length = 0
    if (view.yaw !== this.axesYaw) [this.axes, this.axesYaw] = [viewAxes(view.yaw), view.yaw]
    const texel = 1 / view.texelsPerMetre
    this.across.right.copy(this.axes.right).multiplyScalar(texel)
    this.across.up.copy(this.axes.up).multiplyScalar(texel)
    const flash = this.bolts.update({ now }, this.across),
      flashLight = (flash * FLASH_LIGHT) / exposure

    // The key light: aimed in steps (hard shadow edges must not crawl), fixed in the sky whichever way the view looks; its shadow pass skipped when it is dark.
    const key = light.key
    this.aim = aimToward(this.aim, key.azimuth, key.elevation)
    keyDirection(this.aim, this.toKey)
    setRgb(this.key.color, key.color)
    this.key.intensity = key.intensity
    // The hills shade the sun's light where it truly stands. They take it until it has gone out under the horizon (1° under), so no ground in their shade lights up as it sets.
    const hills = this.level !== "off" && key.body === "sun"
    HILL_UNIFORMS.uHillShade.value = hills
    if (hills) this.hills.follow(x, y, seconds)
    // Its shadow box covers the ground the view shows, its size held in steps (a change of size redraws every shadow edge).
    const zoom = view.texelsPerMetre,
      fit = shadowFit(
        focus,
        this.axes,
        view.view.x / zoom,
        view.view.y / zoom,
        this.toKey,
        (gx, gz, y) => terrainAgainst(gx, -gz, y),
      )
    // Its wait to shrink holds while the zoom eases (about 1.8 s), so a zoom change moves it once.
    this.box = holdBox(
      this.box,
      fit.half,
      shadowBase(view.view, zoom),
      zoom === this.boxZoom ? dt : 0,
    )
    this.boxZoom = zoom
    followSun(this.key, focus, this.toKey, { ...fit, half: this.box.half })
    // Shadows Off, dark, or every texel under an overcast sky's cloud shadow: no shadow to draw.
    const shadows = this.level !== "off" && key.intensity * light.direct > KEY_DARK
    if (shadows !== this.shadows || this.frame === undefined || this.levelMoved) {
      renderer.shadowMap.autoUpdate = shadows
      // Once on the first frame (it notes the shadow type there, on the title card), whenever it
      // comes back, and on a change of level (Off's map is stale; Sharp's resizes on this pass).
      renderer.shadowMap.needsUpdate = true
      this.shadows = shadows
      this.levelMoved = false
    }

    // The hemisphere carries the flash: one smooth pulse of light over the whole scene, as bright on screen by day as by night.
    const sky: Rgb = [
      light.sky[0] * light.hemisphere + FLASH[0] * flashLight,
      light.sky[1] * light.hemisphere + FLASH[1] * flashLight,
      light.sky[2] * light.hemisphere + FLASH[2] * flashLight,
    ]
    const ground: Rgb = [
      light.ground[0] * light.hemisphere + FLASH[0] * flashLight * 0.5,
      light.ground[1] * light.hemisphere + FLASH[1] * flashLight * 0.5,
      light.ground[2] * light.hemisphere + FLASH[2] * flashLight * 0.5,
    ]
    setRgb(this.hemisphere.color, sky)
    setRgb(this.hemisphere.groundColor, ground)
    this.hemisphere.intensity = 1
    const irradiance = light.irradiance + flashLight * luminance(FLASH)
    // Where nothing is drawn (off the map), dark forest lit like the ground; within the see-through cut, inside a hill, its rock (as a shift from the forest).
    renderer.setClearColor(setRgb(this.clear, FOREST, irradiance / noonLight()))
    setRgb(view.post.uCutRock.value, ROCK, irradiance / noonLight())

    const frame: SkyFrame = {
      now,
      night: light.night,
      lamps: this.lamps,
      ambient: irradiance / noonLight(),
      flash,
      wind: windAt(weather, z),
      rain: here.rain,
      snow: here.snow,
    }
    this.frame = frame
    applyFrame(frame, exposure)
    // The fog gathers the key light that comes through the clouds as level ground takes it: a low sun only grazes its top.
    const through =
      key.intensity * light.direct * Math.max(0, Math.sin((key.elevation * Math.PI) / 180))
    const keyLight: Rgb = [key.color[0] * through, key.color[1] * through, key.color[2] * through]
    // three makes the shadow map on the first shadow pass: no march before it.
    const map = this.key.shadow.map?.depthTexture ?? null,
      shafts =
        this.sunShafts && shadows && map !== null
          ? { map, matrix: this.key.shadow.matrix, bias: this.key.shadow.bias }
          : undefined
    // A flash lights the dark too: the night grade lifts while it lasts.
    writePost(view.post, atmosphere(fog, here, { key: keyLight, sky, ground }), {
      exposure,
      night: light.night * (1 - flash),
      grey: light.grey,
      golden: goldenTint(sun.elevation, light.direct),
      x: focus.x,
      y: focus.y,
      z: focus.z,
      shafts,
    })
    const sparkle = (this.sparkle = advanceSparkle(this.sparkle, dt, this.reduced()))
    writeSplashes(view.splashes, here.rain, sparkle)

    const how = jumped ? "lands" : this.reduced() ? "holds" : "rolls"
    rollSwell(this.swell, windAt(weather, 0), { x, y }, dt, how)
    applySwell(this.swell)
    applySeason(this.season!, read.dryness)
    applyFlowers(seconds)
    applySurface({
      snowLine: weather.snowLine,
      snowAspect: snowAspect(seconds),
      wet: weather.wet,
      air: airAt(seconds, weather, sun),
      cloudCover: weather.cloud,
      cloudOffset: driftClouds(this.clouds, frame.wind, dt),
      wind: frame.wind,
      gustShift: rollGusts(this.gusts, frame.wind, focus, dt),
      rain: here.rain,
      flow: read.flow,
      texelsPerMetre: view.texelsPerMetre,
      viewRight: this.axes.right,
      // A mirror shows the sky's radiance: a white Lambert face under the hemisphere's sky colour (× its intensity 1) returns it / π.
      skyColour: this.skyRadiance.copy(this.hemisphere.color).multiplyScalar(1 / Math.PI),
      sparkle,
    })
    this.precipitation.update(frame, focus, this.axes, view.texelsPerMetre, {
      width: (view.view.x / view.view.y) * WIDEST_VIEW,
      height: WIDEST_VIEW,
    })
    this.lights.update(frame, focus, this.cars)
    // By day no material reads it: the start, at 08:00, waits for no lamp.
    if (frame.lamps > 0) this.lampField.follow(x, y)
    this.beams.update(this.lights.spots, this.lampField.lamps, {
      on: this.lampBeams,
      lamps: frame.lamps,
      air: airFor(here),
    })
    this.look = {
      frame,
      sun: { elevation: sun.elevation, azimuth: sun.azimuth },
      moon: { elevation: moon.elevation, azimuth: moon.azimuth, lit },
      light,
      aim: this.aim,
      exposure,
      shadows,
      fog,
      here,
    }
  }
}
