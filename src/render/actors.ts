/**
 * Actor nodes and the vehicle models: one low-poly model per vehicle model, with a charred variant
 * for the shell left after it blows up (people are in `people.ts`, animals in `animals.ts`).
 * Everything faces local +X, so `rotation.y = heading` (radians CCW from east). The player's node
 * and their car's show an x-ray proxy: a flat silhouette drawn only where the world hides the
 * actor. A vehicle's mesh stands on y = 0 at rest, centred on its centre of mass, with its wheels
 * where `VEHICLES` puts them; its node sits at the centre of mass, so body and proxy hang `cg`
 * below it. Its head and tail lamps are a child of the body, one unlit mesh per model that shines
 * at night when on.
 *
 * @module render/actors
 */
import {
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  GreaterDepth,
  Group,
  Mesh,
  ShaderMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three"

import { VEHICLES, type VehicleModel } from "../sim/vehicles.ts"
import { linear, merge, paint } from "./geometry.ts"
import { DRAW_ORDER } from "./order.ts"
import { PALETTE } from "./palette.ts"
import { vehicleLampMaterials } from "./sky/glow.ts"
import { SKY_UNIFORMS } from "./sky/uniforms.ts"

const box = (
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  hex: number,
): BufferGeometry => paint(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), hex)

/** How far either side of the sim's axle a drawn tandem's two axles sit: the truck's rear pair is one axle in the sim. */
const TANDEM: Partial<Record<VehicleModel, number>> = { truck: 0.65 }

/** Where a model's wheels are drawn: forward of the centre of mass (x) and to its right (z, three's −left), m. */
export const wheelLayout = (
  model: VehicleModel,
): ReadonlyArray<{ readonly x: number; readonly z: number }> => {
  const { wheels } = VEHICLES[model],
    rear = Math.min(...wheels.map((w) => w.x)),
    split = TANDEM[model]
  return wheels.flatMap((w) =>
    (split !== undefined && w.x === rear ? [w.x + split, w.x - split] : [w.x]).map((x) => ({
      x,
      z: -w.y,
    })),
  )
}

/**
 * A model whose front wheels are drawn smaller than its sim's one radius, and its tyres wider than the 0.24 m drawn on the rest:
 * the tractor's 280/85 R24 front and 420/85 R30 rear tyres.
 */
const DRAWN_WHEELS: Partial<
  Record<VehicleModel, { readonly front: number; readonly widths: readonly [number, number] }>
> = { tractor: { front: 0.54, widths: [0.28, 0.42] } }

const wheels = (model: VehicleModel): Array<BufferGeometry> => {
  const r = VEHICLES[model].wheelRadius,
    front = Math.max(...wheelLayout(model).map((w) => w.x)),
    drawn = DRAWN_WHEELS[model]
  return wheelLayout(model).map(({ x, z }) => {
    const ahead = x === front,
      radius = ahead ? (drawn?.front ?? r) : r,
      width = drawn?.widths[ahead ? 0 : 1] ?? 0.24
    return paint(
      new CylinderGeometry(radius, radius, width, 8).rotateX(Math.PI / 2).translate(x, radius, z),
      PALETTE.outline,
    )
  })
}
const glass = PALETTE.carabinieriBlue
/**
 * Roof bars and bright trim, drawn at reading widths (as the rails are: architecture.md): a real 5 cm bar would be under a
 * texel at the view's 10–16 texels/m (5–8 when tuned, 270 texels tall) and flicker, so a bar is
 * 0.18–0.2 m wide and the 500's moustache 0.16 m tall.
 */
const trim = PALETTE.plasterGrey

