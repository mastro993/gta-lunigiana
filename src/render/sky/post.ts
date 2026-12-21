/**
 * The post pass's atmosphere, after the outlines (`pipeline.ts`): height fog, rain haze,
 * the exposure and the night grade, per low-res texel. The orthographic camera makes each texel's
 * world point exact from the depth texture, so the fog is world-locked (it never swims as the view
 * scrolls) and costs no extra texture taps.
 *
 * - Fog: the valley fog (dense under its top, thinning above it) and the hill cloud (dense over its
 *   base, thinning under it), from the sim's `fogLayers`. A point is veiled by the fog along PATH m of
 *   its view ray, as if the eye stood 60 m from the focus (the camera itself stands 250 m up, inside any
 *   cloud, and the whole ray would grey out the picture): ground deeper than the focus plane (up the
 *   screen, or a valley below a ridge) lies further off and fades more. From a ridge the valley fog
 *   reads as a white sea; inside it, as a veil capped near the player, and thinner around them.
 * - Haze: falling rain and snow veil everything a little, and the ground deeper than the focus plane
 *   (valleys seen from a ridge) more.
 * - Sun shafts (a graphics switch): the fog's path is marched through the key light's shadow map, and
 *   fog the key light cannot reach loses three times the key light's share of its colour (at most
 *   half of it), so ridges, trees and houses cast shadowed beams through the valley fog and the hill
 *   cloud. Only while the sky host draws the shadow pass (`ShaftShadow`), and only on texels with fog.
 * - Distance haze (a graphics switch): ground deeper than the focus plane fades toward the sky's
 *   colour by its depth past the plane, so ridges behind ridges stand in paler layers.
 * - Exposure (the eye's adaptation, from the sky's light), then the grades: an overcast or rainy sky's
 *   flat light takes some colour out (lamps keep theirs), and at night dark texels lose colour toward a
 *   scotopic blue, bright ones (lamps, windows, what they light) keep theirs.
 * - Golden hour (a graphics switch): a tint by the sun's elevation, warmer with the sun low, bluer in
 *   the twilight after sunset and before sunrise (lamps and lit windows keep their colour), none at
 *   noon or at night (`goldenTint`).
 * - The limit (`LIMIT_GLSL`, in the present pass, once every effect has added its light): a texel past
 *   full brightness in any channel is scaled down whole to it, so it keeps its hue. At a night exposure
 *   of 4 a street lamp's pool would otherwise clip its amber to pale lemon, and a headlight's beam on
 *   the grass to lemon green.
 *
 * A clear dry sky at exposure 1 and no night, with the distance haze and the golden hour off, leaves
 * every texel within full brightness exactly as it was (a settled day has none past it).
 *
 * @module render/sky/post
 */
import { Color, Matrix4, type Texture, Vector2, Vector3 } from "three"

import type { FogLayers } from "../../sim/sky/local.ts"
import { linear } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { luminance, type Rgb, smooth } from "./light.ts"

/** Extinction of fog at density 1, per metre (about 100 m of visibility), × density²: a regime's mist (0.3) is a light haze, its fog (0.9) thick. */
const EXTINCTION = 0.03
/** The view ray a point is veiled along, m: `near` at the focus plane plus the depth past it, kept within `least` and `most` (it climbs at sin 30°). */
const PATH = { near: 60, least: 16, most: 240 } as const
/** The valley fog thins over this height above its top, the cloud under its base, m. */
const FALLOFF = { valley: 25, cloud: 40 } as const
/** The most a texel is veiled: `near` at and before the focus plane (the player and the road stay readable in the thickest fog), rising to `far` over `over` m deeper. */
const MOST: { readonly near: number; readonly far: number; readonly over: number } = {
  near: 0.6,
  far: 0.92,
  over: 400,
}
/** Around the player the veil thins to BUBBLE.least of itself, from `near` to `far` m on the ground: the road ahead stays readable. */
const BUBBLE = { least: 0.45, near: 6, far: 50 } as const
/**
 * Rain and snow haze from the precipitation at the focus (rain + 3 × snow, mm/h of water: snow hides
 * more): an optical depth `veil` × p^0.5 everywhere and `perMetre` × p^0.7 per metre of ground deeper
 * than the focus plane.
 */
