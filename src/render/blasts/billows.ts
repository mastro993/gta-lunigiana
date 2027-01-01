/**
 * Billows: the lumpy puffs a blast's fire, smoke, dust and flying dirt are made of, all in one
 * InstancedMesh. Each puff carries its heat: hot, it burns from pale yellow through orange to a deep
 * red, its crust cooling first so the last fire glows in cracks between lumps of soot; cold, it is
 * smoke or dust in its own tint, lit like the people and cars. So a fireball turns into its own
 * smoke, puff by puff. The heat is stepped and its noise is locked to the puff, so the cracks are
 * crisp texels. The puffs write no depth (the outline pass leaves them alone), so each frame draws
 * them from the farthest to the nearest along the view.
 *
 * @module render/blasts/billows
 */
import {
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from "three"

import { paint } from "../geometry.ts"
import { DRAW_ORDER } from "../order.ts"
import { PALETTE } from "../palette.ts"
import { Pool } from "../pool.ts"
import type { Range } from "../shards.ts"
import { patchShader } from "../sky/surface.ts"
import { glslFloat as num } from "../sky/uniforms.ts"
import { between } from "../smoke.ts"

/** How one kind of puff moves, swells, cools and thins away. */
export interface Billow {
  /** How fast the air slows its launch (1/s), and how hard it falls (m/s²; under 0 it rises, as hot gas does). */
  readonly drag: number
  readonly fall: number
  /** Share of the wind that carries it. */
  readonly wind: number
  /** Life (sim s) and radius at its largest (m). */
  readonly life: Range
  readonly size: Range
  /** Its radius as it is born, as a share of its largest, and how fast it swells to it (1/s). */
  readonly born: number
  readonly swell: number
  /** Its heat as it is born (1: pale yellow, 0.5: orange, 0: soot with the last cracks glowing) and how fast it cools (1/s). */
  readonly heat: Range
  readonly cool: Range
  /** How much of what is behind it a cold one hides, under 1 and fading as it thins; at 1 it is solid and shrinks away. Fire hides it all. */
  readonly opacity: number
  /** The blast's light on it as it is born, 0..1: a dust cloud's orange glow, gone in `GLOW` s. */
  readonly glow: number
}

/** A puff's launch: where (three space), how fast (m/s), when (sim s), its tint (sRGB hex), and the wind there (three x, z; m/s). */
export interface Launch {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly vx: number
  readonly vy: number
  readonly vz: number
  readonly born: number
  readonly hex: number
  readonly wind: readonly [number, number]
}

/** How long the blast lights the dust round it, s. */
const GLOW = 0.7
/** Over the last this share of its life a puff thins away. */
const THIN = 0.55
/** How deep the lumps in a puff's shape are, as a share of its radius. */
const LUMPS = 0.16

/** A lumpy ball of radius about 1 in white: an icosahedron cut once, each corner in or out by its own amount. */
const lump = (): BufferGeometry => {
  const ball = new IcosahedronGeometry(1, 1),
    at = ball.getAttribute("position")
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i),
      y = at.getY(i),
      z = at.getZ(i)
    // By the corner's place, so the faces that share it stay joined.
    const k = 1 + LUMPS * Math.sin(7.3 * x + 2.1) * Math.cos(6.1 * y - 1.3 * z) * 1.6
    at.setXYZ(i, x * k, y * k, z * k)
  }
  ball.deleteAttribute("normal")
  return paint(ball, 0xffffff)
}

/** The fire's colours by heat, linear: a deep ember red (the signal red with less green and blue, which the night's exposure turns pink), orange, yellow and the pale yellow of the hottest, each times how far past full brightness it glows (the bloom's share). */
const FIRE = [
  new Color(PALETTE.signalRed).multiply(new Color(0.75, 0.45, 0.2)),
  new Color(PALETTE.flameOrange).multiplyScalar(1.15),
  new Color(PALETTE.signYellow).multiplyScalar(1.5),
  new Color(PALETTE.plasterCream).multiplyScalar(1.9),
] as const
const vec3 = (c: Color): string => `vec3(${num(c.r)}, ${num(c.g)}, ${num(c.b)})`