/** Body builders per vehicle model (the wheels come from `wheelLayout`), sized from VEHICLES; `paint` is the body colour. */
const VEHICLE_BODIES = {
  panda: (body) => {
    const { length: l, width: w } = VEHICLES.panda
    return [
      box(l, 0.75, w, 0, 0.3, 0, body),
      box(l * 0.6, 0.55, w * 0.92, -l * 0.08, 1.05, 0, glass),
      box(l * 0.62, 0.08, w * 0.94, -l * 0.08, 1.6, 0, body),
    ]
  },
  ape: (body) => {
    const { length: l, width: w } = VEHICLES.ape
    return [
      box(l * 0.38, 1.05, w * 0.9, l * 0.3, 0.35, 0, body),
      box(0.06, 0.4, w * 0.75, l * 0.49, 0.95, 0, glass),
      box(l * 0.6, 0.1, w, -l * 0.18, 0.55, 0, PALETTE.woodBrown),
      box(l * 0.6, 0.4, 0.06, -l * 0.18, 0.65, w / 2 - 0.03, PALETTE.woodBrown),
      box(l * 0.6, 0.4, 0.06, -l * 0.18, 0.65, -w / 2 + 0.03, PALETTE.woodBrown),
    ]
  },
  truck: (body) => {
    const { length: l, width: w } = VEHICLES.truck
    return [
      box(1.9, 1.9, w, l / 2 - 0.95, 0.6, 0, body),
      box(0.06, 0.7, w * 0.85, l / 2, 1.6, 0, glass),
      box(l - 2.1, 0.25, w, -1.05, 0.9, 0, PALETTE.stoneDark),
      box(2.4, 1.5, w * 0.8, -1.4, 1.15, 0, PALETTE.marbleWhite),
    ]
  },
  // Short and tall: a long glasshouse on a short body, its bright moustache across the nose.
  cinquecento: (body) => {
    const { length: l, width: w } = VEHICLES.cinquecento
    return [
      box(l, 0.62, w, 0, 0.3, 0, body),
      box(0.04, 0.16, w * 0.45, l / 2, 0.6, 0, trim),
      box(l * 0.56, 0.47, w * 0.9, -l * 0.07, 0.92, 0, glass),
      box(l * 0.58, 0.1, w * 0.92, -l * 0.07, 1.39, 0, body),
    ]
  },
  // A hatchback with a long sloping bonnet: the windscreen stepped down over the scuttle, the glasshouse run back to the tail.
  punto: (body) => {
    const { length: l, width: w } = VEHICLES.punto
    return [
      box(l, 0.62, w, 0, 0.3, 0, body),
      box(l * 0.1, 0.22, w * 0.88, l * 0.2, 0.92, 0, glass),
      box(l * 0.63, 0.48, w * 0.9, -l * 0.165, 0.92, 0, glass),
      box(l * 0.6, 0.09, w * 0.92, -l * 0.18, 1.4, 0, body),
    ]
  },
  // Raised on its big wheels over black cladding, roof bars on top.
  duster: (body) => {
    const { length: l, width: w } = VEHICLES.duster
    return [
      box(l, 0.28, w + 0.02, 0, 0.32, 0, PALETTE.outline),
      box(l, 0.5, w, 0, 0.6, 0, body),
      box(l * 0.6, 0.45, w * 0.9, -l * 0.06, 1.1, 0, glass),
      box(l * 0.62, 0.08, w * 0.92, -l * 0.06, 1.55, 0, body),
      box(l * 0.5, 0.06, 0.2, -l * 0.06, 1.63, w * 0.38, trim),
      box(l * 0.5, 0.06, 0.2, -l * 0.06, 1.63, -w * 0.38, trim),
    ]
  },
  // An estate: the glasshouse runs back almost to the tail, roof rails along it.
  tipo: (body) => {
    const { length: l, width: w } = VEHICLES.tipo
    return [
      box(l, 0.62, w, 0, 0.3, 0, body),
      box(l * 0.66, 0.47, w * 0.9, -l * 0.12, 0.92, 0, glass),
      box(l * 0.67, 0.07, w * 0.92, -l * 0.12, 1.39, 0, body),
      box(l * 0.55, 0.05, 0.18, -l * 0.14, 1.46, w * 0.4, trim),
      box(l * 0.55, 0.05, 0.18, -l * 0.14, 1.46, -w * 0.4, trim),
    ]
  },
  // A tall high-roof panel van: a short bonnet, a raked windscreen over a cab with side windows, the high roof running from the
  // windscreen's top over the cab and a blind cargo box to the tail,
  // its sliding door's seams on the sides and its twin doors' at the back, black plastic bumpers, sills and mirrors. Drawn from the
  // nose back (`slab`), so the cab's and the box's lengths read from the data sheet.
  van: (body) => {
    const { length: l, width: w, height: h } = VEHICLES.van
    const slab = (
      from: number,
      to: number,
      top: number,
      bottom: number,
      d: number,
      hex: number,
      z = 0,
    ) => box(to - from, top - bottom, d, l / 2 - (from + to) / 2, bottom, z, hex)
    return [
      slab(0, l, 0.95, 0.33, w, body),
      slab(-0.04, 0.38, 0.72, 0.3, w + 0.02, PALETTE.outline),
      slab(l - 0.34, l + 0.04, 0.72, 0.3, w + 0.02, PALETTE.outline),
      slab(0.5, l - 0.5, 0.5, 0.3, w + 0.02, PALETTE.outline),
      slab(0.4, 1.15, 1.17, 0.95, w * 0.94, body),
      slab(1.15, 3.05, 1.57, 1.17, w * 0.92, glass),
      slab(1.6, 3.05, 1.97, 1.57, w * 0.92, glass),
      slab(1.6, 3.05, h, 1.97, w, body),
      slab(3, l, h, 0.95, w, body),
      slab(3.3, 3.44, 2.2, 1, w + 0.03, PALETTE.outline),
      slab(4.7, 4.84, 2.2, 1, w + 0.03, PALETTE.outline),
      slab(3.3, 4.84, 1.14, 1, w + 0.03, PALETTE.outline),
      slab(l - 0.03, l + 0.03, 2.2, 1, 0.14, PALETTE.outline),
      slab(1.75, 1.95, 1.6, 1.25, w + 0.3, PALETTE.outline),
    ]
  },
  // A narrow bonnet from the nose to a glass cab over the rear axle, wings over the big rear wheels, a black chassis and front
  // weight under the bonnet, the exhaust stack upright by the cab's right pillar and the three-point hitch behind.
  tractor: (body) => {
    const { length: l, height: h } = VEHICLES.tractor
    const nose = l / 2,
      cab = [-0.1, -1.55] as const,
      rear = VEHICLES.tractor.wheels.find((wheel) => !wheel.steered)!
    return [
      box(nose + 1.3, 0.2, 0.6, (nose - 1.3) / 2, 0.42, 0, PALETTE.outline),
      box(0.16, 0.55, 0.7, nose - 0.08, 0.45, 0, PALETTE.outline),
      box(nose - cab[0] - 0.16, 0.85, 0.76, (nose - 0.16 + cab[0]) / 2, 0.62, 0, body),
      box(cab[0] - cab[1], 0.18, 1.35, (cab[0] + cab[1]) / 2, 0.92, 0, PALETTE.outline),
      box(cab[0] - cab[1], 1.26, 1.3, (cab[0] + cab[1]) / 2, 1.1, 0, glass),
      box(cab[0] - cab[1] + 0.15, 0.14, 1.45, (cab[0] + cab[1]) / 2, h - 0.14, 0, body),
      box(1.3, 0.1, 0.42, rear.x, 2 * VEHICLES.tractor.wheelRadius + 0.04, rear.y, body),
      box(1.3, 0.1, 0.42, rear.x, 2 * VEHICLES.tractor.wheelRadius + 0.04, -rear.y, body),
      box(0.1, 1.1, 0.1, cab[0] + 0.05, 1.35, 0.58, PALETTE.outline),
      box(0.3, 0.3, 0.8, -nose + 0.15, 0.45, 0, PALETTE.outline),
    ]
  },
  // A long box on a high floor: a black skirt, a band of side windows the length of the saloon, a tall windscreen under a dark
  // destination sign, the air conditioning on the roof and the engine's grille across the back. Its two glass doors on the right:
  // the front one ahead of the front axle, the middle one at the body's middle, which the bus stands at a stop with. Drawn from
  // the nose back (`slab`).
  bus: (body) => {
    const { length: l, width: w, height: h } = VEHICLES.bus
    const slab = (
      from: number,
      to: number,
      top: number,
      bottom: number,
      d: number,
      hex: number,
      z = 0,
    ) => box(to - from, top - bottom, d, l / 2 - (from + to) / 2, bottom, z, hex)
    const door = (from: number, to: number) => slab(from, to, 2.75, 0.4, 0.06, glass, w / 2)
    return [
      slab(0, l, 0.75, 0.3, w, PALETTE.outline),
      slab(0, l, h - 0.25, 0.75, w, body),
      slab(0.9, l - 0.5, 2.55, 1.35, w + 0.03, glass),
      slab(-0.03, 0.06, 2.75, 1.05, w * 0.94, glass),
      slab(-0.03, 0.06, 3.05, 2.8, w * 0.8, PALETTE.outline),
      slab(l - 0.06, l + 0.03, 1.55, 0.95, w * 0.8, PALETTE.outline),
      slab(0, l, h, h - 0.25, w * 0.96, body),
      slab(l * 0.45, l * 0.75, h + 0.25, h, w * 0.7, PALETTE.plasterGrey),
      door(0.2, 1.25),
      door(l / 2 - 0.6, l / 2 + 0.6),
    ]
  },
  carabinieri: () => {
    const { length: l, width: w } = VEHICLES.carabinieri
    return [
      box(l, 0.7, w, 0, 0.3, 0, PALETTE.carabinieriBlue),
      box(l, 0.12, w + 0.02, 0, 0.62, 0, PALETTE.signalRed),
      box(l * 0.5, 0.45, w * 0.9, -l * 0.06, 1.0, 0, PALETTE.outline),
      box(l * 0.52, 0.08, w * 0.92, -l * 0.06, 1.45, 0, PALETTE.marbleWhite),
      box(0.3, 0.12, w * 0.7, -l * 0.02, 1.53, 0, PALETTE.limestone),
      box(0.3, 0.1, w * 0.3, -l * 0.02, 1.55, w * 0.2, PALETTE.carabinieriBlue),
    ]
  },
} as const satisfies Record<VehicleModel, (paint: number) => Array<BufferGeometry>>