const HAZE = { snow: 3, veil: 0.05, perMetre: 0.00025 } as const
/**
 * How the fog gathers light, as a level face of albedo PALETTE.fog: the key light as it falls on level
 * ground (`FogLight.key`: a low sun only grazes it, so its orange tints the fog faintly) and the
 * hemisphere, mostly its sky, some ground bounce from under the fog.
 */
const FOG = { sky: 0.8, ground: 0.2 } as const
/**
 * The night grade: a dark texel's colour moves toward its luminance × `tint`, a scotopic blue-grey
 * (Thompson, Shirley & Ferwerda 2002), by `weight` × night, less as the texel brightens from `from` to `to`
 * (lamps, lit windows and what they light keep their colour). The tint multiplies a luminance, so it is
 * no palette colour (its blue is above 1); its own luminance, 0.90, also dims the dark a little.
 */
const SCOTOPIC = { tint: [0.66, 0.9, 1.6], weight: 0.8, from: 0.05, to: 0.35 } as const
/**
 * The sun shafts' march along a texel's fog path: a step per `step` m of it, `least` to `most` steps
 * (the path's 16 to 240 m), skipped where the fog layers' optical depth along it is under `fog` (a
 * veil under 0.2%, less than one 8-bit step). Fog the key light cannot reach loses `gain` × the key
 * light's share of its colour, at most `deepest` of each channel: the share alone, as a level face
 * takes a low winter sun, changed Aulla's fog by at most 7/255 at 09:45 on a fog morning, so no beam
 * showed. Fog the key light reaches keeps its colour.
 */
const SHAFTS = { step: 15, least: 8, most: 16, fog: 0.002, gain: 3, deepest: 0.5 } as const
/**
 * Distance haze: ground past the focus plane fades toward the sky's colour (`Atmosphere.sky`) by an
 * optical depth of `perMetre` per metre past it, so a wood 500 m behind a crest takes 0.39 of the
 * sky's colour, ground 1 km behind 0.63 and 2 km behind 0.86; a town's frame, its ground within
 * 50 m of the plane, changes by under 5%.
 */
const DISTANCE_HAZE = { perMetre: 0.001 } as const
/**
 * The golden hour's tint by the sun's elevation, degrees: `warm` at full from `warm.full[0]` to
 * `warm.full[1]`, in from `warm.from` and gone by `warm.to`; `blue`, the twilight's, at full from
 * `blue.full[0]` down to `blue.full[1]`, in from `blue.from` and gone by `blue.to` (the night grade
 * has taken over). Each colour is scaled to a luminance of 1, so the tint moves the hue, not the
 * brightness. The warm, the low sun's, takes the whole frame; the twilight's blue spares bright
 * texels as the grades do, so lamps and lit windows keep their colour at dusk.
 */
const GOLDEN_HOUR = {
  warm: { colour: [1.15, 1, 0.75], from: -1, full: [2, 6], to: 15 },
  blue: { colour: [0.86, 0.96, 1.2], from: 0, full: [-3, -6], to: -10 },
} as const
/** View distance of the focus plane, m (pipeline's DISTANCE): haze grows past it. */
const FOCUS_DEPTH = 500
const NEAR = 1

