/**
 * The closed set of vehicle models and what each one is: body, mass, wheels, tyres, brakes, engine
 * and gearbox. Handling is not tuned here: top speed, acceleration, braking, cornering grip and the
 * speed at which a vehicle tips over all follow from these numbers in the drive physics
 * (`systems/physics.ts`). Render code keeps its own `satisfies Record<VehicleModel, ...>` mesh
 * table and the audio its trims, so a new model fails to compile until it has stats, a mesh and a
 * sound.
 *
 * Sources: Fiat Panda III 1.2 FIRE 69 CV and Alfa Romeo Giulia 2.0 Turbo 200 CV data sheets, the
 * Piaggio Ape 50 (1.8 kW two-stroke, 37–45 km/h), and an Iveco Trakker 6x4 tipper (Cursor 13,
 * 2100 Nm) laden with a marble block. Gear ratios are representative, set so each engine reaches
 * its published top speed; wheel positions, wheel sizes and roof heights match the meshes in
 * `src/render/actors.ts` (the drawn underbodies sit 0.1–0.2 m above `clearance`).
 *
 * The civilian cars of the realistic-traffic spec take their makers' data sheets (size, mass with a
 * driver, track, tyres, engine, 0–100 km/h and top speed), their published gear ratios, and a
 * magazine's measured stop from 100 km/h, which `brakes.decel` and `tyres.grip` are set to: the
 * Fiat 500 1.2 8V 69 CV of 2007 (Fiat UK press kit, ADAC Autotest: 37.4 m), the Fiat Grande Punto
 * 1.2 8V 65 CV three-door (Fiat UK brochure 2006, ADAC Autotest: 40.5 m, Cd·S 0.65 from
 * AutoScout24), the Dacia Duster II dCi 110 4x2 with the six-speed manual of 2018 (Dacia's
 * specification, ADAC; the TL4 gearbox and a 4.214 final drive that km77's measured km/h per
 * 1000 rpm bear out; no stop is published for it, so the Duster II's that TCS measured on the
 * TCe 125 4x4 in 2019: 37.1 m) and the Fiat Tipo SW 1.6 MultiJet 120 of 2016 (km77, auto motor
 * und sport, ADAC; alVolante: 38.8 m). The Duster's roof bars make its 1.69 m. Weight
 * distribution, the centre of mass's height, frontal area, the diesels' redlines and the
 * Duster's reverse ratio are not published: estimates (the Duster's centre of mass sits as low
 * as keeps it on its wheels held at full lock, as a real one is). `turnRadius` scales each
 * published turning circle as the Panda's does (9.3 m: 2.5).
 */
export const VEHICLE_MODELS = [
  "panda",
  "ape",
  "truck",
  "carabinieri",
  "cinquecento",
  "punto",
  "duster",
  "tipo",
] as const
export type VehicleModel = (typeof VEHICLE_MODELS)[number]

/** What a traffic vehicle is for the mix (GLOSSARY: Kind): the mix draws a kind, then a model of it. */
export type Kind = "car" | "van" | "ape" | "truck" | "bus" | "tractor"

/**
 * The roads a lane class may use: every one; the wide ones, which a truck keeps to (lanes through
 * the village arches are too narrow); or every one but the motor roads, which a moped keeps off
 * (`isMotorRoad`, art. 175).
 */
export type RoadPolicy = "any" | "wide" | "offMotor"

/** Every lane class, in the map file's order (ADR 0007, GLOSSARY: Lane class). */
export const LANE_CLASSES = ["panda", "ape", "truck", "giulia"] as const
export type LaneClass = (typeof LANE_CLASSES)[number]

/** A value for each lane class, keys in `LANE_CLASSES`' order. */
export const perLaneClass = <T>(of: (cls: LaneClass) => T): Record<LaneClass, T> =>
  Object.fromEntries(LANE_CLASSES.map((cls) => [cls, of(cls)])) as Record<LaneClass, T>

/**
 * A lane class: the model whose footprint the map build fits its lanes to and stands on the parked
 * spots, the roads it may use, whether it keeps to the loops of its network because it never turns
 * round, and whether it parks (the build marks the spots it stands level on).
 */
interface LaneClassSpec {
  readonly model: VehicleModel
  readonly roads: RoadPolicy
  readonly loopsOnly: boolean
  readonly parks: boolean
}