/** A pair of lamps (or one, at `z` 0) on a front or back face: centre x, bottom y, half the spacing z, box size. */
const lampPair = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  hex: number,
): Array<BufferGeometry> =>
  z === 0
    ? [box(0.06, h, w, x, y, 0, hex)]
    : [box(0.06, h, w, x, y, z, hex), box(0.06, h, w, x, y, -z, hex)]

/** Head lamps (white, on the front face) and tail lamps (red, on the back face) per model, standing 3 cm proud of the body. */
const VEHICLE_LAMPS = {
  panda: () => {
    const { length: l, width: w } = VEHICLES.panda
    return [
      ...lampPair(l / 2, 0.75, w * 0.32, 0.3, 0.16, PALETTE.marbleWhite),
      ...lampPair(-l / 2, 0.8, w * 0.36, 0.24, 0.14, PALETTE.signalRed),
    ]
  },
  ape: () => {
    const { length: l, width: w } = VEHICLES.ape
    return [
      ...lampPair(l * 0.49, 0.62, 0, 0.22, 0.16, PALETTE.marbleWhite),
      ...lampPair(-l * 0.48, 0.72, w / 2 - 0.06, 0.12, 0.12, PALETTE.signalRed),
    ]
  },
  truck: () => {
    const { length: l, width: w } = VEHICLES.truck
    return [
      ...lampPair(l / 2, 0.8, w * 0.36, 0.3, 0.16, PALETTE.marbleWhite),
      ...lampPair(-l / 2, 0.92, w * 0.4, 0.26, 0.14, PALETTE.signalRed),
    ]
  },
  // Round head lamps; tall tail lamps.
  cinquecento: () => {
    const { length: l, width: w } = VEHICLES.cinquecento
    return [
      ...lampPair(l / 2, 0.7, w * 0.3, 0.2, 0.2, PALETTE.marbleWhite),
      ...lampPair(-l / 2, 0.7, w * 0.36, 0.16, 0.22, PALETTE.signalRed),
    ]
  },
  // Long swept head lamps; tall tail lamps up the hatch's sides.
  punto: () => {
    const { length: l, width: w } = VEHICLES.punto
    return [
      ...lampPair(l / 2, 0.72, w * 0.33, 0.36, 0.13, PALETTE.marbleWhite),
      ...lampPair(-l / 2, 0.72, w * 0.4, 0.14, 0.3, PALETTE.signalRed),
    ]
  },
  duster: () => {
    const { length: l, width: w } = VEHICLES.duster
    return [
      ...lampPair(l / 2, 0.88, w * 0.34, 0.32, 0.14, PALETTE.marbleWhite),
      ...lampPair(-l / 2, 0.92, w * 0.4, 0.22, 0.16, PALETTE.signalRed),
    ]
  },
  // Wide, low tail lamps across the estate's tailgate.
  tipo: () => {
    const { length: l, width: w } = VEHICLES.tipo
    return [
      ...lampPair(l / 2, 0.72, w * 0.33, 0.36, 0.12, PALETTE.marbleWhite),
      ...lampPair(-l / 2, 0.78, w * 0.34, 0.36, 0.12, PALETTE.signalRed),
    ]
  },
  // Low head lamps; tall, narrow tail lamps up the rear corners.
  van: () => {
    const { length: l, width: w } = VEHICLES.van
    return [
      ...lampPair(l / 2, 0.72, w * 0.34, 0.34, 0.16, PALETTE.marbleWhite),
      ...lampPair(-l / 2, 0.85, w * 0.45, 0.14, 0.6, PALETTE.signalRed),
    ]
  },
  // Head lamps in the bonnet's nose, over the front weight; tail lamps under the back of the rear wings, clear of the wheels.
  tractor: () => {
    const { length: l } = VEHICLES.tractor,
      rear = VEHICLES.tractor.wheels.find((wheel) => !wheel.steered)!
    return [
      ...lampPair(l / 2 - 0.16, 1.1, 0.24, 0.16, 0.12, PALETTE.marbleWhite),
      ...lampPair(rear.x - 0.68, 1.3, rear.y + 0.1, 0.14, 0.12, PALETTE.signalRed),
    ]
  },
  // Head lamps low in the front's corners; tall tail lamps up the back's.
  bus: () => {
    const { length: l, width: w } = VEHICLES.bus
    return [
      ...lampPair(l / 2, 0.6, w * 0.38, 0.4, 0.18, PALETTE.marbleWhite),
      ...lampPair(-l / 2, 0.9, w * 0.44, 0.18, 0.7, PALETTE.signalRed),
    ]
  },
  carabinieri: () => {
    const { length: l, width: w } = VEHICLES.carabinieri
    return [
      ...lampPair(l / 2, 0.7, w * 0.32, 0.34, 0.16, PALETTE.marbleWhite),
      ...lampPair(-l / 2, 0.78, w * 0.35, 0.3, 0.14, PALETTE.signalRed),
    ]
  },
} as const satisfies Record<VehicleModel, () => Array<BufferGeometry>>