/** The post pass's uniforms (pipeline's post pass holds these very cells): the camera's, written by PixelView.render, and the atmosphere's, by `writePost`. */
export const makePost = () => ({
  /** The snapped camera's position and axes, three space, and metres per texel. */
  uCamPos: { value: new Vector3() },
  uRight: { value: new Vector3(1, 0, 0) },
  uUp: { value: new Vector3(0, 1, 0) },
  uBack: { value: new Vector3(0, 0, 1) },
  uTexel: { value: 0.125 },
  /** The view's focus, three space. */
  uFocus: { value: new Vector3() },
  /** Valley fog: top (render y), extinction per m, fall-off above the top (m). */
  uValley: { value: new Vector3(0, 0, FALLOFF.valley) },
  /** Hill cloud: base (render y), extinction per m, fall-off under the base (m). */
  uCloud: { value: new Vector3(0, 0, FALLOFF.cloud) },
  /** Haze: optical depth everywhere, and per metre past the focus plane. */
  uHaze: { value: new Vector2() },
  uFogMost: { value: MOST.near },
  uFogColor: { value: new Color() },
  uExposure: { value: 1 },
  uNight: { value: 0 },
  uGrey: { value: 0 },
  /** The distance haze's switch (`applyGraphics`) and the sky's colour it fades toward. */
  uDistanceHaze: { value: false },
  uSkyColor: { value: new Color() },
  /** The golden hour's switch (`applyGraphics`) and this frame's tints (`goldenTint`). */
  uGoldenHour: { value: false },
  uGoldenWarm: { value: new Color(1, 1, 1) },
  uGoldenBlue: { value: new Color(1, 1, 1) },
  /**
   * The sun shafts: whether this frame marches the fog (the sky host's decision: the switch on and
   * the shadow pass drawn), the key light's shadow map, its matrix and depth bias (`ShaftShadow`),
   * and what fog in a shadow loses of the fog colour (`Atmosphere.shade`).
   */
  uSunShafts: { value: false },
  tShadow: { value: null as Texture | null },
  uShadowMatrix: { value: new Matrix4() },
  uShadowBias: { value: 0 },
  uFogShade: { value: new Color() },
  /** What the hill's rock adds to the clear colour where the see-through cut leaves nothing drawn (`CUT_ROCK_GLSL`), lit like the ground: the sky host writes it. */
  uCutRock: { value: new Color() },
})
/** One view's post uniforms. */
export type PostUniforms = ReturnType<typeof makePost>

/**
 * The post pass's GLSL: the uniforms above and `vec3 atmosphere(vec3 c, vec2 t, float d)`, the
 * linear colour `c` of target texel `t` at depth-buffer distance `d` (m past the near plane) after
 * fog with its sun shafts, haze, distance haze, exposure, the night grade and the golden hour,
 * unlimited (past full brightness where lamps light it). The including shader declares `uRtSize` and
 * `uDepthRange`.
 */