/**
 * Each lane class's spec. A model reads the lanes and the level bit of its class
 * (`VEHICLES[model].laneClass`), and a new model joins the smallest class whose footprint holds its
 * own and whose policy it shares, so it needs no rebake.
 */
export const LANE_CLASS_SPECS = {
  panda: { model: "panda", roads: "any", loopsOnly: false, parks: true },
  ape: { model: "ape", roads: "offMotor", loopsOnly: false, parks: true },
  truck: { model: "truck", roads: "wide", loopsOnly: true, parks: true },
  giulia: { model: "carabinieri", roads: "any", loopsOnly: false, parks: true },
} as const satisfies Record<LaneClass, LaneClassSpec>

/** A lane class whose level bits the build marks on the parked spots. */
export type ParkableClass = {
  [C in LaneClass]: (typeof LANE_CLASS_SPECS)[C]["parks"] extends true ? C : never
}[LaneClass]

/** The parkable classes, in the map file's order: bit k of a spot's `level` is the k-th's. */
export const PARKABLE_CLASSES = LANE_CLASSES.filter(
  (cls): cls is ParkableClass => LANE_CLASS_SPECS[cls].parks,
)

/** A wheel's contact point at rest, from the centre of mass (forward and left, m), and what it does. */
export interface WheelSpec {
  readonly x: number
  readonly y: number
  readonly steered: boolean
  readonly driven: boolean
}

/** A piston engine: what it burns, how it is built, and its full-load torque curve. */
export interface EngineSpec {
  readonly fuel: "petrol" | "diesel"
  /** Two-stroke or four-stroke cycle. */
  readonly strokes: 2 | 4
  readonly cylinders: number
  /** Swept volume, cm³. */
  readonly displacement: number
  readonly aspiration: "natural" | "turbo"
  /** Peak torque (N·m) from `torqueRpm`, peak power (kW) at `powerRpm`. */
  readonly torque: number
  readonly torqueRpm: number
  readonly power: number
  readonly powerRpm: number
  readonly idle: number
  readonly redline: number
}

/** An automatic (or automated) gearbox: forward ratios lowest first, reverse, final drive. */
interface GearboxSpec {
  readonly ratios: ReadonlyArray<number>
  readonly reverse: number
  readonly final: number
  /** Seconds a shift cuts the drive. */
  readonly shift: number
  /** Engine rpm the clutch slips at in first gear under full pedal (a launch). */
  readonly launch: number
}

/** One model's body, mass, wheels, tyres, brakes, engine, gearbox, drag and suspension: everything its handling follows from. */
export interface VehicleSpec {
  readonly label: string
  readonly kind: Kind
  /** The lane class whose lanes it drives and whose level bit it parks by: its footprint is no larger than the class model's. */
  readonly laneClass: LaneClass
  /** Body length and width in metres (collision is a row of circles along the length). */
  readonly length: number
  readonly width: number
  /** Roof height and underbody clearance above the ground at rest, m (where the body touches down when it lands or rolls). */
  readonly height: number
  readonly clearance: number
  /** Kerb mass with a driver (and the truck's marble), kg. */
  readonly mass: number
  /** Height of the centre of mass above the ground at rest, m. */
  readonly cg: number
  readonly wheels: ReadonlyArray<WheelSpec>
  readonly wheelRadius: number
  /** A tyre's tread width, m (each model's stock tyre size): how much water it ploughs. */
  readonly tyreWidth: number
  /** Tyre grip as a share of the surface's (truck and Ape tyres grip less than a car's), and the slip angle of peak cornering force, rad. */
  readonly tyres: { readonly grip: number; readonly slip: number }
  /** Turning radius of the centre of mass at full lock and walking pace, m (sets the steering lock). */
  readonly turnRadius: number
  /** Full-pedal braking as a deceleration (m/s²) if the tyres allow it, the front axle's share, and whether ABS keeps the wheels from locking. */
  readonly brakes: { readonly decel: number; readonly front: number; readonly abs: boolean }
  /** Traction control: the driven wheels never spin. */
  readonly traction: boolean
  readonly engine: EngineSpec
  readonly gearbox: GearboxSpec
  /** Drag coefficient × frontal area, m². */
  readonly drag: number
  /** Road-speed limiter, m/s (trucks are held to 90 km/h). */
  readonly limiter?: number
  /**
   * Height of the engine's air intake above the ground at rest, m (estimates from each model's layout): water over it stalls the
   * engine. The Panda and the Giulia breathe behind the grille, the Ape under its seat, the truck through a stack behind the cab.
   */
  readonly intake: number
  /**
   * Suspension: natural frequency of the body on its springs (Hz), damping ratio, and the front and
   * rear anti-roll bars' stiffness as a share of the springs' (a stiffer front bar makes the car
   * understeer at the limit instead of spinning).
   */
  readonly ride: {
    readonly hz: number
    readonly damping: number
    readonly antiRoll: readonly [front: number, rear: number]
  }
}

