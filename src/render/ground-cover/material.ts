/**
 * The ground cover's material: the terrain's lit weather variant (its wet ground, snow, cloud
 * shadows and see-through cut, `patchShader` in render/sky/surface) without the wood floor's
 * litter, whose vertex shader stands each shape on its spot (`layCover`) turned and sized by its
 * code. A blade, a stem and a head take the light of the ground face they stand on (the code's
 * north and east parts), a stone its own faces'. A tuft, a flower or a stone sinks away where the
 * terrain shows snow, by the terrain's rule at its root, and its fragments draw the snow by that
 * face too, not by their own normal; the grass dries toward straw with the summer drought
 * (`uDryness`); a flower's stem and head show only while it is open, else it is a tuft; and the
 * blades' and flowers' tips sway in whole texels with the crowns' wind (the sway uniforms the sky
 * host writes). No switch compiles it: it is warmed with the stand-ins.
 *
 * @module render/ground-cover/material
 */
import { Color, MeshLambertMaterial, Vector2 } from "three"

import { civilFromDays, daysFromCivil, romeDay } from "../../sim/sky/calendar.ts"
import { FEATHER, ROCK_NORMAL_Y, SNOW_SETTLES } from "../../sim/sky/local.ts"
import { yOf } from "../ground.ts"
import { COVER_ALPHA } from "../pipeline.ts"
import { BURNS_PARS } from "../sky/burns.ts"
import { SHOVE_PARS } from "../sky/shoves.ts"
import { patchShader } from "../sky/surface.ts"
import { glslFloat as num } from "../sky/uniforms.ts"
import { CODE, faceSteps } from "./lay.ts"
import { PARTS } from "./shapes.ts"

/**
 * The flowers' window: open from `opens` (month, day) at sea level, `perDay` m higher each day after
 * (5 days later per 100 m), for `lasts` days, each flower's own days `draw` early or late by its
 * seed (the seed modulo 15, less 7).
 */
const FLOWERS = { opens: { month: 4, day: 10 }, perDay: 20, lasts: 42, draw: 7 } as const

/** The flowers' front on a day: the render height whose flowers open that day, and how far it climbs a day, m. */
export interface FlowerFront {
  readonly y: number
  readonly rate: number
}

/** The flowers' front on the Rome day UTC second `t` falls on. */
export const flowerFront = (t: number): FlowerFront => {
  const today = romeDay(t).day,
    { year } = civilFromDays(today)
  const days = today - daysFromCivil(year, FLOWERS.opens.month, FLOWERS.opens.day)
  return { y: yOf(days * FLOWERS.perDay), rate: FLOWERS.perDay }
}

/** The cells the sky host writes each frame: the flowers' front (`flowerFront`), as (render y, m a day). */
const COVER_UNIFORMS = { uFlowers: { value: new Vector2(yOf(-1e4), FLOWERS.perDay) } }

/** Writes the flowers' front on UTC second `t` into `COVER_UNIFORMS`: the sky host calls it each frame. */
export const applyFlowers = (t: number): void => {
  const { y, rate } = flowerFront(t)
  COVER_UNIFORMS.uFlowers.value.set(y, rate)
}

/** A shape's size: its code's size step scales it from `least` up by `step` a step (the tallest tuft stands 0.43 m, a flower's head 0.46 m). */
const SIZE = { least: 0.75, step: 0.5 / 7 } as const
/** How far a shape's root sinks under its root when the snow covers it, m past its own height: it hides wholly on a slope. */
const BURY = 0.25
/** A shape's tallest point, m at size 1 (a flower's head). */
const TOP = 0.37
/** The blades' height their sway is measured against, m: a tip there moves by the wind's sway share. */
const BLADE = 0.3
/** How far a blade's tip sways, in the crowns' sway amplitudes (TUNED on the previews). */
const SWAY = 0.25
/**
 * The grass's flutter: the wave it rolls downwind in, m, half the trees' gust front's 40 m
 * (render/sky/sway), so the front's phase (`uGustShift`, rad of the first gust, `rollGusts`),
 * which the wind carries on at its own speed, is `shift` times its own: the flutter rolls as fast
 * as the wind blows, and still wraps on whole turns. Measured from the map's origin alone, a wind
 * turning at 0.16 rad/s would run the flutter's phase 10 km away at some 560 rad/s; shifted, the
 * blades by the player keep it.
 */
const FLUTTER = { wave: 20, shift: 2 } as const
/** How much of its height a tuft loses where it burns, and how far a blast lays it down for each metre it throws a crown, blade heights (TUNED). */
const BURNT_DOWN = 0.75,
  FLATTENED = 1.6
/** The share of the summer drought's dryness the grass takes toward straw. */
const DRY = 0.7