const VERTEX_PARS = /* glsl */ `
attribute vec4 billow;
varying vec4 vBillow;
varying vec3 vBillowAt;
varying float vBillowFacing;
`
/** The puff's own place in metres, off its seed: the noise's frame, so a puff's cracks travel with it and no two are alike. */
const VERTEX = /* glsl */ `
vBillow = billow;
vBillowAt = position * length(instanceMatrix[0].xyz) + 17.0 * billow.w;
vBillowFacing = normalize((viewMatrix * vec4(mat3(instanceMatrix) * position, 0.0)).xyz + vec3(0.0, 0.0, 1e-6)).z;
`
const FRAGMENT_PARS = /* glsl */ `
varying vec4 vBillow;
varying vec3 vBillowAt;
varying float vBillowFacing;
float billowCorner(vec3 c) { return weatherLattice(c.xy + c.z * vec2(37.0, 91.0)); }
// Smooth value noise in [-1, 1] on a lattice of 1.
float billowNoise(vec3 p) {
  vec3 i = floor(p), t = p - i, s = t * t * (3.0 - 2.0 * t);
  vec2 e = vec2(0.0, 1.0);
  return mix(
    mix(mix(billowCorner(i), billowCorner(i + e.yxx), s.x), mix(billowCorner(i + e.xyx), billowCorner(i + e.yyx), s.x), s.y),
    mix(mix(billowCorner(i + e.xxy), billowCorner(i + e.yxy), s.x), mix(billowCorner(i + e.xyy), billowCorner(i + e.yyy), s.x), s.y),
    s.z);
}
`
/**
 * The puff's light: its own fire's over the lit smoke. The crust (the faces turned up, and the noise's lumps) is the cooler. A cold
 * puff is mottled by the same noise, and its rim is ragged: eaten away where the noise is low, more of it the thinner the puff.
 */
const FRAGMENT = /* glsl */ `
{
  vec3 up = normalize(cross(dFdx(vWeatherWorld), dFdy(vWeatherWorld)));
  float noise = 0.7 * billowNoise(1.5 * vBillowAt) + 0.45 * billowNoise(3.4 * vBillowAt);
  float heat = vBillow.x + 0.5 * noise - 0.16 * up.y;
  heat = floor(heat * 9.0 + 0.5) / 9.0;
  vec3 fire = mix(${vec3(FIRE[0])}, ${vec3(FIRE[1])}, smoothstep(0.1, 0.42, heat));
  fire = mix(fire, ${vec3(FIRE[2])}, smoothstep(0.42, 0.78, heat));
  fire = mix(fire, ${vec3(FIRE[3])}, smoothstep(0.78, 1.15, heat));
  float burning = smoothstep(0.0, 0.2, heat);
  vec3 smoke = gl_FragColor.rgb * (1.0 + 0.3 * floor(noise * 3.0 + 0.5) / 3.0);
  smoke = mix(smoke, (0.35 + 0.65 * diffuseColor.rgb) * ${vec3(FIRE[1])}, vBillow.y);
  gl_FragColor.rgb = mix(smoke, fire, burning);
  // In four steps, so a cloud's edge is texels, not a blur.
  float rim = smoothstep(0.0, 0.7, vBillowFacing + 0.55 * noise - 0.8 * (1.0 - min(1.0, vBillow.z)));
  rim = floor(rim * 4.0 + 0.5) / 4.0;
  gl_FragColor.a = mix(min(1.0, vBillow.z) * rim, 0.97, max(burning, step(1.5, vBillow.z)));
}
`

const after = (source: string, anchor: string, by: string): string => {
  const at = source.indexOf(anchor)
  if (at < 0 || source.includes(anchor, at + 1))
    throw new Error(`billows: shader anchor not found exactly once: ${anchor}`)
  return source.slice(0, at + anchor.length) + by + source.slice(at + anchor.length)
}

/** The billows' material: the actors' light and cloud shadows, with each puff's heat over it. */
export const billowMaterial = new MeshLambertMaterial({
  vertexColors: true,
  flatShading: true,
  transparent: true,
  depthWrite: false,
})
billowMaterial.onBeforeCompile = (shader) => {
  patchShader(shader, "actor")
  shader.vertexShader = after(shader.vertexShader, "#include <common>", VERTEX_PARS)
  shader.vertexShader = after(shader.vertexShader, "#include <begin_vertex>", VERTEX)
  shader.fragmentShader = after(
    shader.fragmentShader,
    "#include <color_pars_fragment>",
    FRAGMENT_PARS,
  )
  shader.fragmentShader = after(shader.fragmentShader, "#include <opaque_fragment>", FRAGMENT)
}
// The default key is onBeforeCompile's source: its own, as each weather variant has.
billowMaterial.customProgramCacheKey = () => "weather-billow"

/** Floats per puff, and where each sits. */
const F = {
  x: 0,
  y: 1,
  z: 2,
  vx: 3,
  vy: 4,
  vz: 5,
  born: 6,
  life: 7,
  size: 8,
  drag: 9,
  fall: 10,
  windX: 11,
  windZ: 12,
  from: 13,
  swell: 14,
  heat: 15,
  cool: 16,
  opacity: 17,
  glow: 18,
  r: 19,
  g: 20,
  b: 21,
  yaw: 22,
  seed: 23,
} as const
const STRIDE = 24

const matrix = new Matrix4(),
  turn = new Quaternion(),
  size = new Vector3(),
  at = new Vector3(),
  up = new Vector3(0, 1, 0),
  tint = new Color()

/** How far a launch of 1 m/s has carried after `age` s in air that slows it by `drag` (1/s), m. */
export const carried = (drag: number, age: number): number =>
  drag === 0 ? age : (1 - Math.exp(-drag * age)) / drag

