/**
 * The models the realistic-traffic spec (docs/specs/realistic-traffic.md) added to traffic, the four
 * civilian cars, the van, the tractor and the bus (all but the tractor and the bus park too), as `VEHICLES` (src/sim/vehicles.ts) holds them:
 * what each field means is `VehicleSpec`'s there.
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
 *
 * The van is a Fiat Ducato L2H2 30 2.3 MultiJet 130 panel van of 2014 (ADAC's catalogue: size,
 * 2000 kg with a driver, 12.5 m turning circle; Fiat's sheets and cars-data: tracks, 215/70 R15C,
 * the six-speed's ratios and a 4.93 final drive that km77's km/h per 1000 rpm bear out, 150 km/h;
 * Fiat's catalogue on automoto.it: 0–100 km/h in 15.0 s, for the cab-chassis 30). No magazine
 * measured its stop: the 43.7 m given for the 160 MultiJet, unsourced, is the estimate it is set
 * to. Its frontal area, centre of mass and the share on its front axle empty are estimates.
 *
 * The tractor is a New Holland T4.75 4WD with the 40 km/h mechanical 12×12 gearbox (OECD test
 * report 2/2 746, 2013: the FPT F5AE9454K 3.2 l turbo diesel's 280.1 N·m at 1352 rpm and 46.3 kW
 * at its rated 2300 rpm, 0.93 to 38.74 km/h over the twelve gears at the rated speed, 280/85 R24
 * and 420/85 R30 tyres, 2700 kg as tested on its safety frame). The engine's figures are the
 * test's, measured at the power take-off shaft, under the 55 kW (75 hp) its maker rates the engine
 * at: the physics loses nothing between engine and wheels, so the shaft's are the nearer to what
 * reaches them. It has a cab, about 200 kg more
 * (an estimate). Its gearbox is the top range of four, the gears a driver keeps to on the road,
 * spaced evenly between the published ends of the twelve. No stop is published for it: the
 * 12.3 m from 40 km/h that type approval allows a tractor that fast (Regulation (EU) 2015/68,
 * annex II, 3.1.1.1: v²/130 m, at least 5 m/s²) is the estimate it is set to. Its wheelbase, its
 * tracks, its turning circle, the share on its front axle, its centre of mass, its frontal area
 * and its lug tyres' grip on asphalt are estimates. Its physics turn both axles' wheels at the
 * rear's radius, the driven one; the front's smaller wheels are drawn, not simulated.
 *
 * The bus is an Iveco Crossway Line 10.8 m with the Tector 7 and the ZF EcoLife six-speed
 * automatic, the intercity bus Lunigiana's rural lines run (Iveco's sheets: 10,757 × 2,550 mm,
 * 3,460 mm high with its air conditioning, a 5,300 mm wheelbase, the FPT Tector 7's 6.7 l, 235 kW
 * at 2,500 rpm and 1,100 N·m from 1,250 rpm, a 5.29 axle, 275/70 R22.5 tyres; the EcoLife 2's
 * published ratios; the 100 km/h limiter EU law fits a bus, Directive 92/6/EEC as amended by
 * 2002/85/EC). No magazine measured its 0–50 km/h or its stop, and no sheet gives its kerb mass or
 * its turning circle: its 11 t with a driver, the truck's 6.5 m/s² of its disc brakes with EBS, a
 * 16 m turning circle (the Crossway LE's 14.6 m kerb to kerb at a 4,825 mm wheelbase, scaled to
 * 5,300), its share on the front axle, its centre of mass, its frontal area and its air
 * suspension's are estimates.
 *
 * @module traffic-models
 */
import type { WheelSpec } from "./vehicles.ts"

/** A wheel at (x, y) from the centre of mass, m (x forward, y left). */
export const wheel = (x: number, y: number, steered: boolean, driven: boolean): WheelSpec => ({
  x,
  y,
  steered,
  driven,
})

