/**
 * Lamp beams, a graphics switch: at night in rain, snow or fog, the headlights' cones and the street
 * lamps' light show in the air. One instanced cone mesh, a cone for each headlight of the pool
 * (`night-lights.ts`), then one for each street lamp round the view (`lamp-field.ts`): a
 * headlight's opens from the lamp toward its beam's aim, a street lamp's points straight down.
 *
 * - Unlit and additive, depth-tested but writing no depth, so a wall in front hides a beam and the
 *   ground cuts it, and drawn last (`DRAW_ORDER.beams`, after the rain and snow). It adds to the
 *   colour only: the target's alpha, the water's mirror share (`render/reflections`), stays as it
 *   was, as the water under a beam in the air still mirrors.
 * - A beam is brightest at its lamp and fades out along its length, and brighter through its middle
 *   than at its rim, where the eye looks through less of it (both faces drawn, each by how squarely
 *   it faces the camera).
 * - Its colour is its light's, as bright as the light (a headlight's fade and the lamps' level) and the
 *   air (`airFor`), divided by the exposure, so a beam shows as bright at dusk as at midnight, as the
 *   lit windows do.
 * - Drawn only while the switch is on, the lamps are on and the air holds rain, snow or fog. The mesh
 *   is in the scene from the sky host's construction, so the warm-up compiles its program.
 *
 * @module render/sky/beams
 */
import {
  AddEquation,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  OneFactor,
  Quaternion,
  ShaderMaterial,
  type SpotLight,
  SrcAlphaFactor,
  Vector3,
  ZeroFactor,
} from "three"

import type { Conditions } from "../../sim/sky/local.ts"
import { DRAW_ORDER } from "../order.ts"
import { PALETTE } from "../palette.ts"
import { SECTION_GLSL, SECTION_UNIFORMS } from "../underground/section.ts"
import { lightOf } from "./lamp-field.ts"
import { MOST_LAMPS } from "./lamp-light.ts"
import type { StreetLamp } from "./lamp-places.ts"
import { FULL_CANDELA, K_SPOT } from "./night-lights.ts"
import { SKY_UNIFORMS } from "./uniforms.ts"

/**
 * The cones: a headlight's (`head`) opens `angle` rad round its beam's aim, narrower than its light,
 * which spills wide on the road; a street lamp's (`street`) points down past the ground under its
 * lantern, 4.5 m up, where the depth test cuts it. Each fades out over its `length` m; `gain` is its
 * brightness on screen (linear) through its middle at its lamp, its light at full in the thickest air.
 */
const BEAM = {
  head: { angle: 0.3, length: 16, gain: 0.3 },
  street: { angle: 0.5, length: 5, gain: 0.35 },
} as const
/** The cone's sides. */
const SIDES = 16
/**
 * How thick the air is for the beams: fog at the focus (`fogAt`: a regime's mist 0.3, its fog 0.9)
 * shows them fully from `fog`; rain and snow falling (rain + `snow` × snow, mm/h of water, as the
 * haze takes them: snow hides more) from `falling` mm/h, by its square root, so a drizzle shows them.
 */
const AIR = { fog: 0.6, falling: 4, snow: 3 } as const

/** How thick the air is for the beams, 0 to 1, by the fog, the rain and the snow at the focus: 0 in clear dry air. */
export const airFor = ({ fog, rain, snow }: Pick<Conditions, "fog" | "rain" | "snow">): number =>
  Math.min(1, fog / AIR.fog + Math.sqrt(Math.max(0, rain + AIR.snow * snow) / AIR.falling))

/** A unit cone open at its end: apex at the origin, axis +y, radius 1 at y 1, with smooth normals out of its side. */
const unitCone = (): BufferGeometry => {
  const position: Array<number> = [],
    normal: Array<number> = []
  const side = (k: number) => {
    const a = (2 * Math.PI * k) / SIDES
    return [Math.cos(a), Math.sin(a)] as const
  }
  const n = Math.SQRT1_2
  for (let k = 0; k < SIDES; k++) {
    const [c0, s0] = side(k),
      [c1, s1] = side(k + 1),
      [cm, sm] = side(k + 0.5)
    position.push(0, 0, 0, c1, 1, s1, c0, 1, s0)
    normal.push(cm * n, -n, sm * n, c1 * n, -n, s1 * n, c0 * n, -n, s0 * n)
  }
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(position, 3))
    .setAttribute("normal", new Float32BufferAttribute(normal, 3))
}