export const POST_GLSL = /* glsl */ `
  uniform vec3 uCamPos;
  uniform vec3 uRight;
  uniform vec3 uUp;
  uniform vec3 uBack;
  uniform float uTexel;
  uniform vec3 uFocus;
  uniform vec3 uValley;
  uniform vec3 uCloud;
  uniform vec2 uHaze;
  uniform float uFogMost;
  uniform vec3 uFogColor;
  uniform float uExposure;
  uniform float uNight;
  uniform float uGrey;
  uniform bool uDistanceHaze;
  uniform vec3 uSkyColor;
  uniform bool uGoldenHour;
  uniform vec3 uGoldenWarm;
  uniform vec3 uGoldenBlue;
  uniform bool uSunShafts;
  uniform sampler2D tShadow;
  uniform mat4 uShadowMatrix;
  uniform float uShadowBias;
  uniform vec3 uFogShade;
  uniform vec3 uCutRock;

  // Fog in heights [a, b] per unit extinction: the valley layer (full under its top, falling off over it) and the cloud (full over its base, falling off under it).
  float valleyFog(float a, float b) {
    float top = uValley.x, h = uValley.z;
    return max(min(b, top) - a, 0.0) + h * (exp(-max(a - top, 0.0) / h) - exp(-max(b - top, 0.0) / h));
  }
  float cloudFog(float a, float b) {
    float base = uCloud.x, h = uCloud.z;
    return max(b - max(a, base), 0.0) + h * (exp(-(base - min(b, base)) / h) - exp(-(base - min(a, base)) / h));
  }
  // Extinction per metre at height y: the valley layer's and the cloud's, what valleyFog and cloudFog integrate.
  float fogDensity(float y) {
    return uValley.y * exp(-max(y - uValley.x, 0.0) / uValley.z) + uCloud.y * exp(-max(uCloud.x - y, 0.0) / uCloud.z);
  }
  // Sun shafts: the share of the fog on the path from p toward the eye, up to height b, that the key light reaches, each
  // step weighted by its fog and by the fog between it and the eye; 1 where nothing shadows it. The shadow camera is
  // orthographic (w is 1), and a point outside its box is lit, as three's own lookup has it.
  float sunlit(vec3 p, float b) {
    float len = 2.0 * (b - p.y);
    int n = int(clamp(ceil(len / ${SHAFTS.step.toFixed(1)}), ${SHAFTS.least.toFixed(1)}, ${SHAFTS.most.toFixed(1)}));
    float ds = len / float(n), lit = 0.0, sum = 0.0, depth = 0.0;
    for (int i = n - 1; i >= 0; i--) {
      vec3 q = p + uBack * ((float(i) + 0.5) * ds);
      float k = fogDensity(q.y), w = k * exp(-depth);
      depth += k * ds;
      vec3 s = (uShadowMatrix * vec4(q, 1.0)).xyz;
      s.z += uShadowBias;
      bool inside = all(greaterThanEqual(s.xy, vec2(0.0))) && all(lessThanEqual(s.xy, vec2(1.0))) && s.z <= 1.0;
      lit += w * (inside ? step(s.z, textureLod(tShadow, s.xy, 0.0).r) : 1.0);
      sum += w;
    }
    return sum > 0.0 ? lit / sum : 1.0;
  }

  vec3 atmosphere(vec3 c, vec2 t, float d) {
    float dist = ${NEAR.toFixed(1)} + d;
    vec2 plane = (t + 0.5 - 0.5 * uRtSize) * uTexel;
    vec3 p = uCamPos + uRight * plane.x + uUp * plane.y - uBack * dist;
    float beyond = dist - ${FOCUS_DEPTH.toFixed(1)};
    // The view ray climbs at sin 30°: a path of 2h m spans h m of height.
    float b = p.y + 0.5 * clamp(${PATH.near.toFixed(1)} + beyond, ${PATH.least.toFixed(1)}, ${PATH.most.toFixed(1)});
    float fog = 2.0 * (uValley.y * valleyFog(p.y, b) + uCloud.y * cloudFog(p.y, b));
    float tau = fog + uHaze.x + uHaze.y * max(beyond, 0.0);
    float most = mix(uFogMost, ${MOST.far.toFixed(2)}, smoothstep(0.0, ${MOST.over.toFixed(1)}, beyond));
    float bubble = mix(${BUBBLE.least.toFixed(2)}, 1.0, smoothstep(${BUBBLE.near.toFixed(1)}, ${BUBBLE.far.toFixed(1)}, length(p.xz - uFocus.xz)));
    vec3 fogColor = uFogColor;
    // Sun shafts: the fog's share of the veil the key light cannot reach loses the shade.
    if (uSunShafts && fog > ${SHAFTS.fog.toFixed(3)}) fogColor -= uFogShade * (1.0 - sunlit(p, b)) * fog / tau;
    c = mix(c, fogColor, min(1.0 - exp(-tau), most) * bubble);
    // Distance haze: ground deeper than the focus plane fades toward the sky; where nothing is drawn the clear colour stays.
    if (uDistanceHaze && d < uDepthRange - 1.0) c = mix(c, uSkyColor, 1.0 - exp(-${DISTANCE_HAZE.perMetre.toFixed(5)} * max(beyond, 0.0)));
    c *= uExposure;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // Overcast and rain: flat light, duller colours; lamps and lit windows (bright on screen) keep theirs.
    c = mix(c, vec3(l), uGrey * (1.0 - smoothstep(0.3, 0.7, l)));
    // Night: dark texels shift toward a scotopic blue-grey; lamps and lit windows keep their colour.
    c = mix(c, l * vec3(${SCOTOPIC.tint.map((v) => v.toFixed(2)).join(", ")}), ${SCOTOPIC.weight.toFixed(2)} * uNight * (1.0 - smoothstep(${SCOTOPIC.from.toFixed(2)}, ${SCOTOPIC.to.toFixed(2)}, l)));
    // Golden hour: the low sun warms the whole frame; the twilight's blue spares lamps and lit windows.
    if (uGoldenHour) c *= uGoldenWarm * mix(uGoldenBlue, vec3(1.0), smoothstep(0.3, 0.7, l));
    return c;
  }
`