const lampGeometry = new Map<VehicleModel, BufferGeometry>()
/** A model's lamps, built once and shared by every vehicle of the model (never disposed). */
const lampsOf = (model: VehicleModel): BufferGeometry => {
  let geometry = lampGeometry.get(model)
  if (geometry === undefined) lampGeometry.set(model, (geometry = merge(VEHICLE_LAMPS[model]())))
  return geometry
}

/**
 * Where smoke and fire leave each model's engine, in its mesh's frame (forward, up from the ground, right; m), just outside the
 * body so they show: over each car's and the tractor's bonnet, in front of the truck's grille (its engine sits under the cab-over
 * cab), behind the bus's back (its engine sits across the rear), and behind the Ape's cab over the bed (its two-stroke sits under
 * the seat).
 */
const ENGINE = {
  panda: { x: 1.35, y: 1.05, z: 0 },
  ape: { x: 0.1, y: 0.75, z: 0 },
  truck: { x: 4.05, y: 1.1, z: 0 },
  cinquecento: { x: 1.25, y: 0.92, z: 0 },
  punto: { x: 1.4, y: 0.92, z: 0 },
  duster: { x: 1.55, y: 1.1, z: 0 },
  tipo: { x: 1.65, y: 0.92, z: 0 },
  van: { x: 1.9, y: 1.22, z: 0 },
  tractor: { x: 1.2, y: 1.6, z: 0 },
  bus: { x: -5.55, y: 1.3, z: 0 },
  carabinieri: { x: 1.6, y: 1, z: 0 },
} as const satisfies Record<
  VehicleModel,
  { readonly x: number; readonly y: number; readonly z: number }
