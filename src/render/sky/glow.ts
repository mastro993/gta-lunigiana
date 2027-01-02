/**
 * Unlit materials for things that shine: the chunks' glow layer (window panes, lantern glass), the
 * vehicle lamps, a train's lit windows, and the signal lamps (a train's head and tail lamps, a level crossing's red lights),
 * which shine by day as well. They read `SKY_UNIFORMS` by reference, so the sky host turns every
 * window, lantern and lamp on and off by writing `uLamps` once a frame. Unlit colours do not darken
 * with the lights, so their day colour is scaled by `uAmbient`. The lit colour is divided by the post
 * pass's exposure, so a lamp shines as bright on screen at dusk as at midnight; bright, it is spared
 * the night grade, and past full brightness the present pass dims it whole, so it keeps its hue.
 * By day the panes are not drawn at all: the windows keep their settled daytime look.
 *
 * @module render/sky/glow
 */
import { Color, ShaderMaterial, Vector4 } from "three"

import { PALETTE } from "../palette.ts"
import { CUT_GLSL, CUT_UNIFORMS, HOUSE_GLSL } from "../see-through.ts"
import { SECTION_GLSL, SECTION_UNIFORMS } from "../underground/section.ts"
import { SKY_UNIFORMS } from "./uniforms.ts"

/** Lit colour gain of a glow pane at full `uLamps` (vertex colour × this, on screen): bright enough to keep its hue through the night grade. */
const GLOW_GAIN = 1.2
/** Below this `uLamps` (day) the panes are not drawn. */
const GLOW_FROM = 0.02
/**
 * Lamps: day colour × ambient × LAMP_DAY (a lit painted box), lit colour × LAMP_GAIN on screen at full `uLamps`. An unlit signal
 * lamp is dark glass by day, × LAMP_DARK: at the day look's 0.7 a white head lamp read as lit beside the lit red tail lamps. A
 * car's unlit indicators are too: at 0.7 an amber one showed (203, 125, 36) at noon beside a lit one's (255, 159, 48).
 */
const LAMP_DAY = 0.7
const LAMP_DARK = 0.25
const LAMP_GAIN = 3
/** A vehicle's tail lamps at night while it does not brake, a share of a lit lamp: braking, they shine full, by day too. */
const TAIL = 0.25

/** Which of a vehicle's lamps a vertex is (its `lamp` attribute); a mesh without one (a signal lamp, a train's windows) is all `head`. */
export const LAMP_ROLE = { head: 0, tail: 1, left: 2, right: 3 } as const
/** How much each role shines: (head, tail, left, right). */
type Gains = readonly [number, number, number, number]

// Each role shines with the night's lamps (`uLamps` × its `uNight`) or by day (its `uDay`), whichever is more, over its own day
// look (`uPaint`). Worked out per vertex: every box of the lamps is one role.
const LAMP_VERTEX = /* glsl */ `
  attribute float lamp;
  uniform float uLamps;
  uniform vec4 uNight;
  uniform vec4 uDay;
  uniform vec4 uPaint;
  varying vec3 vLit;
  varying float vShine;
  varying float vPaint;
  varying vec3 vWorld;
  void main() {
    vLit = color;
    vec4 role = vec4(equal(vec4(lamp), vec4(0.0, 1.0, 2.0, 3.0)));
    vShine = max(uLamps * dot(uNight, role), dot(uDay, role));
    vPaint = dot(uPaint, role);
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`

/**
 * The glow layer of every chunk (one material, shared): by day each pane is dark glass lit by the
 * ambient light, at night it adds its vertex colour (warm window light, lantern light) × `uLamps`.
 */
export const glowMaterial = new ShaderMaterial({
  uniforms: {
    uLamps: SKY_UNIFORMS.uLamps,
    uAmbient: SKY_UNIFORMS.uAmbient,
    uExposure: SKY_UNIFORMS.uExposure,
    uGlass: { value: new Color(PALETTE.windowGlass) },
    ...CUT_UNIFORMS,
    ...SECTION_UNIFORMS,
  },
  vertexColors: true,
  // The panes lie on the walls: the see-through cut takes them with the walls (`render/see-through`).
  defines: { CUT_ABOVE: "" },
  vertexShader: /* glsl */ `
    varying vec3 vLit;
    varying vec3 vAt;
    varying vec3 vWorld;
    attribute vec2 owner;
    ${HOUSE_GLSL}
    varying vec2 vOwn;
    void main() {
      vOwn = houseTaken(owner);
      vLit = color;
      vec4 world = modelMatrix * vec4(position, 1.0);
      vec4 at = viewMatrix * world;
      vAt = at.xyz;
      vWorld = world.xyz;
      gl_Position = projectionMatrix * at;
    }
  `,
  fragmentShader: /* glsl */ `
    ${CUT_GLSL}
    ${SECTION_GLSL}
    varying vec3 vAt;
    varying vec3 vWorld;
    varying vec2 vOwn;
    uniform float uLamps;
    uniform float uAmbient;
    uniform float uExposure;
    uniform vec3 uGlass;
    varying vec3 vLit;
    void main() {
      if (uLamps < ${GLOW_FROM.toFixed(2)}) discard;
      if (sectionTakes(vWorld, vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z))) discard;
      float taken = cutTaken(vAt, vWorld.y, vOwn);
      if (cutSkips(taken)) discard;
      gl_FragColor = vec4(uGlass * uAmbient + vLit * (uLamps * ${GLOW_GAIN.toFixed(2)} / uExposure), uCutGhosts ? taken : 1.0);
    }
  `,
})