/** Every puff of every blast in the air. Host state for the page's life. */
export class Billows {
  private readonly random: () => number
  private readonly puffs: Pool
  /** What the shader reads of each drawn puff: its heat, glow, opacity (2: solid) and seed. */
  private readonly look: InstancedBufferAttribute
  /** This frame's puffs, the farthest first, and how near the view each is. */
  private readonly order: Uint16Array
  private readonly near: Float32Array

  constructor(random: () => number, max: number) {
    this.random = random
    const shape = lump()
    this.look = new InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
      DynamicDrawUsage,
    )
    shape.setAttribute("billow", this.look)
    this.puffs = new Pool(shape, billowMaterial, max, STRIDE, DRAW_ORDER.smoke, F.born)
    this.order = new Uint16Array(max)
    this.near = new Float32Array(max)
  }

  get mesh(): InstancedMesh {
    return this.puffs.mesh
  }

  /** Makes room for `n` puffs, the oldest giving way. */
  makeRoom(n: number): void {
    this.puffs.makeRoom(n)
  }

  /** One puff of `kind`, launched as `l` says, `scale` times its kind's size and cooling `cools` times as fast; in a full pool the oldest gives way to it. */
  puff(kind: Billow, l: Launch, scale: number, cools = 1): void {
    const i = this.puffs.take(),
      r = this.random
    tint.setHex(l.hex)
    this.puffs.data.set(
      [
        l.x,
        l.y,
        l.z,
        l.vx,
        l.vy,
        l.vz,
        l.born,
        between(r, kind.life),
        between(r, kind.size) * scale,
        kind.drag,
        kind.fall,
        l.wind[0] * kind.wind,
        l.wind[1] * kind.wind,
        kind.born,
        kind.swell,
        between(r, kind.heat),
        between(r, kind.cool) * cools,
        kind.opacity,
        kind.glow,
        tint.r,
        tint.g,
        tint.b,
        r() * 2 * Math.PI,
        r(),
      ],
      i * STRIDE,
    )
  }

  /** Moves every puff to sim time `now` (s), lets the spent ones go and lays them out from the farthest to the nearest along `back` (toward the camera, three space). */
  update(now: number, back: Readonly<{ x: number; y: number; z: number }>): void {
    const { mesh, data: p } = this.puffs
    if (this.puffs.idle) return
    for (let i = 0; i < mesh.count;) {
      const o = i * STRIDE
      if (now - p[o + F.born]! >= p[o + F.life]!) {
        this.puffs.drop(i)
        continue
      }
      this.place(o, now)
      this.near[i] = at.x * back.x + at.y * back.y + at.z * back.z
      this.order[i] = i
      i++
    }
    const drawn = this.order.subarray(0, mesh.count).sort((a, b) => this.near[a]! - this.near[b]!)
    const colour = mesh.instanceColor!.array,
      look = this.look.array
    drawn.forEach((i, slot) => {
      const o = i * STRIDE,
        age = this.place(o, now),
        u = age / p[o + F.life]!,
        thin = Math.min(1, (1 - u) / THIN)
      // Not born yet: no size. Fire and dirt shrink as they thin, smoke and dust fade.
      const from = p[o + F.from]!,
        opacity = p[o + F.opacity]!,
        fades = opacity < 1,
        s =
          now < p[o + F.born]!
            ? 0
            : p[o + F.size]! *
              (from + (1 - from) * (1 - Math.exp(-p[o + F.swell]! * age))) *
              (fades ? 0.7 + 0.3 * thin : Math.sqrt(thin))
      turn.setFromAxisAngle(up, p[o + F.yaw]!)
      mesh.setMatrixAt(slot, matrix.compose(at, turn, size.set(s, s, s)))
      colour.set([p[o + F.r]!, p[o + F.g]!, p[o + F.b]!], slot * 3)
      look.set(
        [
          Math.max(-1, p[o + F.heat]! - p[o + F.cool]! * age),
          p[o + F.glow]! * Math.max(0, 1 - age / GLOW) ** 2,
          fades ? opacity * thin : 2,
          p[o + F.seed]!,
        ],
        slot * 4,
      )
    })
    this.look.needsUpdate = true
    this.puffs.upload()
  }

  /** Sets `at` to where the puff whose floats start at `o` is at `now`; returns its age, s (0 before it is born). */
  private place(o: number, now: number): number {
    const p = this.puffs.data,
      age = Math.max(0, now - p[o + F.born]!),
      out = carried(p[o + F.drag]!, age)
    at.set(
      p[o + F.x]! + p[o + F.vx]! * out + p[o + F.windX]! * age,
      p[o + F.y]! + p[o + F.vy]! * out - (p[o + F.fall]! * age * age) / 2,
      p[o + F.z]! + p[o + F.vz]! * out + p[o + F.windZ]! * age,
    )
    return age
  }
}