/**
 * `vec3 limit(vec3 c)`: past full brightness (a lamp's pool, a headlight's beam at a night exposure) a
 * texel dims as a whole instead of clipping per channel, so it keeps its hue.
 */
export const LIMIT_GLSL = /* glsl */ `
  vec3 limit(vec3 c) { return c / max(1.0, max(c.r, max(c.g, c.b))); }
`

/** The atmosphere's settings for one frame: fog layers (render y), haze, the cap, the lit fog colour and the sky's colour. */
export interface Atmosphere {
  readonly valley: { readonly top: number; readonly density: number }
  readonly cloud: { readonly base: number; readonly density: number }
  readonly haze: { readonly veil: number; readonly perMetre: number }
  readonly most: number
  readonly colour: Rgb
  /** What fog the key light cannot reach loses of `colour` (the sun shafts): `SHAFTS.gain` × the key light's share, at most `SHAFTS.deepest` of it. */
  readonly shade: Rgb
  /** What the distance haze fades toward: the hemisphere's sky as a white face takes it (its colour / π). */
  readonly sky: Rgb
}

/**
 * The scene's light as the fog gathers it (linear, a lightning flash included): the key light on level
 * ground (colour × intensity × the sine of its elevation), and the hemisphere's sky and ground colours × its intensity.
 */
export interface FogLight {
  readonly key: Rgb
  readonly sky: Rgb
  readonly ground: Rgb
}

const FOG_COLOUR = linear(PALETTE.fog)

/** The atmosphere for `layers` (the sim's fog, m a.s.l.), the rain and snow falling at the focus (mm/h) and the scene's `light`. */
export const atmosphere = (
  layers: FogLayers,
  falling: { readonly rain: number; readonly snow: number },
  light: FogLight,
): Atmosphere => {
  const p = Math.max(0, falling.rain) + HAZE.snow * Math.max(0, falling.snow)
  const gather = (c: 0 | 1 | 2) =>
    (FOG_COLOUR[c] * (light.key[c] + FOG.sky * light.sky[c] + FOG.ground * light.ground[c])) /
    Math.PI
  const shade = (c: 0 | 1 | 2) =>
    Math.min((SHAFTS.gain * FOG_COLOUR[c] * light.key[c]) / Math.PI, SHAFTS.deepest * gather(c))
  return {
    valley: { top: yOf(layers.valleyTop), density: EXTINCTION * layers.valleyDensity ** 2 },
    cloud: { base: yOf(layers.cloudBase), density: EXTINCTION * layers.cloudDensity ** 2 },
    haze: { veil: HAZE.veil * p ** 0.5, perMetre: HAZE.perMetre * p ** 0.7 },
    most: MOST.near,
    colour: [gather(0), gather(1), gather(2)],
    shade: [shade(0), shade(1), shade(2)],
    sky: [light.sky[0] / Math.PI, light.sky[1] / Math.PI, light.sky[2] / Math.PI],
  }
}