// A lamp shines (`vShine`) over its day look (`vPaint` of the vertex colour × ambient); where `uPane` is 1 it is a window pane,
// not drawn by day at all. Uniforms, not defines, so every lamp material is one program.
const LAMP_FRAGMENT = /* glsl */ `
  uniform float uLamps;
  uniform float uAmbient;
  uniform float uExposure;
  uniform float uPane;
  varying vec3 vLit;
  varying float vShine;
  varying float vPaint;
  varying vec3 vWorld;
  ${SECTION_GLSL}
  void main() {
    // A car's on the hill goes with its body.
    if (overSection(vWorld)) discard;
    if (uPane > 0.5 && uLamps < ${GLOW_FROM.toFixed(2)}) discard;
    gl_FragColor = vec4(vLit * (uAmbient * vPaint + vShine * ${LAMP_GAIN.toFixed(2)} / uExposure), 1.0);
  }
`
/** A lamp material: each role shines by `night` × the night's lamps or by `day`, over its day look × `paint`. One program for all. */
const lampMaterial = (night: Gains, day: Gains, paint: Gains, pane = 0): ShaderMaterial => {
  const material = new ShaderMaterial({
    uniforms: {
      uLamps: SKY_UNIFORMS.uLamps,
      uAmbient: SKY_UNIFORMS.uAmbient,
      uExposure: SKY_UNIFORMS.uExposure,
      uNight: { value: new Vector4(...night) },
      uDay: { value: new Vector4(...day) },
      uPaint: { value: new Vector4(...paint) },
      uPane: { value: pane },
      ...SECTION_UNIFORMS,
    },
    vertexColors: true,
    vertexShader: LAMP_VERTEX,
    fragmentShader: LAMP_FRAGMENT,
  })
  // A mesh without a `lamp` attribute reads 0, its head: a generic value another program left there would pick another role.
  Object.assign(material.defaultAttributeValues, { lamp: [0] })
  return material
}

const ALL: Gains = [1, 1, 1, 1],
  NONE: Gains = [0, 0, 0, 0],
  /** Every lamp's painted day look, and the dark glass of an unlit signal lamp. */
  DAY: Gains = [LAMP_DAY, LAMP_DAY, LAMP_DAY, LAMP_DAY],
  DARK: Gains = [LAMP_DARK, LAMP_DARK, LAMP_DARK, LAMP_DARK],
  /** A car's: its head and tail lamps painted, its indicators dark glass. */
  CAR: Gains = [LAMP_DAY, LAMP_DAY, LAMP_DARK, LAMP_DARK]

/** What a running vehicle's lamps show besides its head and tail lamps: its brake lamps, and the indicators lit on one side. */
export interface LampsLit {
  readonly brake: boolean
  readonly blink?: "left" | "right" | undefined
}
/** A running vehicle's lamps showing `lit`: head lamps and tail lamps at night, the brake lamps and the indicators by day too. */
const vehicleLit = ({ brake, blink }: LampsLit): ShaderMaterial => {
  const left = blink === "left" ? 1 : 0,
    right = blink === "right" ? 1 : 0
  return lampMaterial([1, brake ? 1 : TAIL, left, right], [0, brake ? 1 : 0, left, right], CAR)
}
const LIT = [false, true].map((brake) => ({
  none: vehicleLit({ brake }),
  left: vehicleLit({ brake, blink: "left" }),
  right: vehicleLit({ brake, blink: "right" }),
}))

/**
 * The vehicle lamp materials (shared by every vehicle): `off` keeps the day look (parked, left, its engine dead); `lit(…)` is a
 * running one's (traffic, the player's car), one material for each brake and blink, all one program.
 */
export const vehicleLampMaterials = {
  off: lampMaterial(NONE, NONE, CAR),
  lit: ({ brake, blink }: LampsLit): ShaderMaterial => LIT[brake ? 1 : 0]![blink ?? "none"],
} as const
/**
 * The signal lamp materials (shared by the trains and the level crossings): on, they shine by day and night, as a train's head
 * and tail lamps and a crossing's red lights do; off, dark glass.
 */
export const signalLampMaterials = {
  on: lampMaterial(ALL, ALL, DAY),
  off: lampMaterial(NONE, NONE, DARK),
} as const

/**
 * A train's lit windows (render/train): its saloon light, on the lamp program but drawn only at night, as a house's window panes
 * are, so by day the body's own dark window band shows; at night its vertex colour × `uLamps` at a pane's gain (`GLOW_GAIN`).
 */
export const cabinLightMaterial = lampMaterial(
  [GLOW_GAIN / LAMP_GAIN, GLOW_GAIN / LAMP_GAIN, GLOW_GAIN / LAMP_GAIN, GLOW_GAIN / LAMP_GAIN],
  NONE,
  NONE,
  1,
)