const VERTEX = /* glsl */ `
  varying vec3 vColor;
  varying float vAlong;
  varying float vFacing;
  varying vec3 vAt;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    // A rotation times a scale: the normal's inverse transpose scales each column by 1 / its length².
    mat3 r = mat3(m);
    vec3 n = r * (normal / vec3(dot(r[0], r[0]), dot(r[1], r[1]), dot(r[2], r[2])));
    vFacing = abs(normalize(mat3(viewMatrix) * n).z);
    vAlong = position.y;
    vColor = instanceColor;
    vAt = (m * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
  }`

const FRAGMENT = /* glsl */ `
  uniform float uExposure;
  varying vec3 vColor;
  varying float vAlong;
  varying float vFacing;
  varying vec3 vAt;
  ${SECTION_GLSL}
  void main() {
    if (overSection(vAt)) discard;
    float fade = 1.0 - vAlong;
    gl_FragColor = vec4(vColor * (fade * vFacing / uExposure), 1.0);
  }`

const UP = new Vector3(0, 1, 0),
  DOWN = new Vector3(0, -1, 0),
  NONE = new Matrix4().makeScale(0, 0, 0),
  BLACK = new Color(0, 0, 0),
  LAMP = new Color(PALETTE.lampLight)

/** The lamp beams: add `mesh` to the scene once, before the first frame, and `update` it every frame. */
export class LampBeams {
  /** One cone per light, the pool's headlights first. */
  readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>
  private readonly toward = new Vector3()
  private readonly apex = new Vector3()
  private readonly turn = new Quaternion()
  private readonly scale = new Vector3()
  private readonly matrix = new Matrix4()
  private readonly tint = new Color()

  constructor() {
    const material = new ShaderMaterial({
      uniforms: { uExposure: SKY_UNIFORMS.uExposure, ...SECTION_UNIFORMS },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: SrcAlphaFactor,
      blendDst: OneFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })
    const count = K_SPOT + MOST_LAMPS
    this.mesh = new InstancedMesh(unitCone(), material, count)
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(count * 3), 3)
    this.mesh.renderOrder = DRAW_ORDER.beams
    // Its instances move every frame, past any bounds worked out once.
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /**
   * Shows the beams while `on`, the `lamps` are on and the `air` (`airFor`) holds rain, snow or fog,
   * one on each headlight of `spots` and each of the `streetLamps`, as bright as its light and the air.
   */
  update(
    spots: ReadonlyArray<SpotLight>,
    streetLamps: ReadonlyArray<StreetLamp>,
    { on, lamps, air }: { readonly on: boolean; readonly lamps: number; readonly air: number },
  ): void {
    const mesh = this.mesh
    mesh.visible = on && lamps > 0 && air > 0
    if (!mesh.visible) return
    for (const [i, spot] of spots.entries()) {
      const aim = this.toward.subVectors(spot.target.position, spot.position).normalize()
      this.place(i, spot.position, aim, BEAM.head, spot.intensity / FULL_CANDELA, spot.color, air)
    }
    for (const [j, lamp] of streetLamps.entries()) {
      const [x, y, h] = lightOf(lamp)
      this.place(K_SPOT + j, this.apex.set(x, h, -y), DOWN, BEAM.street, lamps, LAMP, air)
    }
    mesh.count = K_SPOT + streetLamps.length
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }

  /** Cone `i` from `apex` along `axis`, its light at `share` of its full intensity in `colour`; none for a dark light. */
  private place(
    i: number,
    apex: Vector3,
    axis: Vector3,
    cone: (typeof BEAM)[keyof typeof BEAM],
    share: number,
    colour: Color,
    air: number,
  ): void {
    if (share <= 0) {
      this.mesh.setMatrixAt(i, NONE)
      this.mesh.setColorAt(i, BLACK)
      return
    }
    const radius = cone.length * Math.tan(cone.angle)
    this.turn.setFromUnitVectors(UP, axis)
    this.matrix.compose(apex, this.turn, this.scale.set(radius, cone.length, radius))
    this.mesh.setMatrixAt(i, this.matrix)
    this.mesh.setColorAt(i, this.tint.copy(colour).multiplyScalar(share * cone.gain * air))
  }
}