/** Linear GLSL `vec3` of `hex`. */
const vec3 = (hex: number): string => {
  const c = new Color(hex)
  return `vec3(${num(c.r)}, ${num(c.g)}, ${num(c.b)})`
}
/** Colours (TUNED on the previews): straw, and each tint step's flower head, a poppy red most, then daisy white and buttercup yellow, a violet rarely. */
const STRAW = 0xc9b874
const PETALS = [0xc8231e, 0xc8231e, 0xd8301e, 0xf2f0e4, 0xf2f0e4, 0xf0c419, 0xe8b818, 0x8a5ab8]

/** A code field read in GLSL, as a whole number. */
const field = ({ at, bits }: { readonly at: number; readonly bits: number }): string =>
  `((coverCode >> ${at}) & ${(1 << bits) - 1})`

const VERTEX_PARS = /* glsl */ `
attribute vec4 spot;
varying float vCoverNorth;
varying float vCoverSettles;
attribute float part;
uniform vec2 uFlowers;
uniform float uSnowLineY;
uniform float uSnowAspect;
uniform float uDryness;
uniform float uSway;
uniform float uSwayLean;
uniform float uTexelsPerMetre;
uniform vec3 uSwayAxis;
uniform vec3 uDownwind;
uniform float uGustShift;
${BURNS_PARS}
${SHOVE_PARS}
`

/** A face part of the code (`CODE`) read in GLSL, over its span. */
const facePart = (f: {
  readonly at: number
  readonly bits: number
  readonly span: number
}): string =>
  `(float(${field(f)}) / ${num(faceSteps(f.bits))} * ${num(2 * f.span)} - ${num(f.span)})`

/**
 * After `color_vertex`: the code read, its ground face (its unit normal, and the share of the snow
 * that settles on it, all of it on gentle ground, none on bare rock, as the terrain has it) handed to
 * the fragments, and the colour its tint, the drought and the head's colour give.
 */
const VERTEX_COLOUR = /* glsl */ `
int coverCode = int(spot.w + 0.5);
float coverNorth = ${facePart(CODE.north)};
float coverEast = ${facePart(CODE.east)};
float coverUp = sqrt(max(0.0, 1.0 - coverNorth * coverNorth - coverEast * coverEast));
float coverSettles = smoothstep(${num(ROCK_NORMAL_Y)}, ${num(SNOW_SETTLES)}, coverUp);
vCoverNorth = coverNorth;
vCoverSettles = coverSettles;
float coverSeed = float(${field(CODE.seed)});
float coverScale = ${num(SIZE.least)} + float(${field(CODE.size)}) * ${num(SIZE.step)};
int coverTint = ${field(CODE.tint)};
float coverTurn = coverSeed * ${num((2 * Math.PI) / (1 << CODE.seed.bits))};
mat2 coverSpin = mat2(cos(coverTurn), sin(coverTurn), -sin(coverTurn), cos(coverTurn));
{
  float t = float(coverTint) / ${num((1 << CODE.tint.bits) - 1)};
  if (part > ${num(PARTS.head + 0.5)}) {
    vColor.rgb *= mix(0.8, 1.15, t);
  } else if (part > ${num(PARTS.stem + 0.5)}) {
    const vec3 petals[${PETALS.length}] = vec3[${PETALS.length}](${PETALS.map(vec3).join(", ")});
    vColor.rgb *= petals[coverTint];
  } else {
    vColor.rgb *= mix(vec3(0.85, 0.9, 0.85), vec3(1.1, 1.08, 0.92), t);
    vColor.rgb = mix(vColor.rgb, ${vec3(STRAW)}, uDryness * ${num(DRY)});
  }
}
`

/** After `beginnormal_vertex`: a stone's normal turned with it; a blade's, a stem's and a head's the ground face's (three z is south). */
const VERTEX_NORMAL = /* glsl */ `
if (part > ${num(PARTS.head + 0.5)}) objectNormal.xz = coverSpin * objectNormal.xz;
else objectNormal = vec3(coverEast, coverUp, -coverNorth);
`

/**
 * After `begin_vertex`, before the weather's rest pose: the shape sized, turned and stood on its spot,
 * a flower's stem and head folded into its root outside its days, and the whole sunk by the snow
 * the terrain shows at its root.
 */
const VERTEX_PLACE = /* glsl */ `
{
  vec3 p = position * coverScale;
  if (part > ${num(PARTS.head + 0.5)}) p.x *= 1.0 + float(coverCode & 3) * 0.2;
  if (part > ${num(PARTS.blade + 0.5)} && part < ${num(PARTS.head + 0.5)}) {
    float since = (uFlowers.x - spot.y) / uFlowers.y - (mod(coverSeed, ${num(2 * FLOWERS.draw + 1)}) - ${num(FLOWERS.draw)});
    if (since < 0.0 || since >= ${num(FLOWERS.lasts)}) p = vec3(0.0);
  }
  p.xz = coverSpin * p.xz;
  // Burnt down to stubble; a stone stays.
  if (part < ${num(PARTS.head + 0.5)}) p.y *= 1.0 - ${num(BURNT_DOWN)} * burnsAt(vec2(spot.x, -spot.z)).x;
  float above = spot.y + weatherSnowEdge(vec2(spot.x, -spot.z)) + uSnowAspect * coverNorth - uSnowLineY;
  float sink = smoothstep(${num(-FEATHER)}, ${num(FEATHER)}, above) * coverSettles;
  transformed = spot.xyz + p - vec3(0.0, sink * (${num(TOP)} * coverScale + ${num(BURY)}), 0.0);
}
`