/** The realistic-traffic spec's models, by model. */
export const TRAFFIC_MODELS = {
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
  van: {
    label: "Fiat Ducato",
    kind: "van",
    laneClass: "van",
    length: 5.41,
    width: 2.05,
    height: 2.52,
    clearance: 0.18,
    mass: 2000,
    cg: 0.85,
    // Front-wheel drive, 60 % on the front axle empty (an estimate).
    wheels: [
      wheel(1.38, 0.905, true, true),
      wheel(1.38, -0.905, true, true),
      wheel(-2.07, 0.895, false, false),
      wheel(-2.07, -0.895, false, false),
    ],
    wheelRadius: 0.341,
    tyreWidth: 0.215, // 215/70 R15C
    tyres: { grip: 0.9, slip: 0.12 },
    turnRadius: 3.36,
    brakes: { decel: 10, front: 0.7, abs: true },
    traction: true,
    engine: {
      fuel: "diesel",
      strokes: 4,
      cylinders: 4,
      displacement: 2287,
      aspiration: "turbo",
      torque: 320,
      torqueRpm: 1800,
      power: 96,
      powerRpm: 3600,
      idle: 800,
      redline: 4200,
    },
    gearbox: {
      ratios: [3.727, 1.952, 1.29, 0.875, 0.673, 0.585],
      reverse: 3.15,
      final: 4.93,
      shift: 0.8,
      launch: 1400,
    },
    drag: 1.7,
    intake: 0.85,
    ride: { hz: 1.6, damping: 0.3, antiRoll: [0.6, 0.3] },
  },
  tractor: {
    label: "New Holland T4.75",
    kind: "tractor",
    laneClass: "tractor",
    length: 3.9,
    width: 1.95,
    height: 2.5,
    clearance: 0.42,
    mass: 2900,
    cg: 0.95,
    // The rear axle driven (the front's drive is off on the road), 40 % on the front axle unballasted.
    wheels: [
      wheel(1.31, 0.76, true, false),
      wheel(1.31, -0.76, true, false),
      wheel(-0.87, 0.76, false, true),
      wheel(-0.87, -0.76, false, true),
    ],
    wheelRadius: 0.74,
    tyreWidth: 0.42, // 420/85 R30
    tyres: { grip: 0.75, slip: 0.15 },
    turnRadius: 2.5,
    // The front axle's drive engages to brake all four wheels.
    brakes: { decel: 5, front: 0.5, abs: false },
    traction: false,
    engine: {
      fuel: "diesel",
      strokes: 4,
      cylinders: 4,
      displacement: 3200,
      aspiration: "turbo",
      torque: 280,
      torqueRpm: 1352,
      power: 46.3,
      powerRpm: 2300,
      idle: 850,
      redline: 2450,
    },
    gearbox: {
      ratios: [2.765, 1.97, 1.404, 1],
      reverse: 2.765,
      final: 16.56,
      shift: 0.8,
      launch: 1200,
    },
    drag: 3.5,
    cruiseCap: 8,
    inset: 0.5,
    intake: 1.6,
    // Its springs are its tyres, and its front axle swings on a pin: no roll stiffness there.
    ride: { hz: 2.5, damping: 0.2, antiRoll: [0, 0.8] },
  },
  bus: {
    label: "Iveco Crossway",
    kind: "bus",
    laneClass: "bus",
    length: 10.76,
    width: 2.55,
    height: 3.46,
    clearance: 0.28,
    mass: 11000,
    cg: 1.25,
    // The engine over the driven rear axle, 40 % on the front; the rear's twin tyres as one wheel at their middle.
    wheels: [
      wheel(3.18, 1.05, true, false),
      wheel(3.18, -1.05, true, false),
      wheel(-2.12, 0.92, false, true),
      wheel(-2.12, -0.92, false, true),
    ],
    wheelRadius: 0.478,
    tyreWidth: 0.275, // 275/70 R22.5
    tyres: { grip: 0.8, slip: 0.12 },
    turnRadius: 4.3,
    brakes: { decel: 6.5, front: 0.4, abs: true },
    traction: true,
    engine: {
      fuel: "diesel",
      strokes: 4,
      cylinders: 6,
      displacement: 6728,
      aspiration: "turbo",
      torque: 1100,
      torqueRpm: 1250,
      power: 235,
      powerRpm: 2500,
      idle: 600,
      redline: 2600,
    },
    gearbox: {
      ratios: [3.364, 1.909, 1.421, 1, 0.72, 0.59],
      reverse: 3.77,
      final: 5.29,
      shift: 0.3,
      launch: 1300,
    },
    drag: 5,
    limiter: 100 / 3.6,
    intake: 2.6,
    // Air springs: soft, and stiff against roll.
    ride: { hz: 1.2, damping: 0.3, antiRoll: [0.7, 0.7] },
  },
} as const