const wheel = (x: number, y: number, steered: boolean, driven: boolean): WheelSpec => ({
  x,
  y,
  steered,
  driven,
})

/** Every model's spec. */
export const VEHICLES = {
  panda: {
    label: "Fiat Panda",
    kind: "car",
    laneClass: "panda",
    length: 3.7,
    width: 1.65,
    height: 1.68,
    clearance: 0.2,
    mass: 1015,
    cg: 0.56,
    // Front-wheel drive, 57 % on the front axle.
    wheels: [
      wheel(1, 0.725, true, true),
      wheel(1, -0.725, true, true),
      wheel(-1.3, 0.725, false, false),
      wheel(-1.3, -0.725, false, false),
    ],
    wheelRadius: 0.3,
    tyreWidth: 0.175, // 175/65 R14
    tyres: { grip: 1, slip: 0.13 },
    turnRadius: 2.5,
    brakes: { decel: 10, front: 0.7, abs: true },
    traction: false,
    engine: {
      fuel: "petrol",
      strokes: 4,
      cylinders: 4,
      displacement: 1242,
      aspiration: "natural",
      torque: 102,
      torqueRpm: 3000,
      power: 51,
      powerRpm: 5500,
      idle: 800,
      redline: 6200,
    },
    gearbox: {
      ratios: [3.909, 2.238, 1.52, 1.156, 0.946],
      reverse: 3.909,
      final: 4.071,
      shift: 0.35,
      launch: 1800,
    },
    drag: 0.69,
    intake: 0.6,
    ride: { hz: 1.5, damping: 0.35, antiRoll: [0.6, 0.2] },
  },
  ape: {
    label: "Piaggio Ape",
    kind: "ape",
    laneClass: "ape",
    length: 2.9,
    width: 1.4,
    height: 1.4,
    clearance: 0.2,
    mass: 385,
    cg: 0.62,
    // One wheel in front, the rear axle driven; 40 % on the front wheel.
    wheels: [
      wheel(1.05, 0, true, false),
      wheel(-0.7, 0.6, false, true),
      wheel(-0.7, -0.6, false, true),
    ],
    wheelRadius: 0.25,
    tyreWidth: 0.1, // 4.00-10
    tyres: { grip: 0.85, slip: 0.15 },
    turnRadius: 2.15,
    brakes: { decel: 6.5, front: 0.5, abs: false },
    traction: false,
    engine: {
      fuel: "petrol",
      strokes: 2,
      cylinders: 1,
      displacement: 50,
      aspiration: "natural",
      torque: 3.4,
      torqueRpm: 4500,
      power: 1.8,
      powerRpm: 5750,
      idle: 1600,
      redline: 6800,
    },
    gearbox: { ratios: [5.8, 3.3, 2, 1.25], reverse: 5.8, final: 10.8, shift: 0.4, launch: 4500 },
    drag: 1.15,
    intake: 0.45,
    ride: { hz: 2, damping: 0.25, antiRoll: [0, 0.8] },
  },
  truck: {
    label: "Camion del marmo",
    kind: "truck",
    laneClass: "truck",
    length: 7.6,
    width: 2.45,
    height: 2.65,
    clearance: 0.4,
    mass: 26000,
    cg: 1.7,
    // Cab-over front axle, the driven rear tandem as one axle midway between its two; 40 % on the front.
    wheels: [
      wheel(2.8, 1.075, true, false),
      wheel(2.8, -1.075, true, false),
      wheel(-1.85, 1.075, false, true),
      wheel(-1.85, -1.075, false, true),
    ],
    wheelRadius: 0.5,
    tyreWidth: 0.315, // 315/80 R22.5
    tyres: { grip: 0.8, slip: 0.12 },
    turnRadius: 4.6,
    brakes: { decel: 6.5, front: 0.35, abs: true },
    traction: true,
    engine: {
      fuel: "diesel",
      strokes: 4,
      cylinders: 6,
      displacement: 12880,
      aspiration: "turbo",
      torque: 2100,
      torqueRpm: 1000,
      power: 302,
      powerRpm: 1900,
      idle: 600,
      redline: 2300,
    },
    gearbox: {
      ratios: [15.86, 12.33, 9.57, 7.44, 5.87, 4.57, 3.47, 2.7, 2.1, 1.63, 1.29, 1],
      reverse: 14.5,
      final: 3.77,
      shift: 0.5,
      launch: 1000,
    },
    drag: 6,
    limiter: 25,
    intake: 2.4,
    ride: { hz: 1.8, damping: 0.3, antiRoll: [0.6, 0.6] },
  },
  carabinieri: {
    label: "Alfa Romeo Giulia dei Carabinieri",
    kind: "car",
    laneClass: "giulia",
    length: 4.6,
    width: 1.85,
    height: 1.55,
    clearance: 0.15,
    mass: 1580,
    cg: 0.5,
    // Rear-wheel drive, 50:50.
    wheels: [
      wheel(1.41, 0.825, true, false),
      wheel(1.41, -0.825, true, false),
      wheel(-1.41, 0.825, false, true),
      wheel(-1.41, -0.825, false, true),
    ],
    wheelRadius: 0.33,
    tyreWidth: 0.225, // 225/55 R17
    tyres: { grip: 1.05, slip: 0.12 },
    turnRadius: 2.75,
    brakes: { decel: 11, front: 0.65, abs: true },
    traction: true,
    engine: {
      fuel: "petrol",
      strokes: 4,
      cylinders: 4,
      displacement: 1995,
      aspiration: "turbo",
      torque: 330,
      torqueRpm: 1750,
      power: 147,
      powerRpm: 4500,
      idle: 750,
      redline: 6000,
    },
    gearbox: {
      ratios: [5, 3.2, 2.14, 1.72, 1.31, 1, 0.82, 0.64],
      reverse: 3.46,
      final: 3.27,
      shift: 0.12,
      launch: 1800,
    },
    drag: 0.68,
    intake: 0.55,
    ride: { hz: 1.6, damping: 0.35, antiRoll: [0.8, 0.3] },
  },
  cinquecento: {
    label: "Fiat 500",
    kind: "car",
    laneClass: "panda",
    length: 3.55,
    width: 1.63,
    height: 1.49,
    clearance: 0.14,
    mass: 940,
    cg: 0.53,
    // Front-wheel drive, 60 % on the front axle.
    wheels: [
      wheel(0.92, 0.705, true, true),
      wheel(0.92, -0.705, true, true),
      wheel(-1.38, 0.705, false, false),
      wheel(-1.38, -0.705, false, false),
    ],
    wheelRadius: 0.29,
    tyreWidth: 0.175, // 175/65 R14
    tyres: { grip: 1.05, slip: 0.13 },
    turnRadius: 2.45,
    brakes: { decel: 12, front: 0.7, abs: true },
    traction: false,
    engine: {
      fuel: "petrol",
      strokes: 4,
      cylinders: 4,
      displacement: 1242,
      aspiration: "natural",
      torque: 102,
      torqueRpm: 3000,
      power: 51,
      powerRpm: 5500,
      idle: 800,
      redline: 6200,
    },
    gearbox: {
      ratios: [3.909, 2.158, 1.48, 1.121, 0.897],
      reverse: 3.818,
      final: 3.438,
      shift: 0.35,
      launch: 1800,
    },
    drag: 0.67,
    intake: 0.55,
    ride: { hz: 1.6, damping: 0.35, antiRoll: [0.6, 0.2] },
  },
  punto: {
    label: "Fiat Grande Punto",
    kind: "car",
    laneClass: "giulia",
    length: 4.03,
    width: 1.69,
    height: 1.49,
    clearance: 0.14,
    mass: 1090,
    cg: 0.52,
    // Front-wheel drive, 61 % on the front axle.
    wheels: [
      wheel(0.98, 0.735, true, true),
      wheel(0.98, -0.735, true, true),
      wheel(-1.53, 0.735, false, false),
      wheel(-1.53, -0.735, false, false),
    ],
    wheelRadius: 0.3,
    tyreWidth: 0.175, // 175/65 R15
    tyres: { grip: 1, slip: 0.13 },
    turnRadius: 2.7,
    brakes: { decel: 12, front: 0.7, abs: true },
    traction: false,
    engine: {
      fuel: "petrol",
      strokes: 4,
      cylinders: 4,
      displacement: 1242,
      aspiration: "natural",
      torque: 102,
      torqueRpm: 3000,
      power: 48,
      powerRpm: 5500,
      idle: 800,
      redline: 6200,
    },
    gearbox: {
      ratios: [3.909, 2.158, 1.48, 1.121, 0.921],
      reverse: 3.818,
      final: 4.071,
      shift: 0.35,
      launch: 1800,
    },
    drag: 0.65,
    intake: 0.6,
    ride: { hz: 1.5, damping: 0.35, antiRoll: [0.6, 0.2] },
  },
  duster: {
    label: "Dacia Duster",
    kind: "car",
    laneClass: "giulia",
    length: 4.34,
    width: 1.8,
    height: 1.69,
    clearance: 0.21,
    mass: 1280,
    cg: 0.6,
    // Front-wheel drive, 60 % on the front axle.
    wheels: [
      wheel(1.07, 0.78, true, true),
      wheel(1.07, -0.78, true, true),
      wheel(-1.6, 0.78, false, false),
      wheel(-1.6, -0.78, false, false),
    ],
    wheelRadius: 0.34,
    tyreWidth: 0.215, // 215/65 R16
    tyres: { grip: 1.04, slip: 0.13 },
    turnRadius: 2.75,
    brakes: { decel: 12, front: 0.7, abs: true },
    traction: true,
    engine: {
      fuel: "diesel",
      strokes: 4,
      cylinders: 4,
      displacement: 1461,
      aspiration: "turbo",
      torque: 260,
      torqueRpm: 1750,
      power: 80,
      powerRpm: 4000,
      idle: 800,
      redline: 4500,
    },
    gearbox: {
      ratios: [3.727, 1.947, 1.323, 0.975, 0.763, 0.638],
      reverse: 3.545,
      final: 4.214,
      shift: 0.5,
      launch: 1300,
    },
    drag: 1,
    intake: 0.75,
    ride: { hz: 1.4, damping: 0.35, antiRoll: [0.6, 0.25] },
  },
  tipo: {
    label: "Fiat Tipo SW",
    kind: "car",
    laneClass: "giulia",
    length: 4.57,
    width: 1.79,
    height: 1.51,
    clearance: 0.14,
    mass: 1465,
    cg: 0.54,
    // Front-wheel drive, 62 % on the front axle.
    wheels: [
      wheel(1, 0.77, true, true),
      wheel(1, -0.77, true, true),
      wheel(-1.64, 0.77, false, false),
      wheel(-1.64, -0.77, false, false),
    ],
    wheelRadius: 0.316,
    tyreWidth: 0.205, // 205/55 R16
    tyres: { grip: 1.05, slip: 0.13 },
    turnRadius: 2.95,
    brakes: { decel: 12, front: 0.7, abs: true },
    traction: true,
    engine: {
      fuel: "diesel",
      strokes: 4,
      cylinders: 4,
      displacement: 1598,
      aspiration: "turbo",
      torque: 320,
      torqueRpm: 1750,
      power: 88,
      powerRpm: 3750,
      idle: 800,
      redline: 4500,
    },
    gearbox: {
      ratios: [3.909, 2.118, 1.361, 0.978, 0.756, 0.622],
      reverse: 4,
      final: 3.421,
      shift: 0.35,
      launch: 1500,
    },
    drag: 0.69,
    intake: 0.6,
    ride: { hz: 1.5, damping: 0.35, antiRoll: [0.6, 0.2] },
  },
} as const satisfies Record<VehicleModel, VehicleSpec>