>

/**
 * The x-ray's flat yellow, unlit. It is divided by the post pass's exposure, as the lamps are
 * (`sky/glow`), so it shows the same yellow on screen at any hour, not one brightened 4× at night.
 */
const xrayMaterial = new ShaderMaterial({
  uniforms: { uColor: { value: new Color(PALETTE.signYellow) }, uExposure: SKY_UNIFORMS.uExposure },
  vertexShader:
    "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader:
    "uniform vec3 uColor; uniform float uExposure; void main() { gl_FragColor = vec4(uColor / uExposure, 1.0); }",
  depthFunc: GreaterDepth,
  depthWrite: false,
})
/** How far over the ground an x-ray proxy's bottom stays, m: sloped terrain at the feet would light it up. */
const XRAY_FLOOR = 0.15

/**
 * A silhouette box drawn only where something nearer covers it. It encloses every given shape, so
 * the actor's own body is always behind its front faces and never shows through; its bottom stays
 * a little above the ground.
 */
export const xray = (shapes: ReadonlyArray<BufferGeometry>): Mesh => {
  const bounds = new Box3()
  for (const shape of shapes) {
    shape.computeBoundingBox()
    if (shape.boundingBox !== null) bounds.union(shape.boundingBox)
  }
  bounds.expandByScalar(0.05)
  bounds.min.y = XRAY_FLOOR
  const size = bounds.getSize(new Vector3()),
    centre = bounds.getCenter(new Vector3())
  const proxy = new Mesh(
    new BoxGeometry(size.x, size.y, size.z).translate(centre.x, centre.y, centre.z),
    xrayMaterial,
  )
  proxy.renderOrder = DRAW_ORDER.xray // after the opaque world, so the depth buffer is complete
  return proxy
}