const toLuminanceOne = (c: Rgb): Rgb => {
  const l = luminance(c)
  return [c[0] / l, c[1] / l, c[2] / l]
}
const WARM = toLuminanceOne(GOLDEN_HOUR.warm.colour),
  BLUE = toLuminanceOne(GOLDEN_HOUR.blue.colour)

/** The golden hour's two tints: the low sun's warm one and the twilight's blue one. */
export interface GoldenTint {
  readonly warm: Rgb
  readonly blue: Rgb
}

/**
 * The golden hour's tints for the sun `elevation` degrees up, by the share of the sun's light the
 * clouds let through (`Lighting.direct`): warmer with the sun low, bluer in the twilight, both
 * exactly white at noon and at night and under a full overcast.
 */
export const goldenTint = (elevation: number, direct: number): GoldenTint => {
  const { warm, blue } = GOLDEN_HOUR
  const w =
      direct *
      smooth(warm.from, warm.full[0], elevation) *
      (1 - smooth(warm.full[1], warm.to, elevation)),
    b =
      direct *
      smooth(blue.from, blue.full[0], elevation) *
      (1 - smooth(blue.full[1], blue.to, elevation))
  const toward = (c: Rgb, share: number): Rgb => [
    1 + (c[0] - 1) * share,
    1 + (c[1] - 1) * share,
    1 + (c[2] - 1) * share,
  ]
  return { warm: toward(WARM, w), blue: toward(BLUE, b) }
}

/**
 * What the sun shafts read this frame: the key light's shadow map (its depth texture), its matrix
 * (the key light's own, held by reference: three works it out in the shadow pass, after the sky
 * host's draw and before the post pass) and its depth bias.
 */
interface ShaftShadow {
  readonly map: Texture
  readonly matrix: Matrix4
  readonly bias: number
}

/** The exposure, the night and weather grades, the golden hour's tints, the focus (three space) and the sun shafts' shadow the post pass takes besides the atmosphere. */
export interface PostView {
  readonly exposure: number
  readonly night: number
  readonly grey: number
  readonly golden: GoldenTint
  readonly x: number
  readonly y: number
  readonly z: number
  /** The key light's shadow to march the fog through, or undefined when no march runs (the switch off, or no shadow pass drawn). */
  readonly shafts: ShaftShadow | undefined
}

/** Writes `a` and `view` into `post`'s cells (in place: the post pass holds them), the switches' effects included, on or off. */
export const writePost = (post: PostUniforms, a: Atmosphere, view: PostView): void => {
  post.uValley.value.set(a.valley.top, a.valley.density, FALLOFF.valley)
  post.uCloud.value.set(a.cloud.base, a.cloud.density, FALLOFF.cloud)
  post.uHaze.value.set(a.haze.veil, a.haze.perMetre)
  post.uFogMost.value = a.most
  post.uFogColor.value.setRGB(a.colour[0], a.colour[1], a.colour[2])
  post.uExposure.value = view.exposure
  post.uNight.value = view.night
  post.uGrey.value = view.grey
  post.uFocus.value.set(view.x, view.y, view.z)
  post.uSkyColor.value.setRGB(a.sky[0], a.sky[1], a.sky[2])
  const { warm, blue } = view.golden
  post.uGoldenWarm.value.setRGB(warm[0], warm[1], warm[2])
  post.uGoldenBlue.value.setRGB(blue[0], blue[1], blue[2])
  post.uFogShade.value.setRGB(a.shade[0], a.shade[1], a.shade[2])
  const shafts = view.shafts
  post.uSunShafts.value = shafts !== undefined
  if (shafts === undefined) return
  post.tShadow.value = shafts.map
  post.uShadowMatrix.value = shafts.matrix
  post.uShadowBias.value = shafts.bias
}