/** After the rest pose: a blade's or a flower's tip sways with the wind along the camera's right, in whole texels; a stone stays. */
const VERTEX_SWAY = /* glsl */ `
if (part < ${num(PARTS.head + 0.5)}) {
  float lag = 0.6 * weatherLattice(floor(spot.xz) + vec2(coverSeed, 0.0)) - ${num((2 * Math.PI) / FLUTTER.wave)} * dot(spot.xyz, uDownwind) + ${num(FLUTTER.shift)} * uGustShift;
  float flutter = uSwayLean + sin(lag);
  float bend = position.y / ${num(BLADE)};
  float texels = floor(uSway * ${num(SWAY)} * bend * flutter * uTexelsPerMetre + 0.5);
  transformed += uSwayAxis * (texels / uTexelsPerMetre);
  if (uShoveCount > 0) {
    // Flattened away from a blast.
    vec2 thrown = clamp(${num(FLATTENED)} * blastShove(spot.xz), -1.0, 1.0) * bend * ${num(BLADE)};
    transformed += vec3(thrown.x, -0.6 * length(thrown), thrown.y);
  }
}
`

/** `source` with its only `anchor` followed by `after`: throws when a three upgrade or the weather patch moves it. */
const after = (source: string, anchor: string, text: string): string => {
  const at = source.indexOf(anchor)
  if (at < 0 || source.includes(anchor, at + anchor.length))
    throw new Error(`ground cover: shader anchor not found exactly once: ${anchor}`)
  const end = at + anchor.length
  return source.slice(0, end) + text + source.slice(end)
}

/** `source` with the line starting at its only `start` replaced by `line`: throws when the weather patch moves it. */
const replaceLine = (source: string, start: string, line: string): string => {
  const at = source.indexOf(start)
  if (at < 0 || source.includes(start, at + start.length))
    throw new Error(`ground cover: shader line not found exactly once: ${start}`)
  const end = source.indexOf("\n", at)
  return source.slice(0, at) + line + source.slice(end)
}

/** The fragments' snow: by the ground face the code holds, as the shape sinks, not by the fragment's own normal. */
const FRAGMENT_PARS = /* glsl */ `
varying float vCoverNorth;
varying float vCoverSettles;
`

/** `source` without its only `#define` of `name`. */
const undefine = (source: string, name: string): string => {
  const line = `#define ${name}\n`,
    at = source.indexOf(line)
  if (at < 0) throw new Error(`ground cover: no ${name} to take out`)
  return source.slice(0, at) + source.slice(at + line.length)
}

/** The ground cover's material: every chunk's tufts, flowers and stones draw with it. */
export const coverMaterial = new MeshLambertMaterial({ vertexColors: true })
coverMaterial.onBeforeCompile = (shader) => {
  patchShader(shader, "terrain")
  Object.assign(shader.uniforms, COVER_UNIFORMS)
  // No wood floor: the cover's shapes carry no litter.
  let vertex = undefine(shader.vertexShader, "WEATHER_LITTER")
  vertex = after(vertex, "#include <color_pars_vertex>", VERTEX_PARS)
  vertex = after(vertex, "#include <color_vertex>", VERTEX_COLOUR)
  vertex = after(vertex, "#include <beginnormal_vertex>", VERTEX_NORMAL)
  vertex = after(vertex, "#include <begin_vertex>", VERTEX_PLACE)
  vertex = after(vertex, "vec3 weatherRest = transformed;", VERTEX_SWAY)
  shader.vertexShader = vertex
  let fragment = undefine(shader.fragmentShader, "WEATHER_LITTER")
  fragment = after(fragment, "#include <color_pars_fragment>", FRAGMENT_PARS)
  fragment = replaceLine(fragment, "float north = -weatherNormal.z;", "float north = vCoverNorth;")
  fragment = replaceLine(fragment, "float rock = smoothstep(", "float rock = vCoverSettles;")
  // The cover's mark in the target's alpha: the post pass outlines none of it, nor splashes it.
  fragment = after(
    fragment,
    "#include <opaque_fragment>",
    `\ngl_FragColor.a = ${num(COVER_ALPHA)};`,
  )
  shader.fragmentShader = fragment
}
// The default key is onBeforeCompile's source: its own, as each weather variant has.
coverMaterial.customProgramCacheKey = () => "weather-cover"