/**
 * A rendered actor: its body, and the x-ray proxies it shows while the world hides it. A proxy is
 * built the first time it shows: only the player and the car they drive ever show one, so the
 * other people, animals and cars never build one.
 */
export class ActorNode extends Group {
  readonly body: Mesh
  private readonly proxies = new Map<string, Mesh>()
  private shown: Mesh | undefined = undefined
  constructor(geometry: BufferGeometry, material: Material) {
    super()
    this.body = new Mesh(geometry, material)
    this.body.castShadow = true
    this.rotation.order = "YZX" // heading outermost, then pitch (or lying down) about the right axis, then roll about the forward one
    this.add(this.body)
  }

  /** Shows its x-ray silhouette (`on`) or hides it. */
  showXray(on: boolean): void {
    this.showProxy(on ? "body" : undefined)
  }

  /** Shows the proxy named `key`, built by `proxy` the first time, in place of the one shown before; `undefined` shows none. */
  protected showProxy(key: string | undefined): void {
    let next = key === undefined ? undefined : this.proxies.get(key)
    if (key !== undefined && next === undefined) {
      next = this.proxy(key)
      this.proxies.set(key, next)
      this.add(next)
    }
    if (next === this.shown) return
    if (this.shown !== undefined) this.shown.visible = false
    if (next !== undefined) next.visible = true
    this.shown = next
  }

  /** Builds the proxy named `key`: here the one there is, round the body where it hangs. */
  protected proxy(_key: string): Mesh {
    const proxy = xray([this.body.geometry])
    proxy.position.copy(this.body.position)
    return proxy
  }

  /** Frees the node's own geometry: its x-ray proxies (a vehicle's body is shared per model and paint). */
  dispose(): void {
    for (const proxy of this.proxies.values()) proxy.geometry.dispose()
  }
}

/** A vehicle node, placed at the vehicle's centre of mass: body and proxy hang its `cg` below. */
export class VehicleNode extends ActorNode {
  readonly model: VehicleModel
  /** Its body colour, as the sim gave it (sRGB hex). */
  readonly paint: number
  /** Where its engine's smoke and fire leave, in the node's frame. */
  readonly engine: Vector3
  /** Engine smoke and flames owed but not yet spawned (a fraction of a puff a frame still smokes, every few frames). */
  smokeDebt = 0
  flameDebt = 0
  /** Where its engine was when it last gave off smoke, and when (sim s): the next frame's smoke trails out from there. */
  readonly smoked = new Vector3()
  smokedAt = -1
  /** Head and tail lamps, a child of the body: the model's shared geometry, unlit, dark (off) until `setLamps(true)`. */
  readonly lamps: Mesh
  constructor(model: VehicleModel, paint: number, geometry: BufferGeometry, material: Material) {
    super(geometry, material)
    this.model = model
    this.paint = paint
    this.body.position.y = -VEHICLES[model].cg
    this.engine = new Vector3(
      ENGINE[model].x,
      ENGINE[model].y - VEHICLES[model].cg,
      ENGINE[model].z,
    )
    this.lamps = new Mesh(lampsOf(model), vehicleLampMaterials.off)
    this.body.add(this.lamps)
  }
  /** Lamps on (they shine at night: moving traffic, the player's car) or off (parked cars keep the day look). */
  setLamps(on: boolean): void {
    this.lamps.material = on ? vehicleLampMaterials.on : vehicleLampMaterials.off
  }
}

/** A burnt-out shell's soot: the palette's charcoal, with this share of each part's lightness still showing through, its hue burnt off. */
const SOOT = { hex: PALETTE.outline, left: 0.1 } as const
/** `intact` charred: a copy with every vertex colour turned grey and darkened most of the way to charcoal. */
const charred = (intact: BufferGeometry): BufferGeometry => {
  const shell = intact.clone(),
    color = shell.getAttribute("color"),
    [r, g, b] = linear(SOOT.hex),
    left = SOOT.left
  for (let i = 0; i < color.count; i++) {
    const grey = 0.2126 * color.getX(i) + 0.7152 * color.getY(i) + 0.0722 * color.getZ(i) // linear luminance
    color.setXYZ(i, r + (grey - r) * left, g + (grey - g) * left, b + (grey - b) * left)
  }
  return shell
}

const vehicleGeometry = new Map<string, BufferGeometry>()
/** A `model`'s body painted `color`, or once it has blown up (`burnt`) its charred shell: shared per model, paint and state, never freed. */
export const vehicleBody = (model: VehicleModel, color: number, burnt = false): BufferGeometry => {
  const key = burnt ? `${model}:${color}:burnt` : `${model}:${color}`
  let geometry = vehicleGeometry.get(key)
  if (geometry === undefined) {
    geometry = burnt
      ? charred(vehicleBody(model, color))
      : merge([...VEHICLE_BODIES[model](color), ...wheels(model)])
    vehicleGeometry.set(key, geometry)
  }
  return geometry
}
/** A vehicle node, its body intact (`vehicleBody`). */
export const vehicleNode = (model: VehicleModel, color: number, material: Material): VehicleNode =>
  new VehicleNode(model, color, vehicleBody(model, color), material)
